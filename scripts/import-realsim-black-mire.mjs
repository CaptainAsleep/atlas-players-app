// Grandfathered Squarespace buyers -> Atlas, for RealSim's Operation Black Mire.
//
//   node scripts/import-realsim-black-mire.mjs [path/to/OBM_sold_tickets_for_Atlas.xlsx]
//
// DRY RUN ONLY. Reads Luke's sold-tickets spreadsheet and reports, per
// attendee, what the real import WOULD do: which emails already have an
// Atlas account, which team/role each ticket maps to, shared or bad emails,
// duplicates, and whether the team/role caps can take everyone.
// Makes no writes to Firestore or Firebase Auth. The --write mode is
// deliberately not built yet: it waits for the final list at cutover and
// for the admin move-booking tool (see claude/atlas-guest-checkout-scope.md §12).
//
// Default spreadsheet path: Atlas/RealSim Docs/OBM_sold_tickets_for_Atlas.xlsx
// Requires scripts/serviceAccountKey.json like the other scripts.

import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { readFileSync } from "fs";
import { inflateRawSync } from "zlib";
import { normalizeSelectionGroups, takenSeats } from "../functions/selections.js";

const EVENT_ID = "KnMEwjytfSxaeTl6QTyC"; // Operation Black Mire
const DEFAULT_XLSX = new URL("../../RealSim Docs/OBM_sold_tickets_for_Atlas.xlsx", import.meta.url);

if (process.argv.includes("--write")) {
  console.error("--write isn't built yet. This script is dry-run only for now.");
  process.exit(1);
}

// ---------- minimal .xlsx reader (no dependencies) ----------
function unzip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("Not a valid .xlsx (zip) file");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const files = {};
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("Bad zip central directory");
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    const lNameLen = buf.readUInt16LE(local + 26);
    const lExtraLen = buf.readUInt16LE(local + 28);
    const start = local + 30 + lNameLen + lExtraLen;
    const raw = buf.subarray(start, start + csize);
    files[name] = method === 0 ? raw : method === 8 ? inflateRawSync(raw) : null;
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}
const xmlText = (s) => s.replace(/<[^>]+>/g, "")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

