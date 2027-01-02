import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { collection, documentId, getDocs, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { db } from "../lib/firebase";

// App-load reads (code review item 4, 2026-12-06). The app used to keep a
// live listener on every event ever written. Now:
//   - useUpcomingEvents: live, only events starting within the last
//     UPCOMING_LOOKBACK_DAYS or later (covers multi-day events in progress).
//   - the event store below: older events the app actually needs (your
//     bookings, a child's history, saved events, feed cards, a deep link, a
//     friend's profile, a team calendar), read once per session by id.
//   - useFieldPastEvents: a field page's past events, on demand, paged.

export const UPCOMING_LOOKBACK_DAYS = 14;

function localDateStr(d = new Date()) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function daysAgoStr(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return localDateStr(d);
}

// Soft-deleted events (owner app's deleteEvent) stay in Firestore so the
// admin portal can still see their booking/revenue history; drafts aren't
// published. Neither is ever shown here.
const isShown = (e) => !e.draft && !e.deleted;
const toEvent = (d) => ({ id: d.id, ...d.data() });

export function useUpcomingEvents() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  // Recomputed per mount; an app left open across midnight keeps the older
  // cutoff, which only means a few extra events, never missing ones.
  const [cutoff] = useState(() => daysAgoStr(UPCOMING_LOOKBACK_DAYS));

  useEffect(() => {
    const q = query(collection(db, "events"), where("date", ">=", cutoff), orderBy("date"));
    return onSnapshot(
      q,
      (snap) => {
        setEvents(snap.docs.map(toEvent).filter(isShown));
        setLoading(false);
      },
      (err) => {
        console.error("useUpcomingEvents error:", err);
        setLoading(false);
      }
    );
  }, [cutoff]);

  return { events, loading };
}

// ---------------------------------------------------------------------------
// Event store: one-shot reads by id, cached for the session.
// byId holds an event, or null once Firestore said it doesn't exist / is
// hidden, so a missing id is never re-read.
// ---------------------------------------------------------------------------
const byId = new Map();
const inFlight = new Set();
const subscribers = new Set();
let snapshot = { events: [], version: 0 };

function publish() {
  const events = [];
  for (const ev of byId.values()) if (ev) events.push(ev);
  snapshot = { events, version: snapshot.version + 1 };
  subscribers.forEach((fn) => fn());
}

function subscribe(fn) {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
}

// Has this id been answered (found, or confirmed missing)?
export function isEventResolved(id) {
  return byId.has(id);
}

// Put events already read elsewhere (e.g. a field's past events) into the
// store, so opening one finds it.
export function primeEvents(list) {
  let changed = false;
  for (const ev of list || []) {
    if (!ev?.id) continue;
    if (byId.get(ev.id) !== ev) {
      byId.set(ev.id, isShown(ev) ? ev : null);
      changed = true;
    }
  }
  if (changed) publish();
}

const CHUNK = 30; // Firestore's limit for an "in" filter

export function requestEvents(ids) {
  const missing = [...new Set((ids || []).filter((id) => typeof id === "string" && id && !byId.has(id) && !inFlight.has(id)))];
  if (missing.length === 0) return Promise.resolve();
  missing.forEach((id) => inFlight.add(id));
  const chunks = [];
  for (let i = 0; i < missing.length; i += CHUNK) chunks.push(missing.slice(i, i + CHUNK));
  return Promise.all(
    chunks.map(async (chunk) => {
      try {
        const snap = await getDocs(query(collection(db, "events"), where(documentId(), "in", chunk)));
        const found = new Map(snap.docs.map((d) => [d.id, toEvent(d)]));
        chunk.forEach((id) => {
          const ev = found.get(id);
          byId.set(id, ev && isShown(ev) ? ev : null);
        });
      } catch (err) {
        // Left unresolved so a later request can try again.
        console.error("requestEvents error:", err);
      } finally {
        chunk.forEach((id) => inFlight.delete(id));
      }
    })
  ).then(publish);
}

// Every event the store has read so far. Re-renders when it grows.
export function useStoredEvents() {
  return useSyncExternalStore(subscribe, () => snapshot).events;
}

