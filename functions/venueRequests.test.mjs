import test from "node:test";
import assert from "node:assert/strict";
import { termsOf, sameTerms, normalizeCounter, VenueRequestError, approvalNeeded, describeTerms, changedTermLabels, cleanNote } from "./venueRequests.js";

test("termsOf / sameTerms ignore other keys and normalize capacity", () => {
  const a = { date: "2026-12-12", endDate: "2026-12-13", startTime: "09:00", endTime: "17:00", maxCapacity: 120, title: "A" };
  assert.ok(sameTerms(a, { ...a, title: "B" }));
  assert.ok(!sameTerms(a, { ...a, maxCapacity: 100 }));
  assert.deepEqual(termsOf({ date: "2026-12-12", maxCapacity: "" }), { date: "2026-12-12", endDate: "", startTime: "", endTime: "", maxCapacity: null });
});

test("normalizeCounter validates", () => {
  assert.deepEqual(normalizeCounter({ date: "2026-12-12", endDate: "2026-12-12", startTime: "08:00", maxCapacity: "80" }),
    { date: "2026-12-12", endDate: "", startTime: "08:00", endTime: "", maxCapacity: 80 });
  assert.throws(() => normalizeCounter({ date: "" }), VenueRequestError);
  assert.throws(() => normalizeCounter({ date: "2026-12-12", endDate: "2026-12-11" }), VenueRequestError);
  assert.throws(() => normalizeCounter({ date: "2026-12-12", maxCapacity: "1.5" }), VenueRequestError);
  assert.throws(() => normalizeCounter({ date: "2026-12-12", startTime: "9am" }), VenueRequestError);
});

test("approvalNeeded", () => {
  assert.equal(approvalNeeded(null, "o"), "none");
  assert.equal(approvalNeeded({ ownerId: null }, "o"), "none");
  assert.equal(approvalNeeded({ ownerId: "o" }, "o"), "none");
  assert.equal(approvalNeeded({ ownerId: "v" }, "o"), "venue");
});

test("describe + changed labels + note", () => {
  assert.equal(describeTerms({ date: "2026-12-12", endDate: "2026-12-13", startTime: "09:00", endTime: "17:00", maxCapacity: 120 }),
    "Sat, Dec 12, 2026 – Sun, Dec 13, 2026 · 9:00 AM – 5:00 PM · up to 120 players");
  assert.deepEqual(changedTermLabels({ date: "2026-12-12", maxCapacity: 120 }, { date: "2026-12-13", maxCapacity: 100 }), ["dates", "capacity"]);
  assert.equal(cleanNote("  hi  "), "hi");
});
