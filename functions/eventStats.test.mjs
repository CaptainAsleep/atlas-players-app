import test from "node:test";
import assert from "node:assert/strict";
import { isValidEventId, statsDayKey, planView, planCheckoutStart, shouldSkipView, canReadEventStats, summarizeFunnel, normalizeFunnelRequest, MAX_FUNNEL_EVENTS } from "./eventStats.js";

test("event ids", () => {
  assert.equal(isValidEventId("abc_123-X"), true);
  assert.equal(isValidEventId("a/b"), false);
  assert.equal(isValidEventId(""), false);
  assert.equal(isValidEventId(42), false);
});

test("day key follows the zone", () => {
  // 2026-12-03 03:00 UTC is still Dec 2 in Detroit.
  const ms = Date.UTC(2026, 11, 3, 3, 0);
  assert.equal(statsDayKey("America/Detroit", ms), "2026-12-02");
  assert.equal(statsDayKey("UTC", ms), "2026-12-03");
});

test("one view per viewer per day", () => {
  assert.deepEqual(planView(null, "2026-12-02"), { count: true, newViewer: true });
  assert.deepEqual(planView({ lastViewDate: "2026-12-02" }, "2026-12-02"), { count: false, newViewer: false });
  assert.deepEqual(planView({ lastViewDate: "2026-12-01" }, "2026-12-02"), { count: true, newViewer: false });
});

test("checkout starts", () => {
  assert.deepEqual(planCheckoutStart(null, "d1"), { newStarter: true, countToday: true });
  assert.deepEqual(planCheckoutStart({ lastStartDate: "d1" }, "d1"), { newStarter: false, countToday: false });
  assert.deepEqual(planCheckoutStart({ lastStartDate: "d0" }, "d1"), { newStarter: false, countToday: true });
});

test("skip owner previews, drafts, tests", () => {
  assert.equal(shouldSkipView({ eventData: { hostOwnerId: "h" }, viewerUid: "h" }), true);
  assert.equal(shouldSkipView({ eventData: { fieldId: "f" }, viewerUid: "o", fieldOwnerId: "o" }), true);
  assert.equal(shouldSkipView({ eventData: { draft: true }, viewerUid: "p" }), true);
  assert.equal(shouldSkipView({ eventData: { testEvent: true }, viewerUid: "p" }), true);
  assert.equal(shouldSkipView({ eventData: null, viewerUid: "p" }), true);
  assert.equal(shouldSkipView({ eventData: { fieldId: "f" }, viewerUid: "p", fieldOwnerId: "o" }), false);
});

test("who can read stats", () => {
  assert.equal(canReadEventStats({ eventData: { hostOwnerId: "h" }, callerUid: "h" }), true);
  assert.equal(canReadEventStats({ eventData: { hostOwnerId: "h" }, callerUid: "x", fieldOwnerId: "x" }), false);
  assert.equal(canReadEventStats({ eventData: { fieldId: "f" }, callerUid: "o", fieldOwnerId: "o" }), true);
  assert.equal(canReadEventStats({ eventData: { fieldId: "f" }, callerUid: "x", fieldOwnerId: "o" }), false);
  assert.equal(canReadEventStats({ eventData: { fieldId: "f" }, callerUid: "x", fieldOwnerId: null }), false);
});

test("funnel summary", () => {
  const s = summarizeFunnel({
    root: { views: 9, uniqueViewers: 4, trackingSince: "2026-12-02" },
    days: [{ date: "2026-12-03", views: 2 }, { date: "2026-12-02", views: 7, newViewers: 4, checkoutsStarted: 2 }],
    viewerUids: ["a", "b", "c", "d"],
    starterUids: ["a", "b", "e"],
    bookings: [{ uid: "a", paid: true }, { uid: "c", paid: false }, { uid: "z", paid: true }, { uid: "b", paid: true, isTest: true }],
  });
  assert.equal(s.views, 9);
  assert.equal(s.uniqueViewers, 4);
  assert.equal(s.viewersWhoBooked, 2); // a, c
  assert.equal(s.checkoutsStarted, 3);
  assert.equal(s.checkoutsCompleted, 1); // a (b is a test booking)
  assert.equal(s.checkoutsAbandoned, 2);
  assert.deepEqual(s.days.map((d) => d.date), ["2026-12-02", "2026-12-03"]);
  assert.equal(s.days[1].newViewers, 0);
});

test("no tracking yet", () => {
  const s = summarizeFunnel({ root: null });
  assert.equal(s.tracking, false);
  assert.equal(s.views, 0);
  assert.equal(s.checkoutsAbandoned, 0);
});

test("request normalization", () => {
  assert.deepEqual(normalizeFunnelRequest({ eventIds: ["a", "a", "b/c", "d"] }), ["a", "d"]);
  assert.throws(() => normalizeFunnelRequest({ eventIds: [] }));
  assert.equal(normalizeFunnelRequest({ eventIds: Array.from({ length: 300 }, (_, i) => `e${i}`) }).length, MAX_FUNNEL_EVENTS);
});
