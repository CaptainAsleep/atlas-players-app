import test from "node:test";
import assert from "node:assert/strict";
import { upcomingLiveEvents, ownerDeletionDue, emailsMatch, FIELD_UNCLAIM, detroitToday } from "./ownerAccounts.js";

test("owner upcoming events: only live ones from today on count", () => {
  const evs = [
    { id: "a", date: "2026-12-20" },
    { id: "b", date: "2026-12-01" },
    { id: "c", date: "2026-12-10", endDate: "2026-12-14" },
    { id: "d", date: "2027-01-05", canceled: true },
    { id: "e", date: "2027-01-05", draft: true },
    { id: "f", date: "2027-01-05", deleted: true },
    { id: "g" },
  ];
  assert.deepEqual(upcomingLiveEvents(evs, "2026-12-13").map((e) => e.id), ["a", "c"]);
});

test("owner deletion is due 12 months after deactivating", () => {
  const now = Date.parse("2027-12-14T12:00:00Z");
  assert.equal(ownerDeletionDue(Date.parse("2026-12-13T12:00:00Z"), now), true);
  assert.equal(ownerDeletionDue(Date.parse("2027-06-01T12:00:00Z"), now), false);
  assert.equal(ownerDeletionDue(NaN, now), false);
});

test("delete confirmation email must match, ignoring case and spaces", () => {
  assert.equal(emailsMatch(" Pat@Example.com ", "pat@example.com"), true);
  assert.equal(emailsMatch("", ""), false);
  assert.equal(emailsMatch("pat@example.co", "pat@example.com"), false);
  assert.deepEqual(Object.keys(FIELD_UNCLAIM).sort(), ["claimPending", "claimRequestedBy", "claimed", "ownerEmailDomain", "ownerId"]);
});

test("Detroit date", () => {
  assert.equal(detroitToday(Date.parse("2027-01-01T04:59:00Z")), "2026-12-31");
  assert.equal(detroitToday(Date.parse("2027-01-01T05:00:00Z")), "2027-01-01");
});