function readSheet(path) {
  const files = unzip(readFileSync(path));
  const shared = [];
  const ss = files["xl/sharedStrings.xml"]?.toString("utf8") || "";
  for (const m of ss.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
    shared.push([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => xmlText(t[1])).join(""));
  }
  const sheet = files["xl/worksheets/sheet1.xml"]?.toString("utf8");
  if (!sheet) throw new Error("No first worksheet found");
  const rows = [];
  for (const r of sheet.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = {};
    for (const c of r[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const col = /r="([A-Z]+)/.exec(c[1])[1];
      const type = /t="(\w+)"/.exec(c[1])?.[1];
      const v = /<v>([\s\S]*?)<\/v>/.exec(c[2] || "")?.[1];
      let val = v ?? xmlText(c[2] || "");
      if (type === "s") val = shared[Number(val)];
      row[col] = String(val ?? "").trim();
    }
    rows.push(row);
  }
  const [header, ...body] = rows;
  const cols = Object.entries(header).map(([col, name]) => [col, name]);
  return body
    .filter((r) => Object.values(r).some((v) => v))
    .map((r) => Object.fromEntries(cols.map(([col, name]) => [name, r[col] ?? ""])));
}

// ---------- main ----------
const xlsxPath = process.argv[2] || DEFAULT_XLSX;
const tickets = readSheet(xlsxPath);
const REQUIRED = ["Order", "Attendee Name", "Attendee Email", "Team", "Role", "Payment Status"];
const ANSWER_COLS = ["Team or Group Affiliation", "No Refunds / No Weather Cancel", "Read & Agree to CONOP",
  "Sleep in Field & Night Ops", "Bring 1 Case of Water", "Night Optic Device Survey", "Request Leadership Position"];
const missingCols = [...REQUIRED, ...ANSWER_COLS].filter((c) => !(c in (tickets[0] || {})));

const sa = JSON.parse(readFileSync(new URL("./serviceAccountKey.json", import.meta.url)));
initializeApp({ credential: cert(sa) });
const db = getFirestore();
const auth = getAuth();

const eventRef = db.collection("events").doc(EVENT_ID);
const ev = (await eventRef.get()).data();
if (!ev) throw new Error(`Event ${EVENT_ID} not found`);
const groups = normalizeSelectionGroups(ev);
const teamGroup = groups.find((g) => g.kind === "team" || g.id === "team");
const existingBookings = (await eventRef.collection("bookings").get()).docs.map((d) => ({ id: d.id, ...d.data() }));

// Name index, to catch buyers who already have an Atlas account under a
// different email (e.g. Michael Loebig = "Doctor Lamao").
const nameIndex = [];
{
  const authEmails = {};
  let tok;
  do { const r = await auth.listUsers(1000, tok); for (const u of r.users) authEmails[u.uid] = { email: u.email, displayName: u.displayName }; tok = r.pageToken; } while (tok);
  for (const d of (await db.collection("users").get()).docs) {
    const u = d.data();
    const names = [u.fullName, u.legalName, [u.firstName, u.lastName].filter(Boolean).join(" "), authEmails[d.id]?.displayName].filter(Boolean);
    nameIndex.push({ uid: d.id, callsign: u.callsign || null, email: authEmails[d.id]?.email || null, names });
  }
}
const nameKey = (s) => String(s || "").toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
function accountsByName(fullName) {
  const parts = nameKey(fullName).split(" ");
  const first = parts[0], last = parts[parts.length - 1];
  if (!first || !last || parts.length < 2) return [];
  return nameIndex.filter((p) => p.names.some((n) => {
    const q = nameKey(n).split(" ");
    const pf = q[0], pl = q[q.length - 1];
    return pl === last && (pf === first || pf.startsWith(first) || first.startsWith(pf));
  }));
}

console.log("DRY RUN: nothing will be written.\n");
console.log(`Event: ${ev.title} (${EVENT_ID}), ${ev.date} to ${ev.endDate}${ev.draft ? ", unpublished (draft)" : ""}`);
console.log(`Atlas price: $${ev.price}${ev.dayOfPrice ? ` (day-of $${ev.dayOfPrice})` : ""}, max capacity ${ev.maxCapacity ?? "none"}, existing Atlas bookings: ${existingBookings.length}`);
console.log(`Spreadsheet: ${tickets.length} tickets`);
if (missingCols.length) console.log(`!! Missing columns: ${missingCols.join(", ")}`);
console.log("");

const norm = (s) => String(s || "").trim().toLowerCase();
const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
function findTeam(label) {
  const l = norm(label);
  return teamGroup?.choices.find((c) => {
    const cl = norm(c.label);
    const abbr = /\(([^)]+)\)/.exec(c.label)?.[1];
    return cl === l || (abbr && norm(abbr) === l) || cl.includes(l);
  });
}
function findRole(teamChoice, label) {
  const g = groups.find((x) => x.showIf?.groupId === teamGroup?.id && x.showIf?.choiceId === teamChoice?.id);
  const choice = g?.choices.find((c) => norm(c.label) === norm(label));
  return { g, choice };
}

const emailCount = {};
for (const t of tickets) { const e = norm(t["Attendee Email"]); emailCount[e] = (emailCount[e] || 0) + 1; }

const plan = [];
const problems = [];
const simulated = [...existingBookings];
let withAccount = 0, withoutAccount = 0, alreadyBooked = 0, nameMatches = 0;

