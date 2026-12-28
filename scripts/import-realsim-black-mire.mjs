// Grandfathered Squarespace buyers -> Atlas, for RealSim's Operation Black Mire.
//
//   node scripts/import-realsim-black-mire.mjs [path/to/OBM_sold_tickets_for_Atlas.xlsx]
//   node scripts/import-realsim-black-mire.mjs [xlsx] --write [--map email=UID ...] [--new email ...]
//
// Without --write: a dry run. Reads Luke's sold-tickets spreadsheet and
// reports, per attendee, what the import WOULD do: which emails already have
// an Atlas account, which team/role each ticket maps to, shared or bad
// emails, duplicates, and whether the team/role caps can take everyone.
//
// --write (Phase C5, cutover, 2026-12-10): for each ticket, finds or creates
// the account and writes a $0 "paid outside Atlas" booking (source "import")
// with team/role, a check-in code, and the questionnaire answers as the
// ticket's registration. Creating the booking emails the player
// (sendBookingConfirmationEmail -> sendImportedTicketEmail): "moved to
// Atlas", a set-password link for new accounts, and "Is this X's own email?"
// when the buyer used their email for someone else's ticket.
// Refuses to write while the dry run reports any problem, a cap would be
// exceeded, or a name match is unresolved. Resolve name matches with
//   --map their@email=EXISTING_UID   (put the ticket on that account)
//   --new their@email                (they're a different person: new account)
// Safe to re-run: a ticket whose account already has a booking is skipped.
//   --only their@email               (2026-12-18: import just these tickets;
//                                     repeatable. Everyone else is left alone,
//                                     and only these players are emailed.)
//
// Default spreadsheet path: Atlas/RealSim Docs/OBM_sold_tickets_for_Atlas.xlsx
// A Squarespace orders export (.csv, 2026-12-18) also works as the first
// argument: it's mapped to the same columns (variant "Role/Team" -> Team,
// Role; Product Form answers -> the answer columns). One ticket per order.
// Requires scripts/serviceAccountKey.json like the other scripts.

import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { readFileSync } from "fs";
import { inflateRawSync } from "zlib";
import { normalizeSelectionGroups, takenSeats } from "../functions/selections.js";

const EVENT_ID = "KnMEwjytfSxaeTl6QTyC"; // Operation Black Mire
const DEFAULT_XLSX = new URL("../../RealSim Docs/OBM_sold_tickets_for_Atlas.xlsx", import.meta.url);

const WRITE = process.argv.includes("--write");
const argPairs = (flag) => process.argv.flatMap((a, i) => (a === flag && process.argv[i + 1] ? [process.argv[i + 1]] : []));
const MAP = Object.fromEntries(argPairs("--map").map((s) => { const i = s.lastIndexOf("="); return [s.slice(0, i).trim().toLowerCase(), s.slice(i + 1).trim()]; }));
const NEW = new Set(argPairs("--new").map((s) => s.trim().toLowerCase()));
const ONLY = new Set(argPairs("--only").map((s) => s.trim().toLowerCase()));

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

