// Event analytics tracking (2026-12-02): event page views and the checkout
// funnel, for the Owners/Major apps' Analytics. Pure logic only, no Firebase
// imports, so it can be unit-tested with `node --test functions/eventStats.test.mjs`.
// Scope: project doc claude/atlas-major-analytics-scope.md (decision 24).
//
// Firestore shape (server-only — every read goes through getEventFunnel,
// which returns counts, never who viewed or who abandoned a checkout):
//   eventStats/{eventId}                  { views, uniqueViewers, checkoutsStarted, trackingSince, updatedAt }
//   eventStats/{eventId}/days/{YYYY-MM-DD} { date, views, newViewers, checkoutsStarted }
//   eventStats/{eventId}/viewers/{uid}     { firstViewedAt, lastViewDate, viewDays }
//   eventStats/{eventId}/checkouts/{uid}   { firstStartedAt, lastStartedAt, lastStartDate, starts }
//
// A "view" is one signed-in player opening the event page on a given day
// (local to the event's state): opening it ten times on Saturday is one
// view, opening it Saturday and Sunday is two. That keeps the counter
// impossible to inflate by refreshing, and is what "views by day" shows.

export const MAX_FUNNEL_EVENTS = 200;
const EVENT_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

export function isValidEventId(id) {
  return typeof id === "string" && EVENT_ID_RE.test(id);
}

// YYYY-MM-DD in the given IANA zone.
export function statsDayKey(timeZone, nowMs = Date.now()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(nowMs));
}

// Whether this view counts, given the viewer's marker doc (or null).
export function planView(viewerDoc, dayKey) {
  if (viewerDoc && viewerDoc.lastViewDate === dayKey) return { count: false, newViewer: false };
  return { count: true, newViewer: !viewerDoc };
}

// Same idea for checkout starts: each player counts once per event as a
// "starter" (for the funnel), and once per day on the day chart.
export function planCheckoutStart(markerDoc, dayKey) {
  return {
    newStarter: !markerDoc,
    countToday: !markerDoc || markerDoc.lastStartDate !== dayKey,
  };
}

// Owners never see their own previews or a test event in the numbers.
export function shouldSkipView({ eventData, viewerUid, fieldOwnerId }) {
  if (!eventData || eventData.deleted || eventData.draft || eventData.testEvent) return true;
  if (eventData.hostOwnerId && eventData.hostOwnerId === viewerUid) return true;
  if (fieldOwnerId && fieldOwnerId === viewerUid) return true;
  return false;
}

// Who may read an event's funnel: the Major host, or the field's owner.
export function canReadEventStats({ eventData, callerUid, fieldOwnerId }) {
  if (!eventData || !callerUid) return false;
  if (eventData.hostOwnerId) return eventData.hostOwnerId === callerUid;
  return !!fieldOwnerId && fieldOwnerId === callerUid;
}

const n = (v) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

// Counts only. bookings: [{ uid, paid, isTest }] from events/{id}/bookings.
// viewerUids / starterUids: the marker doc ids. days: the day docs' data.
export function summarizeFunnel({ root, days = [], viewerUids = [], starterUids = [], bookings = [] }) {
  const real = bookings.filter((b) => b && !b.isTest);
  const bookedUids = new Set(real.map((b) => b.uid).filter(Boolean));
  const paidUids = new Set(real.filter((b) => b.paid).map((b) => b.uid).filter(Boolean));
  const viewers = new Set(viewerUids);
  const starters = new Set(starterUids);
  let viewersWhoBooked = 0;
  viewers.forEach((u) => { if (bookedUids.has(u)) viewersWhoBooked += 1; });
  let checkoutsCompleted = 0;
  starters.forEach((u) => { if (paidUids.has(u)) checkoutsCompleted += 1; });
  const checkoutsStarted = starters.size;
  return {
    tracking: !!root,
    trackingSince: root?.trackingSince || null,
    views: n(root?.views),
    uniqueViewers: viewers.size || n(root?.uniqueViewers),
    viewersWhoBooked,
    checkoutsStarted,
    checkoutsCompleted,
    checkoutsAbandoned: Math.max(0, checkoutsStarted - checkoutsCompleted),
    days: days
      .filter((d) => d && typeof d.date === "string")
      .map((d) => ({ date: d.date, views: n(d.views), newViewers: n(d.newViewers), checkoutsStarted: n(d.checkoutsStarted) }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  };
}

export function normalizeFunnelRequest(data) {
  const ids = Array.isArray(data?.eventIds) ? data.eventIds : [];
  const clean = [...new Set(ids.filter(isValidEventId))];
  if (clean.length === 0) throw new Error("Pick at least one event.");
  return clean.slice(0, MAX_FUNNEL_EVENTS);
}
