// Black Mire setup seed (Operation Black Mire, RealSim). v3, 2026-12-08.
//
// 1. SNOT roles on both teams, 1 spot each: SNOT Team Leader, SNOT Sniper,
//    SNOT Radio Operator, SNOT Spotter.
// 2. Blank Fire becomes a free add-on (Michael's decision 2026-12-08),
//    allowed for Rifleman, Platoon RTO, Platoon Medic, Platoon Engineer and
//    the non-sniper SNOT roles (RealSim CONOP). The old Blank Fire role is
//    removed (only if no booking uses it). A Rifleman who adds Blank Fire
//    still takes a Rifleman spot, so the two share inventory.
// 3. The registration form (event.registration) from RealSim's current
//    questions; Blank Fire questions show when the add-on is picked, the
//    SNOT Briefing question for SNOT roles.
//
// Left out of the form: attendee name/email (Atlas always has them),
// "Event Name" questions, team affiliation (built-in pair-up switch).
// Players see none of this until Phase B (free add-ons + form at checkout).
//
// Dry run by default; --write saves. The form is only replaced if the event
// has none or still has the unedited v1 seed (--force to replace anyway).
//   node scripts/seed-black-mire-registration.mjs
//   node scripts/seed-black-mire-registration.mjs --write
import admin from "firebase-admin";
import { readFileSync } from "fs";

const EVENT_ID = "KnMEwjytfSxaeTl6QTyC";
const OLD_BLANK_FIRE_ROLE = "rmxdksrem7";
const ROLE = { rifleman: "rmxdksr0c4", rto: "rmwzc8ahq0", medic: "rmxdksqmy2", engineer: "rmxdksqim1" };
const SNOT = [
  ["snot_tl", "SNOT Team Leader"],
  ["snot_sniper", "SNOT Sniper"],
  ["snot_rto", "SNOT Radio Operator"],
  ["snot_spotter", "SNOT Spotter"],
];
const BLANK_FIRE_ADDON = "blank_fire";
const BLANK_FIRE_ROLES = [ROLE.rifleman, ROLE.rto, ROLE.medic, ROLE.engineer, "snot_tl", "snot_rto", "snot_spotter"];
const WRITE = process.argv.includes("--write");
const FORCE = process.argv.includes("--force");

const q = (id, type, label, extra = {}) => ({ id, type, label, help: "", required: true, ...extra });
const agree = (id, label, tickLabel, extra = {}) => q(id, "agree", label, { tickLabel, ...extra });
const opts = (prefix, labels) => labels.map((label, i) => ({ id: `${prefix}${i + 1}`, label }));
const bf = { showIf: { kind: "addon", addonId: BLANK_FIRE_ADDON } };
const always = { showIf: null };
const snotAll = { showIf: { kind: "role", roleKeys: SNOT.map(([k]) => k) } };
const snotSniper = { showIf: { kind: "role", roleKeys: ["snot_sniper"] } };
const snotSupport = { showIf: { kind: "role", roleKeys: ["snot_tl", "snot_rto", "snot_spotter"] } };