// ---------- Squarespace orders export (.csv) ----------
function parseCsv(text) {
  const rows = [];
  let row = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') q = false;
      else field += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim()));
}
function readSquarespaceCsv(path) {
  const [header, ...body] = parseCsv(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
  const key = (s) => s.replace(/\s+/g, " ").trim().toLowerCase();
  const idx = (start) => {
    const i = header.findIndex((h) => key(h).startsWith(key(start)));
    if (i < 0) throw new Error(`Squarespace export has no column starting "${start}"`);
    return i;
  };
  const col = {
    order: idx("Order ID"), created: idx("Created at"), email: idx("Email"), status: idx("Financial Status"),
    total: idx("Total"), code: idx("Discount Code"), qty: idx("Lineitem quantity"), variant: idx("Lineitem variant"),
    billing: idx("Billing Name"), name: idx("Product Form: Name Of Attendee"), attEmail: idx("Product Form: Email Of Attendee"),
    aff: idx("Product Form: Team or Group Affiliation"), refunds: idx("Product Form: Do You Understand That RealSim Does Not Issue Refunds"),
    water: idx("Product Form: Do You Understand You Are Required to Bring 1 Case of Water"), conop: idx("Product Form: Have You Read The Concept of Operations"),
    field: idx("Product Form: Do You Understand That This Event Requires You To Sleep"), nods: idx("Product Form: Night Optic Device Survey"),
    lead: idx("Product Form: Would You Like To Request A Leadership Position"),
  };
  return body.map((r) => {
    const v = (k) => String(r[col[k]] ?? "").trim();
    if (Number(v("qty") || 1) !== 1) throw new Error(`Order ${v("order")} has quantity ${v("qty")}; one ticket per order is all this import handles`);
    const [role, team] = v("variant").split("/").map((s) => s.trim());
    return {
      "Order": v("order"), "Order Date": v("created").slice(0, 10), "Attendee Name": v("name") || v("billing"), "Attendee Email": v("attEmail") || v("email"),
      "Buyer Name": v("billing"), "Buyer Email": v("email"), "Team": team || "", "Role": role || "",
      "Amount Paid": v("total"), "Discount Code": v("code"), "Team or Group Affiliation": v("aff"),
      "No Refunds / No Weather Cancel": v("refunds"), "Read & Agree to CONOP": v("conop"), "Sleep in Field & Night Ops": v("field"),
      "Bring 1 Case of Water": v("water"), "Night Optic Device Survey": v("nods"), "Request Leadership Position": v("lead"),
      "Payment Status": v("status").toUpperCase() === "PAID" ? "Paid" : v("status"),
    };
  });
}

// ---------- main ----------
const xlsxPath = process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : DEFAULT_XLSX;
const allTickets = /\.csv$/i.test(String(xlsxPath)) ? readSquarespaceCsv(xlsxPath) : readSheet(xlsxPath);
const tickets = ONLY.size ? allTickets.filter((t) => ONLY.has(String(t["Attendee Email"] || "").trim().toLowerCase())) : allTickets;
if (ONLY.size) {
  const found = new Set(tickets.map((t) => String(t["Attendee Email"] || "").trim().toLowerCase()));
  const missing = [...ONLY].filter((e) => !found.has(e));
  if (missing.length) { console.error(`--only: not on the spreadsheet: ${missing.join(", ")}`); process.exit(1); }
  console.log(`--only: ${tickets.length} of ${allTickets.length} tickets (${[...ONLY].join(", ")}). Everyone else is left alone.`);
}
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
let withAccount = 0, withoutAccount = 0, alreadyBooked = 0, nameMatches = 0, unresolved = 0;
const writes = []; // what --write does, per ticket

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
  if (MAP[email]) {
    try { account = await auth.getUser(MAP[email]); notes.push(`--map: ticket goes on account ${MAP[email]}`); }
    catch { problems.push(`${who}: --map uid ${MAP[email]} doesn't exist`); }
  }
  if (!account) { try { account = await auth.getUserByEmail(email); } catch { /* no account */ } }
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
    const matches = accountsByName(t["Attendee Name"]);
    for (const m of matches) {
      nameMatches++;
      notes.push(`NAME MATCH: existing account "${m.callsign || "-"}" <${m.email || "no email"}> uid ${m.uid}. Confirm it's the same person: --map ${email}=${m.uid}, or --new ${email}`);
    }
    if (matches.length && !NEW.has(email)) unresolved++;
  }
  writes.push({ t, email, account, callsign, team, role, roleGroup, already: !!account && existingBookings.some((b) => b.id === account.uid || b.uid === account.uid) });

  const answered = ANSWER_COLS.filter((c) => t[c]).length;
  if (answered < ANSWER_COLS.length) notes.push(`only ${answered}/${ANSWER_COLS.length} questionnaire answers`);
  if (norm(t["Request Leadership Position"]) === "yes") notes.push("requested a leadership position");
  if (t["Discount Code"]) notes.push(`paid $${t["Amount Paid"]} with code ${t["Discount Code"]}`);

  // An already-booked ticket is skipped, so it adds no seat (it's already in
  // existingBookings).
  if (team && role && !writes[writes.length - 1].already) {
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
const totalAfter = existingBookings.length + writes.filter((w) => !w.already).length;
if (ev.maxCapacity) console.log(`  Event total: ${totalAfter}/${ev.maxCapacity}`);

console.log("\nSUMMARY");
console.log(`  ${tickets.length} tickets: ${withAccount} already have an Atlas account, ${withoutAccount} don't.`);
if (nameMatches) console.log(`  ${nameMatches} name match(es) to existing accounts under a different email: confirm before importing.`);
if (alreadyBooked) console.log(`  ${alreadyBooked} already booked in Atlas (would be skipped).`);
console.log(`  Price: Atlas lists $${ev.price}; spreadsheet amounts: ${[...new Set(tickets.map((t) => "$" + t["Amount Paid"]))].join(", ")}.`);
console.log(`  Problems: ${problems.length}${overflow ? " + at least one cap would be exceeded" : ""}`);
for (const p of problems) console.log(`  !! ${p}`);
if (!WRITE) {
  console.log("\nNothing was written. Add --write to import.");
  process.exit(0);
}

// ---------- --write ----------
if (missingCols.length || problems.length || overflow || unresolved) {
  console.error(`\nNOT WRITING: ${[missingCols.length && "missing columns", problems.length && `${problems.length} problem(s)`, overflow && "a cap would be exceeded", unresolved && `${unresolved} unresolved name match(es)`].filter(Boolean).join(", ")}. Fix the list or resolve them, then run again.`);
  process.exit(1);
}
const { snapshotSelections } = await import("../functions/selections.js");
const { reserveBookingCode, writeBookingCode } = await import("../functions/bookingCode.js");
const { placeholderCallsign, accountProfileWrites } = await import("../functions/guest.js");
const reg = ev.registration || {};
const allQ = (reg.sections || []).flatMap((s) => s.questions || []);
const optionId = (qid, label) => allQ.find((q) => q.id === qid)?.options?.find((o) => norm(o.label) === norm(label))?.id || null;
const ANSWER_MAP = { // spreadsheet column -> question id (seed-black-mire-registration.mjs)
  "No Refunds / No Weather Cancel": ["obm_refunds", "agree"],
  "Read & Agree to CONOP": ["obm_conop", "agree"],
  "Sleep in Field & Night Ops": ["obm_field", "agree"],
  "Bring 1 Case of Water": ["obm_water", "agree"],
  "Night Optic Device Survey": ["obm_nods", "option"],
  "Request Leadership Position": ["obm_lead", "option"],
};
console.log("\nWRITING");
let done = 0, skipped = 0;
for (const w of writes) {
  const t = w.t;
  const name = t["Attendee Name"].trim();
  const [first, ...rest] = name.split(/\s+/);
  let uid = w.account?.uid;
  if (!uid) uid = (await auth.createUser({ email: w.email, emailVerified: false, displayName: name })).uid;
  const answers = {};
  for (const [col, [qid, kind]] of Object.entries(ANSWER_MAP)) {
    if (!allQ.some((q) => q.id === qid) || !t[col]) continue;
    const v = kind === "agree" ? true : optionId(qid, t[col]);
    if (v) answers[qid] = v; else console.log(`  ! ${name}: "${t[col]}" isn't an option of ${qid}; left blank`);
  }
  const aff = (t["Team or Group Affiliation"] || "").trim();
  if (reg.teamAffiliation && aff && norm(aff) !== "none") answers._pairup = aff.slice(0, 120);
  const buyer = (t["Buyer Name"] || "").trim();
  const buyerEmail = norm(t["Buyer Email"]);
  const boughtByOther = buyer && norm(buyer) !== norm(name);
  const now = new Date();
  const eventRef2 = db.collection("events").doc(EVENT_ID);
  const res = await db.runTransaction(async (tx) => {
    const [evSnap, bSnap, profSnap, pubSnap] = await Promise.all([
      tx.get(eventRef2), tx.get(eventRef2.collection("bookings").doc(uid)), tx.get(db.collection("users").doc(uid)), tx.get(db.collection("publicProfiles").doc(uid)),
    ]);
    if (bSnap.exists) return "skipped";
    const evData = evSnap.data();
    const code = await reserveBookingCode(tx, db, EVENT_ID);
    const selections = snapshotSelections(evData, [{ g: teamGroup.id, c: w.team.id }, { g: w.roleGroup.id, c: w.role.id }]);
    const callsign = profSnap.data()?.callsign || placeholderCallsign(first, rest.join(" ") || first);
    // The ticket holder's name carries into their Atlas account (blanks only
    // on an existing account). A shared-email ticket (Terry bought TJ's) is
    // left alone: whose account it is gets sorted out from the reply.
    if (!(boughtByOther && buyerEmail === w.email)) {
      const acct = accountProfileWrites(profSnap.exists ? profSnap.data() : null, pubSnap.exists, { email: w.email, firstName: first, lastName: rest.join(" "), phone: "", callsign, now });
      if (acct.user) tx.set(db.collection("users").doc(uid), acct.user, { merge: true });
      if (acct.pub) tx.set(db.collection("publicProfiles").doc(uid), acct.pub);
    }
    tx.set(eventRef2.collection("bookings").doc(uid), {
      uid, fieldId: evData.fieldId || null, hostOwnerId: evData.hostOwnerId, teamId: null,
      callsign, avatarUrl: profSnap.data()?.avatarUrl || null,
      bookedAt: now, paid: true, paidExternally: true, source: "import", importedFrom: "squarespace",
      importedOrder: String(t["Order"] || ""), importedOrderDate: t["Order Date"] || null, importedHolderName: name,
      ...(boughtByOther ? { purchasedBy: { name: buyer, email: buyerEmail || null } } : {}),
      ...(boughtByOther && buyerEmail === w.email ? { importedBuyerSharedEmail: true } : {}),
      amountPaidCents: 0, bookingFeeCents: 0, ticketsTotalCents: 0, entryPriceCents: 0,
      selectedRentals: [], selections,
      attendeePicks: [{ key: "self", kind: "adult", selections, addons: [], entryPriceCents: 0 }],
    });
    tx.set(db.collection("users").doc(uid).collection("bookings").doc(EVENT_ID), {
      eventId: EVENT_ID, fieldId: evData.fieldId || null, hostOwnerId: evData.hostOwnerId,
      eventTitle: evData.title || null, fieldName: evData.fieldName || null,
      date: evData.date || null, endDate: evData.endDate || null,
      bookedAt: now, paid: true, paidExternally: true, source: "import", callsign,
    });
    writeBookingCode(tx, db, { code, eventId: EVENT_ID, uid, fieldId: evData.fieldId || null, hostOwnerId: evData.hostOwnerId || null, now });
    tx.set(eventRef2.collection("registrations").doc(`${uid}_self`), {
      uid, eventId: EVENT_ID, key: "self", kind: "adult", answers, answeredAt: now, editedAt: null, source: "import",
      eventEndDate: evData.endDate || evData.date || null,
      contact: { fullName: name, email: w.email },
      ...(boughtByOther ? { answeredBy: buyer, ackedForYou: null, agreementsConfirmedAt: null } : {}),
    });
    tx.update(eventRef2, { bookedCount: (evData.bookedCount || 0) + 1 });
    return code;
  });
  if (res === "skipped") { skipped++; console.log(`  - ${name}: already booked, skipped`); }
  else { done++; console.log(`  + ${name} <${w.email}>: booked (${w.team.label} / ${w.role.label}), code ${res}${w.account ? "" : ", new account"}`); }
}
console.log(`\nDone: ${done} imported, ${skipped} skipped. Confirmation emails go out automatically as each booking is created.`);
process.exit(0);
