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