for (const t of tickets) {
  const who = `#${t["Order"]} ${t["Attendee Name"]} <${t["Attendee Email"]}>`;
  const notes = [];
  const missing = REQUIRED.filter((c) => !t[c]);
  if (missing.length) problems.push(`${who}: missing ${missing.join(", ")}`);
  const email = norm(t["Attendee Email"]);
  if (!emailOk(email)) problems.push(`${who}: email doesn't look valid`);
  if (emailCount[email] > 1) problems.push(`${who}: email used on ${emailCount[email]} tickets (each adult needs their own)`);
  if (norm(t["Payment Status"]) !== "paid") problems.push(`${who}: payment status is "${t["Payment Status"]}", not Paid`);

  const buyer = t["Buyer Name"], buyerEmail = norm(t["Buyer Email"]);
  if (buyer && norm(buyer) !== norm(t["Attendee Name"])) {
    notes.push(buyerEmail === email
      ? `bought by ${buyer} with the SAME email: email will ask "Is this ${t["Attendee Name"].split(" ")[0]}'s own email?"`
      : `bought by ${buyer} (${buyerEmail})`);
  }

  const team = findTeam(t["Team"]);
  const { g: roleGroup, choice: role } = findRole(team, t["Role"]);
  if (!team) problems.push(`${who}: team "${t["Team"]}" doesn't match any Atlas team`);
  else if (!role) problems.push(`${who}: role "${t["Role"]}" doesn't match any ${team.label} role in Atlas`);

  let account = null;
  try { account = await auth.getUserByEmail(email); } catch { /* no account */ }
  let callsign = null;
  if (account) {
    withAccount++;
    callsign = (await db.collection("users").doc(account.uid).get()).data()?.callsign || null;
    if (existingBookings.some((b) => b.id === account.uid || b.uid === account.uid)) {
      alreadyBooked++;
      notes.push("ALREADY has a Black Mire booking in Atlas: import would skip");
    }
  } else {
    withoutAccount++;
    for (const m of accountsByName(t["Attendee Name"])) {
      nameMatches++;
      notes.push(`NAME MATCH: existing account "${m.callsign || "-"}" <${m.email || "no email"}>. Confirm it's the same person before import (else a second account is created)`);
    }
  }

  const answered = ANSWER_COLS.filter((c) => t[c]).length;
  if (answered < ANSWER_COLS.length) notes.push(`only ${answered}/${ANSWER_COLS.length} questionnaire answers`);
  if (norm(t["Request Leadership Position"]) === "yes") notes.push("requested a leadership position");
  if (t["Discount Code"]) notes.push(`paid $${t["Amount Paid"]} with code ${t["Discount Code"]}`);

  if (team && role) {
    simulated.push({
      attendeeCount: 1,
      selections: [
        { groupId: teamGroup.id, choiceId: team.id },
        { groupId: roleGroup.id, choiceId: role.id },
      ],
    });
  }
  plan.push({ who, action: account ? `existing account${callsign ? ` "${callsign}"` : ""}: add $0 paid-externally booking`
    : "no account: create account + $0 paid-externally booking", team: team?.label, role: role?.label, notes });
}

console.log("PER TICKET");
for (const p of plan) {
  console.log(`- ${p.who}`);
  console.log(`    ${p.action}`);
  console.log(`    ${p.team || "?"} / ${p.role || "?"}`);
  for (const n of p.notes) console.log(`    * ${n}`);
}

console.log("\nCAPS AFTER IMPORT (choices with a cap)");
let overflow = false;
for (const g of groups) {
  for (const c of g.choices) {
    if (typeof c.capacity !== "number") continue;
    const before = takenSeats(existingBookings, g.id, c.id);
    const after = takenSeats(simulated, g.id, c.id);
    if (after === before) continue;
    const flag = after > c.capacity ? "  !! OVER CAP" : after === c.capacity ? "  (now full)" : "";
    if (after > c.capacity) overflow = true;
    const teamName = g.showIf ? teamGroup.choices.find((x) => x.id === g.showIf.choiceId)?.label + " / " : "";
    console.log(`  ${teamName}${c.label}: ${after}/${c.capacity}${flag}`);
  }
}
const totalAfter = existingBookings.length + tickets.length;
if (ev.maxCapacity) console.log(`  Event total: ${totalAfter}/${ev.maxCapacity}`);

console.log("\nSUMMARY");
console.log(`  ${tickets.length} tickets: ${withAccount} already have an Atlas account, ${withoutAccount} don't.`);
if (nameMatches) console.log(`  ${nameMatches} name match(es) to existing accounts under a different email: confirm before importing.`);
if (alreadyBooked) console.log(`  ${alreadyBooked} already booked in Atlas (would be skipped).`);
console.log(`  Price: Atlas lists $${ev.price}; spreadsheet amounts: ${[...new Set(tickets.map((t) => "$" + t["Amount Paid"]))].join(", ")}.`);
console.log(`  Problems: ${problems.length}${overflow ? " + at least one cap would be exceeded" : ""}`);
for (const p of problems) console.log(`  !! ${p}`);
console.log("\nNothing was written.");
process.exit(0);
