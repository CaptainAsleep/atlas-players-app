// Gives an event's own skin (perkEventId in functions/skins.js) to everyone
// who already had a paid ticket before grantEventSkin was deployed. New
// tickets are handled by that function, so this only needs to run once.
// Safe to rerun: players who already have the skin are left alone. Sends no
// email and doesn't touch bookings or payments.
//
// Dry run by default; add --apply to write. The skin defaults to black-mire.
//   node scripts/backfill-event-skin.mjs
//   node scripts/backfill-event-skin.mjs --apply
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { readFileSync } from "fs";
import { skinById, bookingEarnsPerk, grantPerkSkin } from "../functions/skins.js";

const APPLY = process.argv.includes("--apply");
const skin = skinById(process.argv.slice(2).find((a) => !a.startsWith("--")) || "black-mire");
if (!skin?.perkEventId) { console.log("That isn't an event skin. Nothing changed."); process.exit(1); }
initializeApp({ credential: cert(JSON.parse(readFileSync(new URL("./serviceAccountKey.json", import.meta.url)))) });
const db = getFirestore();

const eventSnap = await db.collection("events").doc(skin.perkEventId).get();
if (!eventSnap.exists) { console.log(`No event ${skin.perkEventId}. Nothing changed.`); process.exit(1); }
console.log(`${skin.name} for "${eventSnap.data().title}"${APPLY ? "" : " (dry run)"}\n`);
const bookings = (await eventSnap.ref.collection("bookings").get()).docs;
const tally = { given: 0, had: 0, unpaid: 0 };
for (const b of bookings) {
  const who = `${b.data().callsign || "?"} (${b.id}, ${b.data().source || "app"})`;
  if (!bookingEarnsPerk(b.data())) { tally.unpaid++; console.log(`  - ${who}: not paid, skipped`); continue; }
  const has = (await db.collection("users").doc(b.id).collection("skins").doc(skin.id).get()).exists;
  if (has) { tally.had++; console.log(`  = ${who}: already has it`); continue; }
  if (APPLY) await grantPerkSkin(db, { uid: b.id, eventId: skin.perkEventId, skinId: skin.id });
  tally.given++;
  console.log(`  + ${who}: ${APPLY ? "given" : "would get it"}`);
}
console.log(`\n${bookings.length} bookings: ${tally.given} ${APPLY ? "given" : "to give"}, ${tally.had} already had it, ${tally.unpaid} unpaid.`);
if (!APPLY) console.log("Dry run only. Re-run with --apply to write.");
process.exit(0);
