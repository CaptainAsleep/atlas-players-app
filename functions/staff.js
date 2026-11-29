import { wallClockToUtcMs } from "./eventClose.js";
// Field Staff Logins (2026-10-27) — pure helpers, no Firestore, so they can be
// unit-tested (staff.test.mjs). See firestore.rules "Field Staff Logins" and
// the project doc claude/atlas-staff-logins-scope.md.

// Max staff per field, counting pending invites (Michael, 2026-10-27).
export const STAFF_CAP = 20;

// Minimum gap between invite emails to the same pending invite.
export const STAFF_INVITE_COOLDOWN_MS = 60 * 1000;

// Minimum gap between staff verification emails to the same account.
export const STAFF_VERIFY_COOLDOWN_MS = 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function normalizeStaffEmail(email) {
  return String(email ?? "").trim().toLowerCase();
}

export function isValidEmail(email) {
  const e = normalizeStaffEmail(email);
  return e.length >= 3 && e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
}

// Name the owner types for a staff member: trimmed, inner whitespace
// collapsed, max 60 chars. Empty means "not given" (caller falls back).
export function cleanStaffName(name) {
  return String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
}

function utcDayStartMs(dateStr) {
  if (typeof dateStr !== "string" || !DATE_RE.test(dateStr)) return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  const ms = Date.UTC(y, m - 1, d);
  return Number.isFinite(ms) ? ms : null;
}

// The event-day window staff access is locked to. MUST match
// staffWindowOpen() in firestore.rules: from UTC midnight of the event date
// until UTC midnight two days after the last event day (endDate if valid,
// else date). In US local time: the evening before the event (8pm Eastern /
// 5pm Pacific) until the evening after it ends.
export function staffWindowOpen(dateStr, endDateStr, nowMs = Date.now()) {
  const start = utcDayStartMs(dateStr);
  if (start === null) return false;
  const end = utcDayStartMs(endDateStr) ?? start;
  return nowMs >= start && nowMs < end + 2 * DAY_MS;
}

// ===========================================================================
// Crew + per-event assignments (2026-11-29). Project doc
// claude/atlas-major-staff-scope.md. Pure helpers for index.js and tests.
// ===========================================================================

export const STAFF_JOBS = ["checkIn", "packCheck", "chrono"];
export const STAFF_JOB_LABELS = { checkIn: "Check-in", packCheck: "Pack List", chrono: "Chrono" };
// Chrono isn't built yet (decision 29): stored, never shown or emailed.
export const VISIBLE_STAFF_JOBS = ["checkIn", "packCheck"];
export const DECLINE_NOTE_MAX = 200;

// { checkIn, packCheck, chrono } with every key a boolean. Missing keys
// fall back to `fill` (new crew and new assignments: all on, decision 15).
export function cleanPermissions(p, fill = true) {
  const src = p && typeof p === "object" ? p : {};
  const out = {};
  for (const j of STAFF_JOBS) out[j] = typeof src[j] === "boolean" ? src[j] : fill;
  return out;
}

export function samePermissions(a, b) {
  const x = cleanPermissions(a, false);
  const y = cleanPermissions(b, false);
  return STAFF_JOBS.every((j) => x[j] === y[j]);
}

// "Check-in, Pack List" — visible jobs only.
export function jobsLabel(p) {
  const c = cleanPermissions(p, false);
  const names = VISIBLE_STAFF_JOBS.filter((j) => c[j]).map((j) => STAFF_JOB_LABELS[j]);
  return names.length ? names.join(", ") : "No jobs yet";
}

// Path segments of a crew list: field crew lives under the field, an
// organizer's crew under their owners doc.
export function crewCollectionPath(scope) {
  if (!scope || typeof scope.id !== "string" || !scope.id) return null;
  if (scope.kind === "field") return ["fields", scope.id];
  if (scope.kind === "organizer") return ["owners", scope.id];
  return null;
}

// The crew that owns an event: an organizer's Major → that organizer's
// crew; a field event → that field's crew. (A venue's crew on a hosted
// Major is assigned by the venue owner, never automatically.)
export function eventOwnCrewScope(ev) {
  if (!ev) return null;
  if (ev.hostOwnerId) return { kind: "organizer", id: ev.hostOwnerId };
  if (ev.fieldId) return { kind: "field", id: ev.fieldId };
  return null;
}

