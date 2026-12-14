// One-off (2026-12-14): bring Futureball's six 2027 Winter Airsoft events
// (created by add-futureball-2027-events.mjs) up to date with Futureball's own
// site as of Dec 14, 2026:
//   - pricing page:      https://www.futureball.com/pricing/
//   - calendar:          https://www.futureball.com/futureball-calendar/
//   - Jan event pages:   https://www.futureball.com/events/winter-airsoft-01-10/
//                        https://www.futureball.com/events/winter-airsoft-01-24/
// Banner: Futureball's own "Winter Airsoft Public Play event artwork", hotlinked
// from futureball.com (same as the field's map image). It sits under their
// "futureball-2027-preview" plugin folder, so the address may change when the
// site goes live; re-host on airsoftatlas.app if it ever stops loading.
//
// PRICE: Futureball publishes no admission price for winter sessions (their $25
// all-day own-gear rate is listed under regular-season play only). So price is
// left alone unless you pass one, e.g.  --price=25  (stored as "$25", the same
// string format as the 2026 Open Play events) or  --price=Free .
//
// Only the keys below are touched; bookings, waiver, draft and everything else
// stay as they are. Dry run by default (prints old vs new). Apply with --write.
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { readFileSync } from "fs";
const sa = JSON.parse(readFileSync(new URL("./serviceAccountKey.json", import.meta.url)));
initializeApp({ credential: cert(sa) });
const db = getFirestore();
const WRITE = process.argv.includes("--write");

const priceArg = process.argv.find((a) => a.startsWith("--price="));
let PRICE = null;
if (priceArg) {
  const raw = priceArg.slice("--price=".length).trim().replace(/^\$/, "");
  if (/^free$/i.test(raw)) PRICE = "Free";
  else if (/^\d+(\.\d{1,2})?$/.test(raw)) PRICE = `$${raw}`;
  else { console.log(`Can't read --price=${raw}. Use e.g. --price=25 or --price=Free. Nothing changed.`); process.exit(1); }
}

const BANNER = "https://www.futureball.com/wp-content/plugins/futureball-2027-preview/assets/winter-airsoft-2027.webp";
const CALENDAR = "https://www.futureball.com/futureball-calendar/";
const DESCRIPTION =
  "Winter airsoft public play, 11am-3pm (check-in 10:30am). Own gear only: no rentals and no HPA fills. " +
  "Approved biodegradable BBs only (BBs sold at the pro shop). No reservation needed. " +
  "Games may be canceled due to severe weather, so check Futureball's calendar before you head out.";

const ids = [
  ["futureball-2027-01-10-winter-airsoft", "https://www.futureball.com/events/winter-airsoft-01-10/"],
  ["futureball-2027-01-24-winter-airsoft", "https://www.futureball.com/events/winter-airsoft-01-24/"],
  ["futureball-2027-02-07-winter-airsoft", CALENDAR],
  ["futureball-2027-02-21-winter-airsoft", CALENDAR],
  ["futureball-2027-03-07-winter-airsoft", CALENDAR],
  ["futureball-2027-03-21-winter-airsoft", CALENDAR],
];

const snaps = await db.getAll(...ids.map(([id]) => db.collection("events").doc(id)));
const batch = db.batch();
let changed = 0;
for (let i = 0; i < ids.length; i++) {
  const [id, sourceUrl] = ids[i];
  const snap = snaps[i];
  if (!snap.exists) { console.log(`MISSING  ${id} (not in Firestore, skipped)`); continue; }
  const e = snap.data();
  if (e.fieldId !== "futureball") { console.log(`SKIP     ${id} (fieldId is ${e.fieldId}, not futureball)`); continue; }
  if (e.deleted) { console.log(`SKIP     ${id} (deleted)`); continue; }
  const want = { imageUrl: BANNER, startTime: "11:00 AM", endTime: "3:00 PM", description: DESCRIPTION, sourceUrl };
  if (PRICE) want.price = PRICE;
  const update = {};
  for (const [k, v] of Object.entries(want)) if (e[k] !== v) update[k] = v;
  const bookings = (await snap.ref.collection("bookings").count().get()).data().count;
  console.log(`\n${id}  ${e.title} ${e.date}  draft=${!!e.draft}  bookings=${bookings}  price now=${JSON.stringify(e.price ?? null)}`);
  if (!Object.keys(update).length) { console.log("  already up to date"); continue; }
  for (const [k, v] of Object.entries(update)) console.log(`  ${k}:\n    old ${JSON.stringify(e[k] ?? null)}\n    new ${JSON.stringify(v)}`);
  batch.update(snap.ref, update);
  changed++;
}
if (!PRICE) console.log("\nPrice not changed (no --price given; Futureball lists no winter price).");
if (!WRITE) { console.log(`\nDry run: ${changed} event(s) would be updated. Re-run with --write to apply.`); process.exit(0); }
if (changed) await batch.commit();
console.log(`\nUpdated ${changed} event(s).`);
