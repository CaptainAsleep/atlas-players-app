// Read-only: where Atlas players are from, from playerAreas (state + ~7mi
// rounded point, saved by saveHomeArea since 2026-12-02). Makes no writes.
// Run: node scripts/player-areas-report.mjs
// Writes the tables to scripts/player-areas-report.md
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { readFileSync, writeFileSync } from "fs";

initializeApp({ credential: cert(JSON.parse(readFileSync(new URL("./serviceAccountKey.json", import.meta.url)))) });
const db = getFirestore();

const miles = (a, b) => {
  const R = 3958.8, r = (d) => (d * Math.PI) / 180;
  const x = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

const [areasSnap, usersCount, fieldsSnap] = await Promise.all([
  db.collection("playerAreas").get(),
  db.collection("users").count().get(),
  db.collection("fields").get(),
]);
const totalUsers = usersCount.data().count;
const fields = fieldsSnap.docs.map((d) => ({ name: d.data().name, ...d.data() }))
  .filter((f) => typeof f.lat === "number" && typeof f.lng === "number" && !f.closed && !f.delisted);
const areas = areasSnap.docs.map((d) => d.data()).filter((a) => typeof a.lat === "number");

const byState = {};
const byField = {};
for (const a of areas) {
  const s = a.state || "Unknown / outside US";
  byState[s] = (byState[s] || 0) + 1;
  let best = null;
  for (const f of fields) { const m = miles(a, f); if (!best || m < best.m) best = { f, m }; }
  const key = best ? `${best.f.name} (${best.f.state || ""})` : "No field";
  byField[key] ??= { n: 0, dist: [] };
  byField[key].n++; if (best) byField[key].dist.push(best.m);
}
const pct = (n) => ((100 * n) / areas.length).toFixed(0) + "%";
let out = `Players with a saved area: ${areas.length} of ${totalUsers} accounts (${((100 * areas.length) / totalUsers).toFixed(0)}%)\n\n| State | Players | Share |\n|---|---|---|\n`;
for (const [s, n] of Object.entries(byState).sort((a, b) => b[1] - a[1])) out += `| ${s} | ${n} | ${pct(n)} |\n`;
out += `\n| Nearest field | Players | Median miles |\n|---|---|---|\n`;
for (const [k, v] of Object.entries(byField).sort((a, b) => b[1].n - a[1].n)) {
  const d = v.dist.sort((x, y) => x - y); const med = d.length ? d[Math.floor(d.length / 2)].toFixed(0) : "-";
  out += `| ${k} | ${v.n} | ${med} |\n`;
}
writeFileSync(new URL("./player-areas-report.md", import.meta.url), out);
console.log(out);