// Day-of window (decision 14/28): local midnight on the first day until
// local midnight after the last day, in the event's own time zone.
export function staffWindowFor(dateStr, endDateStr, timeZone) {
  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  if (typeof dateStr !== "string" || !DATE.test(dateStr)) return null;
  const last = typeof endDateStr === "string" && DATE.test(endDateStr) && endDateStr >= dateStr ? endDateStr : dateStr;
  const [y, m, d] = last.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  const startMs = wallClockToUtcMs(dateStr, 0, timeZone);
  const endMs = wallClockToUtcMs(next, 0, timeZone);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return null;
  return { startMs, endMs };
}

// Is the event's staff day open now? Stored window if there is one,
// otherwise the legacy UTC window (events the trigger hasn't stamped yet).
export function staffDayOpen(ev, nowMs = Date.now()) {
  const w = ev?.staffWindow;
  const s = w?.startAt?.toMillis ? w.startAt.toMillis() : (typeof w?.startAt === "number" ? w.startAt : null);
  const e = w?.endAt?.toMillis ? w.endAt.toMillis() : (typeof w?.endAt === "number" ? w.endAt : null);
  if (s !== null && e !== null) return nowMs >= s && nowMs < e;
  return staffWindowOpen(ev?.date, ev?.endDate, nowMs);
}

export function assignmentActive(a) {
  return !!a && a.removed !== true && !a.declined;
}

// May this assignment do `job` on this event right now? Mirrors canStaffAs()
// in firestore.rules. `crew` is the person's doc on the crew list the
// assignment came from (null if they were removed from it).
// Which crews count: a field event → its field's crew; a Major → the
// organizer's crew (when the organizer checks in, for check-in), or the
// linked venue's crew (when the venue checks in).
export function staffAccess({ ev, assignment, crew, job, nowMs = Date.now(), venueChecksIn = false, organizerChecksIn = true }) {
  if (!assignmentActive(assignment)) return { ok: false, reason: "not-assigned" };
  if (cleanPermissions(assignment.permissions, false)[job] !== true) return { ok: false, reason: "no-job" };
  if (!crew || !crew.agreementVersion) return { ok: false, reason: "not-crew" };
  const scope = assignment.crewScope || {};
  let crewFits = false;
  if (!ev?.hostOwnerId) {
    crewFits = scope.kind === "field" && scope.id === ev?.fieldId;
  } else if (scope.kind === "organizer" && scope.id === ev.hostOwnerId) {
    crewFits = job !== "checkIn" || organizerChecksIn;
  } else if (scope.kind === "field" && ev.venueLinked === true && scope.id === ev.venueFieldId) {
    crewFits = venueChecksIn;
  }
  if (!crewFits) return { ok: false, reason: "wrong-crew" };
  if (!staffDayOpen(ev, nowMs)) return { ok: false, reason: "closed" };
  return { ok: true };
}

// Server-kept staffing summary on the event (drives Needs Attention).
// assignments: [{ uid, name, permissions, removed, declined, crewScope }]
// crewByUid: { [uid]: crew doc data | null } for the active assignments.
export function computeStaffSummary(assignments, crewByUid = {}) {
  const out = { assigned: 0, checkIn: 0, packCheck: 0, chrono: 0, notReady: [], declined: [] };
  for (const a of assignments || []) {
    if (!a || a.removed === true) continue;
    if (a.declined) {
      out.declined.push({ uid: a.uid, name: a.name || "Staff", note: String(a.declined.note || "").slice(0, DECLINE_NOTE_MAX) });
      continue;
    }
    out.assigned += 1;
    const p = cleanPermissions(a.permissions, false);
    for (const j of STAFF_JOBS) if (p[j]) out[j] += 1;
    const c = crewByUid[a.uid];
    if (!c || !c.agreementVersion) out.notReady.push({ uid: a.uid, name: a.name || "Staff" });
  }
  out.notReady = out.notReady.slice(0, 20);
  out.declined = out.declined.slice(0, 20);
  return out;
}

export function sameSummary(a, b) {
  return JSON.stringify(a || null) === JSON.stringify(b || null);
}

// What an assignment write means, for emails (decision 23, 27).
// Returns "added" | "jobs" | "declined" | null. Only changes made by a person
// count; the server's own writes (updatedBy "system") never email staff.
export function assignmentChange(before, after) {
  if (!after) return null;
  const by = after.updatedBy;
  if (!by || by === "system") return null;
  if (by === after.uid) {
    return after.declined && !before?.declined ? "declined" : null;
  }
  const wasOn = assignmentActive(before);
  const isOn = assignmentActive(after);
  if (isOn && !wasOn) return "added";
  if (isOn && wasOn && !samePermissions(before.permissions, after.permissions)) return "jobs";
  return null;
}
