// Owner / organizer accounts (admin portal, 2026-12-13). The owner and Majors
// apps have no Deactivate button; deactivation requests go to support, and
// Michael handles them in the admin portal's Owner accounts section through
// adminDeactivateOwner / adminReactivateOwner / adminDeleteOwner (index.js).
// Pure helpers, no Firebase imports, so they unit-test with
// `node --test functions/ownerAccounts.test.mjs`.

// Deactivated accounts are kept 12 months, then deleted (by hand, in the
// portal, which flags them "Due for deletion").
export const OWNER_PURGE_DAYS = 365;
const DAY_MS = 24 * 60 * 60 * 1000;

// Same fields the Field Owner app's own Delete Account clears on each field.
export const FIELD_UNCLAIM = { ownerId: null, claimed: false, ownerEmailDomain: null, claimPending: false, claimRequestedBy: null };

// Events still to come that people may hold tickets for. events: [{ id,
// ...data }]; todayStr: "YYYY-MM-DD" (Detroit).
export function upcomingLiveEvents(events, todayStr) {
  return events.filter((e) => !e.draft && !e.deleted && !e.canceled && (e.endDate || e.date || "") >= todayStr);
}

// Deactivated long enough that the policy says to delete it.
export function ownerDeletionDue(deactivatedAtMs, nowMs) {
  return Number.isFinite(deactivatedAtMs) && nowMs - deactivatedAtMs >= OWNER_PURGE_DAYS * DAY_MS;
}

export function emailsMatch(a, b) {
  const x = String(a || "").trim().toLowerCase();
  return !!x && x === String(b || "").trim().toLowerCase();
}

export function detroitToday(nowMs = Date.now()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Detroit", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(nowMs));
}