const registration = {
  emergencyContact: true, // every ticket must give one (Michael, 2026-12-10)
  teamAffiliation: true,
  sections: [
    { id: "obm_understand", title: "Event Understandings", questions: [
      agree("obm_refunds", "Do You Understand That RealSim Does Not Issue Refunds & Does Not Cancel For Weather?", "I Understand", always),
      agree("obm_conop", "Have You Read The Concept of Operations & Do You Agree To It?", "I Agree", always),
      agree("obm_field", "Do You Understand That This Event Requires You To Sleep In The Field & Conduct Night Operations?", "I Understand", always),
      agree("obm_water", "Do You Understand You Are Required to Bring 1 Case of Water Per Ticket Purchased?", "I Understand and Agree", always),
    ] },
    { id: "obm_surveys", title: "Surveys", questions: [
      q("obm_nods", "dropdown", "Night Optic Device Survey", { options: opts("obm_nods_", ["I have my own NODs that I will be bringing.", "I plan to rent NODs.", "I do not plan on having NODs."]), ...always }),
      q("obm_lead", "dropdown", "Would You Like To Request A Leadership Position?", { options: opts("obm_lead_", ["Yes", "No"]), ...always }),
    ] },
    // SNOT (v3). Briefing question is RealSim's wording; the rest restate the
    // CONOP's SNOT rules as must-ticks, plus gear/experience questions
    // (drafted by Atlas 2026-12-08, for Luke to review). The old form's
    // "private sell / 24 hours to pay" and "which role and faction" questions
    // are gone: SNOT is now bought directly, and the role picker covers it.
    { id: "obm_snot", title: "Sniper Observation Team (SNOT)", questions: [
      agree("snot_briefing", "Have you read the SNOT Briefing?", "Yes, I have read, understand, and will abide by it.", snotAll),
      agree("snot_ghillie", "SNOT members must wear a handmade ghillie suit that matches their faction's base color. Store-bought ghillie suits are not allowed.", "I will bring a handmade ghillie suit in my faction's base color", snotAll),
      q("snot_ghillie_desc", "long", "Describe your handmade ghillie suit: what it's built on, the materials and colors.", snotAll),
      agree("snot_sniper_rules", "SNOT Snipers must use a bolt-action rifle at or under 3.60 J, cycled every shot, with a high-powered scope and a bipod. Maximum 60 rounds. Minimum engagement distance is 75 ft.", "My rifle and gear meet these rules", snotSniper),
      q("snot_rifle", "short", "What sniper rifle are you bringing? (make, model and joules)", snotSniper),
      agree("snot_support_rules", "SNOT Team Leaders, Radio Operators and Spotters carry a rifle, DMR or blank fire weapon, with a maximum of 4 mid-cap magazines (no limit for blank fire or GBBR). An in-service pistol is the only allowed secondary.", "My loadout meets these rules", snotSupport),
      q("snot_exp", "long", "What is your sniper, recon or observation experience?", snotAll),
    ] },
    { id: "obm_blankfire", title: "Blank Fire", questions: [
      agree("bf_age", "I certify that I am at least 21 years or older and have no current or prior felony arrests.", "Yes", bf),
      agree("bf_laws", "I understand that I am responsible for complying and abiding by any and all local, state, and federal laws pertaining and regarding firearms.", "I Understand and Agree", bf),
      agree("bf_muzzle", "At no time when firing a blank fire weapon will the shooter’s muzzle be behind and within 10ft of another person in a 180 degree radius. The muzzle’s 180 degree radius is defined from the 9 o’clock to the 3 o’clock in 180 degree dimension wherever the muzzle is pointed.", "I understand", bf),
      agree("bf_ammo", "I understand that all ammo will be inspected and once inspection is complete I will not be able to leave the staging area.", "I understand", bf),
      q("bf_bfa", "dropdown", "What Blank Firing Adapter are you using?", { options: opts("bf_bfa_", ["USGI Box BFA", "Hollywood", "Other"]), ...bf }),
      // Only shown when the answer above is Other, so it's required when shown.
      q("bf_bfa_other", "short", "You picked \"Other\". Please explain which Blank Firing Adapter you're using:", { showIf: { kind: "answer", questionId: "bf_bfa", optionId: "bf_bfa_3" } }),
      q("bf_exp", "long", "What is your experience with blank firing weapons?", bf),
    ] },
  ],
};
// Same key order as the editor's normalizeRegistration.
for (const s of registration.sections) {
  s.questions = s.questions.map(({ id, type, label, help, required, options, tickLabel, showIf }) => ({
    id, type, label, help, required, ...(options ? { options } : {}), ...(tickLabel ? { tickLabel } : {}), showIf,
  }));
}
const blankFireAddon = {
  id: BLANK_FIRE_ADDON, name: "Blank Fire", price: "Free", priceCents: 0,
  includes: "Run a blank-firing weapon. 21+ only. Blank Firing Adapter required at all times.",
  availability: "", quantity: null, maxPerPerson: 1, allowedRoleKeys: BLANK_FIRE_ROLES,
};
export { registration, blankFireAddon };

// v1 seed ids (role-based Blank Fire questions, no SNOT section).
const V1_IDS = ["obm_refunds", "obm_conop", "obm_field", "obm_water", "obm_nods", "obm_lead", "bf_age", "bf_laws", "bf_muzzle", "bf_ammo", "bf_bfa", "bf_bfa_other", "bf_exp"];

