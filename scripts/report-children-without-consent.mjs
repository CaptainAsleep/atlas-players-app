// Read-only preview for privatizeChildrenWithoutConsent (2026-12-13): which
// public child profiles have no current parent consent, so would be made
// private on Jan 1, 2027. Changes nothing.
//
//   node scripts/report-children-without-consent.mjs
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { readFileSync } from "node:fs";
import { childConsentIsCurrent } from "../functions/cards.js";

initializeApp({ credential: cert(JSON.parse(readFileSync(new URL("./serviceAccountKey.json", import.meta.url)))) });
const db = getFirestore();

const links = await db.collection("childPublicLinks").get();
let missing = 0;
for (const l of links.docs) {
  const { guardianUid, dependentId } = l.data() || {};
  if (!guardianUid || !dependentId) continue;
  const consent = await db.collection("cardConsents").doc(guardianUid).collection("children").doc(dependentId).get();
  if (childConsentIsCurrent(consent.data())) continue;
  missing += 1;
  console.log(`no consent: guardian ${guardianUid} child ${dependentId}`);
}
console.log(`${links.size} public child profiles, ${missing} without parent consent`);
