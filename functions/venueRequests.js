// Venue approval for Atlas Major events (2026-11-28, per Michael). Pure
// helpers, no Firebase imports: `node --test functions/venueRequests.test.mjs`.
//
// When a Major's venue is a claimed Atlas field owned by someone else, the
// event can't go live until that field's owner approves it. The owner can
// approve, decline, or counter on the dates, times and capacity, with a note.
// Ticket money is untouched: the organizer is paid as for any Major; any
// venue fee is settled between them outside Atlas (Michael, 2026-11-28).
//
// Event fields (venueRequest and venueLinked are server-written only):
//   venueFieldId   the Atlas field the organizer picked as the venue
//   venueLinked    true once the link is legitimate (approved, the
//                  organizer's own field, or an unclaimed field) — the
//                  player app lists the event on that field's page
//   venueRequest   { fieldId, fieldName, fieldOwnerUid, organizerUid,
//                    organizerName, status: pending|countered|approved|declined,
//                    terms, counter, note, lastBy: organizer|venue, round,
//                    updatedAt }

export const VENUE_TERM_KEYS = ["date", "endDate", "startTime", "endTime", "maxCapacity", "checkInBy"];
// Who checks players in on the day (2026-11-28, negotiable like the dates):
//   organizer — the organizer owns the roster and check-in (default)
//   venue     — the venue (owner + its field staff) owns them; the organizer
//               keeps a read-only roster
//   both      — either side can check players in
export const CHECK_IN_BY = ["organizer", "venue", "both"];
export function checkInByOf(ev) {
  return CHECK_IN_BY.includes(ev?.checkInBy) ? ev.checkInBy : "organizer";
}
// The venue side may check in: the event's venue link is legitimate and the
// agreed check-in is venue or both.
export function venueChecksIn(ev) {
  return ev?.isMajor === true && ev?.venueLinked === true && typeof ev?.venueFieldId === "string" && ["venue", "both"].includes(checkInByOf(ev));
}
export function organizerChecksIn(ev) {
  return checkInByOf(ev) !== "venue";
}
export const VENUE_NOTE_MAX = 1000;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

// The negotiable terms of an event, normalized for comparison.
export function termsOf(ev) {
  const cap = Number(ev?.maxCapacity);
  return {
    date: typeof ev?.date === "string" ? ev.date : "",
    endDate: typeof ev?.endDate === "string" ? ev.endDate : "",
    startTime: typeof ev?.startTime === "string" ? ev.startTime : "",
    endTime: typeof ev?.endTime === "string" ? ev.endTime : "",
    maxCapacity: Number.isInteger(cap) && cap > 0 ? cap : null,
    checkInBy: checkInByOf(ev),
  };
}

export function sameTerms(a, b) {
  const x = termsOf(a);
  const y = termsOf(b);
  return VENUE_TERM_KEYS.every((k) => x[k] === y[k]);
}

export class VenueRequestError extends Error {}

// A venue's counter-proposal: every key required, validated. Throws
// VenueRequestError with a player-safe message.
export function normalizeCounter(input) {
  const c = input || {};
  const date = String(c.date || "");
  const endDate = String(c.endDate || "");
  const startTime = String(c.startTime || "");
  const endTime = String(c.endTime || "");
  if (!DATE_RE.test(date)) throw new VenueRequestError("Pick a start date for your counter.");
  if (endDate && (!DATE_RE.test(endDate) || endDate < date)) throw new VenueRequestError("The end date can't be before the start date.");
  if (startTime && !TIME_RE.test(startTime)) throw new VenueRequestError("That start time isn't valid.");
  if (endTime && !TIME_RE.test(endTime)) throw new VenueRequestError("That end time isn't valid.");
  let maxCapacity = null;
  if (c.maxCapacity !== null && c.maxCapacity !== undefined && String(c.maxCapacity).trim() !== "") {
    const n = Number(c.maxCapacity);
    if (!Number.isInteger(n) || n < 1 || n > 100000) throw new VenueRequestError("Capacity must be a whole number.");
    maxCapacity = n;
  }
  const checkInBy = c.checkInBy == null || c.checkInBy === "" ? "organizer" : c.checkInBy;
  if (!CHECK_IN_BY.includes(checkInBy)) throw new VenueRequestError("Pick who checks players in.");
  return { date, endDate: endDate === date ? "" : endDate, startTime, endTime, maxCapacity, checkInBy };
}

export function cleanNote(note) {
  return String(note || "").replace(/\r\n/g, "\n").trim().slice(0, VENUE_NOTE_MAX);
}

// Who decides, given the linked field: "none" (no field, unclaimed field,
// or the organizer's own field) or "venue".
export function approvalNeeded(field, organizerUid) {
  const owner = field?.ownerId || null;
  return owner && owner !== organizerUid ? "venue" : "none";
}

// "Sat, Dec 12 – Sun, Dec 13 · 9:00 AM – 5:00 PM · up to 120 players"
function fmtDate(d) {
  if (!DATE_RE.test(d || "")) return "";
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" });
}
function fmtTime(t) {
  const m = TIME_RE.exec(t || "") && /^(\d{2}):(\d{2})$/.exec(t);
  if (!m) return t || "";
  let h = Number(m[1]);
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${m[2]} ${ap}`;
}
export function describeTerms(t) {
  const x = termsOf(t);
  const dates = x.endDate ? `${fmtDate(x.date)} – ${fmtDate(x.endDate)}` : fmtDate(x.date);
  const times = x.startTime ? (x.endTime ? `${fmtTime(x.startTime)} – ${fmtTime(x.endTime)}` : `starts ${fmtTime(x.startTime)}`) : "";
  const cap = x.maxCapacity ? `up to ${x.maxCapacity} players` : "no player cap";
  const checkIn = { organizer: "organizer checks in", venue: "venue checks in", both: "both check in" }[x.checkInBy];
  return [dates, times, cap, checkIn].filter(Boolean).join(" · ");
}

// Which terms a counter changes, for the email ("Dates, Capacity").
export function changedTermLabels(from, to) {
  const a = termsOf(from);
  const b = termsOf(to);
  const out = [];
  if (a.date !== b.date || a.endDate !== b.endDate) out.push("dates");
  if (a.startTime !== b.startTime || a.endTime !== b.endTime) out.push("times");
  if (a.maxCapacity !== b.maxCapacity) out.push("capacity");
  if (a.checkInBy !== b.checkInBy) out.push("check-in");
  return out;
}
