import test from "node:test";
import assert from "node:assert/strict";
import { termsOf, sameTerms, normalizeCounter, VenueRequestError, approvalNeeded, describeTerms, changedTermLabels, cleanNote } from "./venueRequests.js";

test("termsOf / sameTerms ignore other keys and normalize capacity", () => {
  const a = { date: "2026-12-12", endDate: "2026-12-13", startTime: "09:00", endTime: "17:00", maxCapacity: 120, title: "A" };
  assert.ok(sameTerms(a, { ...a, title: "B" }));
  assert.ok(!sameTerms(a, { ...a, maxCapacity: 100 }));
  assert.deepEqual(termsOf({ date: "2026-12-12", maxCapacity: "" }), { date: "2026-12-12", endDate: "", startTime: "", endTime: "", maxCapacity: null, checkInBy: "organizer" });
  assert.ok(!sameTerms(a, { ...a, checkInBy: "venue" }));
  assert.ok(sameTerms(a, { ...a, checkInBy: "organizer" }));
});

test("normalizeCounter validates", () => {
  assert.deepEqual(normalizeCounter({ date: "2026-12-12", endDate: "2026-12-12", startTime: "08:00", maxCapacity: "80" }),
    { date: "2026-12-12", endDate: "", startTime: "08:00", endTime: "", maxCapacity: 80, checkInBy: "organizer" });
  assert.equal(normalizeCounter({ date: "2026-12-12", checkInBy: "both" }).checkInBy, "both");
  assert.throws(() => normalizeCounter({ date: "2026-12-12", checkInBy: "staff" }), VenueRequestError);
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
    "Sat, Dec 12, 2026 – Sun, Dec 13, 2026 · 9:00 AM – 5:00 PM · up to 120 players · organizer checks in");
  assert.deepEqual(changedTermLabels({ date: "2026-12-12", maxCapacity: 120 }, { date: "2026-12-13", maxCapacity: 100 }), ["dates", "capacity"]);
  assert.equal(cleanNote("  hi  "), "hi");
  assert.deepEqual(changedTermLabels({ date: "2026-12-12" }, { date: "2026-12-12", checkInBy: "venue" }), ["check-in"]);
});

test("venueChecksIn / organizerChecksIn", async () => {
  const { venueChecksIn, organizerChecksIn } = await import("./venueRequests.js");
  const ev = { isMajor: true, venueLinked: true, venueFieldId: "f" };
  assert.equal(venueChecksIn({ ...ev, checkInBy: "venue" }), true);
  assert.equal(venueChecksIn({ ...ev, checkInBy: "both" }), true);
  assert.equal(venueChecksIn({ ...ev }), false);
  assert.equal(venueChecksIn({ ...ev, checkInBy: "venue", venueLinked: false }), false);
  assert.equal(organizerChecksIn({ checkInBy: "venue" }), false);
  assert.equal(organizerChecksIn({ checkInBy: "both" }), true);
  assert.equal(organizerChecksIn({}), true);
});