// Ask the store for these ids (no-op for ids already read or in flight).
// Returns true once every id has an answer.
export function useRequestEvents(ids) {
  const key = useMemo(() => [...new Set((ids || []).filter(Boolean))].sort().join(","), [ids]);
  useSyncExternalStore(subscribe, () => snapshot);
  useEffect(() => {
    if (key) requestEvents(key.split(","));
  }, [key]);
  return !key || key.split(",").every(isEventResolved);
}

// ---------------------------------------------------------------------------
// A field page's past events, newest first, PAGE_SIZE at a time. Two
// queries: the field's own events, and Atlas Majors run there by an
// organizer (shown only once venueLinked, same rule as upcoming ones).
// ---------------------------------------------------------------------------
export const FIELD_PAST_PAGE_SIZE = 25;

export function useFieldPastEvents(fieldId) {
  const [pages, setPages] = useState(1);
  const [state, setState] = useState({ events: [], loading: false, hasMore: false });

  useEffect(() => setPages(1), [fieldId]);

  useEffect(() => {
    if (!fieldId) {
      setState({ events: [], loading: false, hasMore: false });
      return undefined;
    }
    let cancelled = false;
    const n = pages * FIELD_PAST_PAGE_SIZE;
    const today = localDateStr();
    setState((s) => ({ ...s, loading: true }));
    const own = query(collection(db, "events"), where("fieldId", "==", fieldId), where("date", "<", today), orderBy("date", "desc"), limit(n));
    const hosted = query(collection(db, "events"), where("venueFieldId", "==", fieldId), where("date", "<", today), orderBy("date", "desc"), limit(n));
    Promise.all([getDocs(own), getDocs(hosted)])
      .then(([ownSnap, hostedSnap]) => {
        if (cancelled) return;
        const merged = new Map();
        ownSnap.docs.forEach((d) => merged.set(d.id, toEvent(d)));
        hostedSnap.docs.forEach((d) => {
          const ev = toEvent(d);
          if (ev.isMajor === true && ev.venueLinked === true) merged.set(d.id, ev);
        });
        const all = [...merged.values()].sort((a, b) => b.date.localeCompare(a.date));
        primeEvents(all);
        setState({
          events: all.filter(isShown).slice(0, n),
          loading: false,
          hasMore: ownSnap.size === n || hostedSnap.size === n,
        });
      })
      .catch((err) => {
        console.error("useFieldPastEvents error:", err);
        if (!cancelled) setState((s) => ({ ...s, loading: false }));
      });
    return () => {
      cancelled = true;
    };
  }, [fieldId, pages]);

  return { ...state, showMore: () => setPages((p) => p + 1) };
}

// ---------------------------------------------------------------------------
// An Atlas Major organizer's events (organizer page, 2027-01-01). One read
// of every event this organizer hosts. Filtered on hostOwnerId alone so it
// needs no composite index; organizers have dozens of events, not
// thousands, so sorting here is fine. Upcoming ones also come live from
// useUpcomingEvents; this is what gives the page its past events.
// ---------------------------------------------------------------------------
export function useHostEvents(hostOwnerId) {
  // forId: whose events these are, so a new organizer reads as loading
  // from its first render instead of flashing "not found".
  const [state, setState] = useState({ forId: null, events: [], loading: false });

  useEffect(() => {
    if (!hostOwnerId) {
      setState({ forId: null, events: [], loading: false });
      return undefined;
    }
    let cancelled = false;
    setState({ forId: hostOwnerId, events: [], loading: true });
    getDocs(query(collection(db, "events"), where("hostOwnerId", "==", hostOwnerId)))
      .then((snap) => {
        if (cancelled) return;
        const all = snap.docs.map(toEvent).filter((e) => e.isMajor === true && typeof e.date === "string");
        primeEvents(all);
        setState({
          forId: hostOwnerId,
          events: all.filter(isShown).sort((a, b) => b.date.localeCompare(a.date)),
          loading: false,
        });
      })
      .catch((err) => {
        console.error("useHostEvents error:", err);
        if (!cancelled) setState({ forId: hostOwnerId, events: [], loading: false });
      });
    return () => {
      cancelled = true;
    };
  }, [hostOwnerId]);

  if (hostOwnerId && state.forId !== hostOwnerId) return { events: [], loading: true };
  return { events: state.events, loading: state.loading };
}
