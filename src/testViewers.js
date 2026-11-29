// Accounts that can see test organizer events (events with testEvent: true,
// created by an owners/{uid}.testAccount organizer). Everyone else never
// sees them anywhere in the app. Michael's player account only (Rogue
// removed 2026-11-28, per Michael).
export const TEST_VIEWER_UIDS = new Set([
  "lg4HMLTJvsPfSEN1pvNhMV4fbct1", // Atlas (Michael)
]);
export const isTestViewer = (uid) => !!uid && TEST_VIEWER_UIDS.has(uid);
