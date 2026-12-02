import test from "node:test";
import assert from "node:assert/strict";
import { stateCode, normalizeArea, sameArea, distanceMiles, distanceBand, summarizeAreas } from "./playerAreas.js";

test("state codes", () => {
  assert.equal(stateCode("Michigan"), "MI");
  assert.equal(stateCode("mi"), "MI");
  assert.equal(stateCode("new york"), "NY");
  assert.equal(stateCode("Ontario"), null);
  assert.equal(stateCode(""), null);
});

test("normalize rounds to ~7 miles and validates", () => {
  assert.deepEqual(normalizeArea({ lat: 42.73456, lng: -84.55555, state: "Michigan" }), { lat: 42.7, lng: -84.6, state: "MI" });
  assert.deepEqual(normalizeArea({ lat: 43.6, lng: -79.4, state: "Ontario" }), { lat: 43.6, lng: -79.4, state: null });
  assert.throws(() => normalizeArea({ lat: "x", lng: 1 }));
  assert.throws(() => normalizeArea({ lat: 91, lng: 1 }));
  assert.throws(() => normalizeArea(null));
});

test("same area", () => {
  assert.equal(sameArea({ lat: 1, lng: 2, state: "MI" }, { lat: 1, lng: 2, state: "MI" }), true);
  assert.equal(sameArea({ lat: 1, lng: 2, state: "MI" }, { lat: 1, lng: 2.1, state: "MI" }), false);
  assert.equal(sameArea(null, { lat: 1, lng: 2 }), false);
});

test("distance + bands", () => {
  // Lansing -> Detroit is roughly 80 miles.
  const mi = distanceMiles(42.73, -84.55, 42.33, -83.05);
  assert.ok(mi > 70 && mi < 90, String(mi));
  assert.equal(distanceBand(3), "lt25");
  assert.equal(distanceBand(25), "25to50");
  assert.equal(distanceBand(80), "50to100");
  assert.equal(distanceBand(240), "100to250");
  assert.equal(distanceBand(900), "250plus");
});

test("summary counts states per player and distance per booking", () => {
  const ev1 = { lat: 42.73, lng: -84.55 };
  const ev2 = { lat: 42.33, lng: -83.05 };
  const s = summarizeAreas(
    [{ uid: "a", eventPoint: ev1 }, { uid: "a", eventPoint: ev2 }, { uid: "b", eventPoint: ev1 }, { uid: "c", eventPoint: null }, { uid: "d", eventPoint: ev1 }],
    { a: { lat: 42.7, lng: -84.6, state: "MI" }, b: { lat: 41.6, lng: -83.5, state: "OH" }, c: { lat: 42.7, lng: -84.6, state: "MI" } },
  );
  assert.equal(s.players, 4);
  assert.equal(s.known, 3);
  assert.deepEqual(s.byState, { MI: 2, OH: 1 });
  assert.equal(s.distanceKnown, 3); // c's event has no point, d has no area
  assert.equal(s.distance.lt25, 1); // a at the Lansing event
  assert.equal(s.distance["50to100"], 2); // a at Detroit, b (Toledo area) at Lansing
  assert.ok(s.avgMiles > 0);
});
