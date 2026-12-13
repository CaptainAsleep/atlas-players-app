// Deactivate / Delete my account (legal review 2026-12-13, Privacy Policy
// section 5). Pure helpers (no Firebase imports) so they can be unit-tested
// with `node --test functions/accountClosure.test.mjs`; the callables and
// the scheduled purge live in index.js.
//
// - Deactivate hides the player (publicProfiles/{uid}.deactivated, server
//   write only), makes their child profiles private and signs them out. The
//   data stays. Signing in again reactivates. After 12 months deactivated
//   with no sign-in, purgeDeactivatedAccounts deletes the account.
// - Delete erases the account right away (well inside the 30 days the
//   policy promises): child profiles, social and card data, photos, then
//   the sign-in itself. Kept, as the policy says: booking and payment
//   records (events/*/bookings, Stripe) and waiver signatures.
// - Accounts that are also field owners or organizers (owners/{uid}, same
//   Firebase project) are never deleted from the player app; they're told
//   to contact support, so an owner's payouts and events aren't orphaned.

export const DEACTIVATED_PURGE_DAYS = 365;
const DAY_MS = 24 * 60 * 60 * 1000;

// Delete needs a fresh sign-in, like Firebase's own deleteUser.
export const DELETE_SIGNIN_MAX_AGE_S = 15 * 60;

export function signedInRecently(authTimeSec, nowMs, maxAgeS = DELETE_SIGNIN_MAX_AGE_S) {
  const t = Number(authTimeSec);
  if (!Number.isFinite(t) || t <= 0) return false;
  return nowMs / 1000 - t <= maxAgeS;
}

// Accounts deactivated at or before this moment are due for deletion.
export function purgeCutoff(nowMs) {
  return new Date(nowMs - DEACTIVATED_PURGE_DAYS * DAY_MS);
}

// Due only if still deactivated and nobody signed in after deactivating
// (signing in reactivates, but a sign-in that never reached the app must
// not be deleted either).
export function purgeDue({ deactivatedAtMs, lastSignInMs, nowMs }) {
  if (!Number.isFinite(deactivatedAtMs)) return false;
  if (deactivatedAtMs > purgeCutoff(nowMs).getTime()) return false;
  if (Number.isFinite(lastSignInMs) && lastSignInMs > deactivatedAtMs) return false;
  return true;
}

// Top-level docs keyed by the player's uid that go with the account.
export const UID_KEYED_COLLECTIONS = ["cardConsents", "cardPackConsents", "cardBeta", "creatorTags", "playerAreas"];

// Top-level collections with a field naming the player, deleted by query.
export const UID_FIELD_QUERIES = [
  ["friendRequests", "fromUid"],
  ["friendRequests", "toUid"],
  ["activity", "actorUid"],
  ["cardCollections", "collectorUid"],
  ["cardCollections", "ownerId"],
];

// --- Owner / organizer accounts (admin portal, 2026-12-13) -----------------
// The owner and Majors apps have no Deactivate button; Privacy section 5
// sends those requests to support, and Michael handles them in the admin
// portal (adminDeactivateOwner / adminReactivateOwner / adminDeleteOwner).

// Same fields the Field Owner app's own Delete Account clears on each field.
export const FIELD_UNCLAIM = { ownerId: null, claimed: false, ownerEmailDomain: null, claimPending: false, claimRequestedBy: null };

// Events still to come that people may hold tickets for. events: [{ id,
// ...data }]; todayStr: "YYYY-MM-DD" (Detroit).
export function upcomingLiveEvents(events, todayStr) {
  return events.filter((e) => !e.draft && !e.deleted && !e.canceled && (e.endDate || e.date || "") >= todayStr);
}

// Deactivated long enough that the policy says to delete it.
export function ownerDeletionDue(deactivatedAtMs, nowMs) {
  return Number.isFinite(deactivatedAtMs) && deactivatedAtMs <= purgeCutoff(nowMs).getTime();
}

export function emailsMatch(a, b) {
  const x = String(a || "").trim().toLowerCase();
  return !!x && x === String(b || "").trim().toLowerCase();
}
