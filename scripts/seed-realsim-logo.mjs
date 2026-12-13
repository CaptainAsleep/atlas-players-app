// One-off (2026-12-10): RealSim's logo (approved by Michael) onto their
// Atlas Major account, until organizers can upload their own (Phase C).
//   - uploads ~/Desktop/Atlas/RealSim/Images/realsim-logo.png to Storage at
//     hostLogos/{ownerUid}/logo.png (public read, like event banners)
//   - owners/{uid}.organizerLogoUrl (emails + Atlas Major)
//   - hostLogoUrl on each of their events (players can't read owners docs;
//     same copy pattern as hostName / hostLinks)
// Dry run by default; --write saves.
//   node scripts/seed-realsim-logo.mjs
//   node scripts/seed-realsim-logo.mjs --write
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { readFileSync, existsSync } from "fs";
import { randomUUID } from "crypto";

const WRITE = process.argv.includes("--write");
const STORAGE_BUCKET = "atlas-players-app.firebasestorage.app";
const BLACK_MIRE = "KnMEwjytfSxaeTl6QTyC";
const LOGO = new URL("../../RealSim/Images/realsim-logo.png", import.meta.url);

const sa = JSON.parse(readFileSync(new URL("./serviceAccountKey.json", import.meta.url)));
initializeApp({ credential: cert(sa), storageBucket: STORAGE_BUCKET });
const db = getFirestore();

if (!existsSync(LOGO)) throw new Error(`Logo not found: ${LOGO.pathname}`);
const ev = (await db.collection("events").doc(BLACK_MIRE).get()).data();
const uid = ev?.hostOwnerId;
if (!uid) throw new Error("Black Mire has no hostOwnerId");
const owner = (await db.collection("owners").doc(uid).get()).data() || {};
console.log(`RealSim owner: ${uid} (${owner.organizerName || "no organizerName"}), verified: ${owner.organizerVerified === true}`);
const events = await db.collection("events").where("hostOwnerId", "==", uid).get();
console.log(`Their events: ${events.size}`);
events.docs.forEach((d) => console.log(`  ${d.id}  ${d.data().title}${d.data().draft ? " (draft)" : ""}`));

const destPath = `hostLogos/${uid}/logo.png`;
if (!WRITE) {
  console.log(`\nDry run. Would upload to ${destPath}, set owners/${uid}.organizerLogoUrl and hostLogoUrl on ${events.size} event(s). Re-run with --write.`);
  process.exit(0);
}
const bucket = getStorage().bucket();
const token = randomUUID();
await bucket.upload(LOGO.pathname, { destination: destPath, metadata: { contentType: "image/png", cacheControl: "public, max-age=3600", metadata: { firebaseStorageDownloadTokens: token } } });
const url = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(destPath)}?alt=media&token=${token}`;
await db.collection("owners").doc(uid).set({ organizerLogoUrl: url }, { merge: true });
const batch = db.batch();
events.docs.forEach((d) => batch.update(d.ref, { hostLogoUrl: url }));
await batch.commit();
console.log(`Uploaded. organizerLogoUrl set, hostLogoUrl on ${events.size} event(s):\n${url}`);
process.exit(0);
