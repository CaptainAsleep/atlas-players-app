import test from "node:test";
import assert from "node:assert/strict";
import { signedInRecently, purgeCutoff, purgeDue, DEACTIVATED_PURGE_DAYS } from "./accountClosure.js";

const DAY = 24 * 60 * 60 * 1000;
const now = Date.UTC(2027, 5, 1);

test("delete needs a sign-in in the last 15 minutes", () => {
  assert.equal(signedInRecently(now / 1000 - 60, now), true);
  assert.equal(signedInRecently(now / 1000 - 16 * 60, now), false);
  assert.equal(signedInRecently(undefined, now), false);
  assert.equal(signedInRecently("x", now), false);
});

test("deactivated accounts are purged after 12 months with no sign-in", () => {
  assert.equal(DEACTIVATED_PURGE_DAYS, 365);
  assert.equal(purgeCutoff(now).getTime(), now - 365 * DAY);
  const old = now - 366 * DAY;
  assert.equal(purgeDue({ deactivatedAtMs: old, lastSignInMs: old - DAY, nowMs: now }), true);
  assert.equal(purgeDue({ deactivatedAtMs: old, lastSignInMs: undefined, nowMs: now }), true);
  // Signed in after deactivating: not purged.
  assert.equal(purgeDue({ deactivatedAtMs: old, lastSignInMs: old + DAY, nowMs: now }), false);
  // Not 12 months yet.
  assert.equal(purgeDue({ deactivatedAtMs: now - 300 * DAY, lastSignInMs: undefined, nowMs: now }), false);
  assert.equal(purgeDue({ deactivatedAtMs: NaN, nowMs: now }), false);
});

import { upcomingLiveEvents, ownerDeletionDue, emailsMatch, FIELD_UNCLAIM } from "./accountClosure.js";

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
