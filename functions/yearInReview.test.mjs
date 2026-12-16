import test from "node:test";
import assert from "node:assert/strict";
import { defaultReviewYear, playerYearStats, groupBookingsByUid, planRecipients, renderYearInReviewEmail, YIR_APP_URL } from "./yearInReview.js";

test("review year: January is last year, Detroit time", () => {
  assert.equal(defaultReviewYear(Date.parse("2026-12-26T15:00:00Z")), 2026);
  assert.equal(defaultReviewYear(Date.parse("2027-01-15T15:00:00Z")), 2026);
  // 03:00 UTC on Feb 1 is still Jan 31 in Detroit.
  assert.equal(defaultReviewYear(Date.parse("2027-02-01T03:00:00Z")), 2026);
  assert.equal(defaultReviewYear(Date.parse("2027-02-01T12:00:00Z")), 2027);
});

test("stats count only checked-in, player-played bookings in the year", () => {
  const bookings = [
    { checkedIn: true, date: "2026-05-01", fieldId: "a", fieldName: "A" },
    { checkedIn: true, date: "2026-06-01", fieldId: "a", fieldName: "A" },
    { checkedIn: true, date: "2026-07-01", fieldId: "b", fieldName: "B" },
    { checkedIn: false, date: "2026-08-01", fieldId: "c", fieldName: "C" },
    { checkedIn: true, date: "2025-08-01", fieldId: "d", fieldName: "D" },
    { checkedIn: true, guardianPlaying: false, date: "2026-09-01", fieldId: "e", fieldName: "E" },
    { checkedIn: true, date: "2026-10-01", fieldId: null, hostOwnerId: "o1", eventId: "m1", fieldName: "Black Mire" },
  ];
  const patches = [{ addedAtMs: Date.parse("2026-03-01T00:00:00Z") }, { addedAtMs: Date.parse("2025-03-01T00:00:00Z") }, {}];
  const s = playerYearStats(bookings, patches, 2026);
  assert.equal(s.eventsAttended, 4);
  assert.equal(s.fieldsVisited, 3);
  assert.equal(s.mostVisitedField, "A");
  assert.equal(s.patchesEarned, 1);
  assert.equal(playerYearStats([], [], 2026).eventsAttended, 0);
});

test("multi-day events count by end date", () => {
  assert.equal(playerYearStats([{ checkedIn: true, date: "2025-12-31", endDate: "2026-01-01", fieldId: "a" }], [], 2026).eventsAttended, 1);
});

test("grouping by uid", () => {
  const g = groupBookingsByUid([{ uid: "u1", data: { a: 1 } }, { uid: "u1", data: { a: 2 } }, { uid: "u2", data: {} }, { uid: null, data: {} }]);
  assert.equal(g.get("u1").length, 2);
  assert.equal(g.get("u2").length, 1);
  assert.equal(g.size, 2);
});

test("recipient plan skips the right people", () => {
  const { send, skipped } = planRecipients([
    { uid: "a", email: "A@X.com", eventsAttended: 2 },
    { uid: "b", email: "b@x.com", eventsAttended: 0 },
    { uid: "c", email: "", eventsAttended: 1 },
    { uid: "d", email: "d@x.com", eventsAttended: 1, disabled: true },
    { uid: "e", email: "e@x.com", eventsAttended: 1 },
    { uid: "f", email: "f@x.com", eventsAttended: 1 },
  ], { unsubscribed: new Set(["e@x.com"]), alreadySent: new Set(["f"]) });
  assert.deepEqual(send.map((r) => r.uid), ["a"]);
  assert.equal(send[0].email, "a@x.com");
  assert.deepEqual(skipped, { noEmail: 1, disabled: 1, unsubscribed: 1, alreadySent: 1 });
});

test("email escapes the callsign and links to the recap", () => {
  const html = renderYearInReviewEmail({ callsign: "<b>Ace</b>", year: 2026, stats: { eventsAttended: 1, fieldsVisited: 1, mostVisitedField: "A", patchesEarned: 0 } });
  assert.ok(html.includes("&lt;b&gt;Ace&lt;/b&gt;"));
  assert.ok(html.includes(YIR_APP_URL));
  assert.ok(html.includes("1</div>"));
  assert.ok(!html.includes("Patch earned"));
  assert.ok(!html.includes("most time at"));
  assert.ok(html.includes("2027"));
});
