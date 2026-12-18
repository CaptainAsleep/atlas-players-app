// Schedule of events (2026-12-18, Michael; Event Briefing scope part 2,
// claude/atlas-event-schedule.md). A Major's organizer adds
// ev.schedule = [{ id, day: "YYYY-MM-DD", time: "HH:MM", endTime?, title, note? }]
// in Atlas Major; players see it on the event page and from the Home event
// card, with "Now / Next" on event day. Times are the venue's local time.
// MIRROR of the shape written by atlas-major/src/App.jsx scheduleFromForm.
import { timeZoneForState, wallClockToUtcMs } from "./eventClose";

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

// Valid items, sorted by day then time. Majors only.
export function eventSchedule(ev) {
  if (!ev?.isMajor || !Array.isArray(ev.schedule)) return [];
  return ev.schedule
    .filter((it) => it && DAY_RE.test(it.day) && TIME_RE.test(it.time) && typeof it.title === "string" && it.title.trim())
    .map((it, i) => ({
      id: typeof it.id === "string" && it.id ? it.id : `s${i}`,
      day: it.day,
      time: it.time,
      endTime: TIME_RE.test(it.endTime || "") ? it.endTime : null,
      title: it.title.trim().slice(0, 80),
      note: typeof it.note === "string" ? it.note.trim().slice(0, 400) : "",
    }))
    .sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time));
}

// [{ day, items }] in order.
export function scheduleByDay(items) {
  const out = [];
  for (const it of items) {
    const last = out[out.length - 1];
    if (last && last.day === it.day) last.items.push(it);
    else out.push({ day: it.day, items: [it] });
  }
  return out;
}

// Which item is on now and which is next, at nowMs, in the venue's time zone.
// An item without an end time runs until the next item that day starts, or
// for an hour when it's the day's last.
export function scheduleNowNext(ev, items, nowMs = Date.now()) {
  if (!items.length) return { now: null, next: null };
  const tz = timeZoneForState(ev?.venueState);
  const timed = items.map((it) => ({ ...it, startMs: wallClockToUtcMs(it.day, mins(it.time), tz) }));
  timed.forEach((it, i) => {
    const nextSameDay = timed[i + 1] && timed[i + 1].day === it.day ? timed[i + 1] : null;
    if (it.endTime) {
      const end = mins(it.endTime);
      it.endMs = wallClockToUtcMs(it.day, end > mins(it.time) ? end : end + 1440, tz);
    } else {
      it.endMs = nextSameDay ? nextSameDay.startMs : it.startMs + 60 * 60000;
    }
  });
  const now = timed.find((it) => it.startMs <= nowMs && nowMs < it.endMs) || null;
  const next = timed.find((it) => it.startMs > nowMs) || null;
  return { now, next };
}