if (process.argv[1] && process.argv[1].endsWith("seed-black-mire-registration.mjs")) {
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(readFileSync(new URL("./serviceAccountKey.json", import.meta.url)))) });
  const ref = admin.firestore().doc(`events/${EVENT_ID}`);
  const ev = (await ref.get()).data();
  if (!ev) throw new Error("Black Mire event not found");
  const groups = ev.selectionGroups || [];
  const roleGroups = groups.filter((g) => g.kind === "role" && g.showIf?.choiceId);
  if (roleGroups.length !== 2) throw new Error(`Expected 2 team role groups, found ${roleGroups.length}`);
  for (const k of Object.values(ROLE)) {
    if (!roleGroups.every((g) => g.choices.some((c) => c.roleKey === k))) throw new Error(`Role ${k} missing from a team; check the Teams step`);
  }

  // Old Blank Fire role: only remove if no booking uses it.
  const bookings = await ref.collection("bookings").get();
  const bfInUse = bookings.docs.some((d) => JSON.stringify(d.data()).includes(OLD_BLANK_FIRE_ROLE));
  if (bfInUse) throw new Error("A booking uses the Blank Fire role; not removing it. Move that booking first.");

  const changes = [];
  const newGroups = groups.map((g) => {
    if (!roleGroups.includes(g)) return g;
    const teamId = g.showIf.choiceId;
    let choices = g.choices.filter((c) => c.roleKey !== OLD_BLANK_FIRE_ROLE);
    if (choices.length !== g.choices.length) changes.push(`remove Blank Fire role (${teamId})`);
    const tmpl = g.choices.find((c) => c.roleKey === ROLE.rifleman);
    for (const [key, label] of SNOT) {
      if (choices.some((c) => c.roleKey === key)) continue;
      choices.push({ ...tmpl, id: `${teamId}__${key}`, roleKey: key, label, capacity: 1 });
      changes.push(`add ${label}, 1 spot (${teamId})`);
    }
    return { ...g, choices };
  });

  const rentals = Array.isArray(ev.rentals) ? ev.rentals : [];
  const newRentals = rentals.some((r) => r.id === BLANK_FIRE_ADDON) ? rentals : [...rentals, blankFireAddon];
  if (newRentals !== rentals) changes.push("add Blank Fire add-on (free; Rifleman, Platoon RTO/Medic/Engineer, SNOT TL/RTO/Spotter)");

  const cur = ev.registration;
  const curIds = (cur?.sections || []).flatMap((s) => s.questions.map((x) => x.id));
  // An earlier seed (v1 or v2), recognisable by its ids. Luke could have
  // reworded one without changing ids; check the editor before --write.
  const isV1 = cur && curIds.length > 0 && curIds.every((id) => /^(obm_|bf_|snot_)/.test(id));
  const sameAsNew = cur && JSON.stringify(cur) === JSON.stringify(registration);
  let writeReg = false;
  if (!cur || isV1 || FORCE) { writeReg = !sameAsNew || FORCE; if (writeReg) changes.push(`form: ${cur ? "replace" : "set"} (${registration.sections.length} sections, ${registration.sections.reduce((k, s) => k + s.questions.length, 0)} questions)`); }
  else if (!sameAsNew) console.log("Form has been edited since the seed; leaving it (use --force to replace).");

  console.log(`${ev.title} (${bookings.size} bookings)`);
  console.log(changes.length ? changes.map((c) => `  - ${c}`).join("\n") : "  nothing to change");
  for (const g of newGroups.filter((x) => x.kind === "role")) console.log(`  ${g.showIf.choiceId}: ${g.choices.map((c) => `${c.label}${c.capacity ? ` (${c.capacity})` : ""}`).join(", ")}`);

  if (!changes.length) process.exit(0);
  if (!WRITE) { console.log("\nDry run. Nothing written. Add --write to save."); process.exit(0); }
  await ref.update({
    selectionGroups: newGroups,
    rentals: newRentals,
    ...(writeReg ? { registration } : {}),
  });
  console.log("\nSaved.");
}
