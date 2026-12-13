import { useEffect, useState } from "react";
import { collection, deleteDoc, doc, getDoc, getDocs, increment, onSnapshot, orderBy, query, writeBatch } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "../lib/firebase";

// Does the current player have a real booking for this event? A single
// doc existence check, same idiom as favorites.
export function useMyBooking(uid, eventId) {
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!uid || !eventId) {
      setBooking(null);
      setLoading(false);
      return;
    }
    const unsub = onSnapshot(doc(db, "users", uid, "bookings", eventId), (snap) => {
      setBooking(snap.exists() ? snap.data() : null);
      setLoading(false);
    });
    return unsub;
  }, [uid, eventId]);

  return { booking, bookingLoading: loading };
}

// Everyone who's booked a specific event — public read, so this doubles as
// the "who's going" list on the event page.
export function useEventBookings(eventId) {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!eventId) {
      setBookings([]);
      setLoading(false);
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, "events", eventId, "bookings"), orderBy("bookedAt")),
      (snap) => {
        setBookings(snap.docs.map((d) => d.data()));
        setLoading(false);
      },
      (err) => {
        console.error("useEventBookings error:", err);
        setLoading(false);
      }
    );
    return unsub;
  }, [eventId]);

  return { bookings, bookingsLoading: loading };
}

// Child-only bookings (2026-10-21): a parent can book only their child
// profile(s). Those bookings carry guardianPlaying:false — the parent holds
// the booking (and its QR) but didn't play, so nothing that credits a
// player for attending (patches, achievements, Year in Review, a friend's
// view of their games) should count it. Absent = played, as before.
export function isPlayedBooking(b) {
  return b?.guardianPlaying !== false;
}

// True when a booking has child profiles on it (and so private
// attendeeDetails). A 1-child child-only booking has attendeeCount 1.
export function bookingHasChildren(b) {
  return (b?.attendeeCount || 1) > 1 || b?.guardianPlaying === false;
}

// A one-time (non-live) read of an event's bookings — used by the
// team-threshold patch check, which just needs a current count each time
// it runs, not a live subscription per event.
export async function getEventBookingsOnce(eventId) {
  const snap = await getDocs(collection(db, "events", eventId, "bookings"));
  return snap.docs.map((d) => d.data());
}

// A player's own full list of bookings — powers the real Schedule "Booked"
// tab. Denormalized enough (title/fieldName/date) to render without a
// second lookup per event.
export function useMyBookings(uid) {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!uid) {
      setBookings([]);
      setLoading(false);
      return;
    }
    const unsub = onSnapshot(
      collection(db, "users", uid, "bookings"),
      (snap) => {
        setBookings(snap.docs.map((d) => ({ eventId: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => {
        console.error("useMyBookings error:", err);
        setLoading(false);
      }
    );
    return unsub;
  }, [uid]);

  return { bookings, bookingsLoading: loading };
}

export function useBookingActions() {
  // Cloud-Function-only now, not a direct client write — firestore.rules
  // no longer allows a client to create a booking document at all. This
  // used to be a plain writeBatch straight from here with no server-side
  // price check behind it whatsoever (a real security gap: anyone could
  // call it directly for any event, paid or not, and get in for free).
  // bookFreeEvent resolves the real price itself and only writes if it
  // actually comes out to $0 — profile lookup and all three writes now
  // happen server-side, in one transaction, so this is just the trigger.
  // tickets (Majors, Phase B2): [{ key, selections, addons, answers }] —
  // one per person, sent as `attendees`; the server ignores the single-pick
  // fields when it's present.
  async function bookEvent(uid, profile, event, selectedChoice, location, attendeeDependentIds, selections, guardianPlaying = true, youth = null, tickets = null) {
    const call = httpsCallable(functions, "bookFreeEvent");
    // location is a best-effort { lat, lng } reading (or null) the caller
    // already tried to grab — used server-side only to decide the
    // Walk-On Survivor patch, never required for booking to succeed.
    await call({ eventId: event.id, selectedChoiceId: selectedChoice?.id || null, location: location || null, attendeeDependentIds: attendeeDependentIds || [], selections: selections && Object.keys(selections).length > 0 ? selections : null, guardianPlaying: guardianPlaying !== false, guardianOnSite: youth?.guardianOnSite === true, fullFaceAck: youth?.fullFaceAck === true, ...(tickets ? { attendees: tickets } : {}) });
  }

  async function cancelBooking(uid, eventId) {
    // A party booking frees one spot per attendee, and its private child
    // snapshots (a subcollection isn't removed with its parent doc) go with
    // it. attendeeCount lives on the player's own mirror doc; a missing one
    // is a solo booking = 1. Only reachable for an unpaid booking (the
    // delete rules still refuse a paid one).
    const mirrorSnap = await getDoc(doc(db, "users", uid, "bookings", eventId));
    const attendeeCount = Math.max(1, mirrorSnap.data()?.attendeeCount || 1);
    const detailsSnap = bookingHasChildren(mirrorSnap.data())
      ? await getDocs(collection(db, "events", eventId, "bookings", uid, "attendeeDetails"))
      : null;
    const batch = writeBatch(db);
    detailsSnap?.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, "events", eventId, "bookings", uid));
    batch.delete(doc(db, "users", uid, "bookings", eventId));
    batch.update(doc(db, "events", eventId), { bookedCount: increment(-attendeeCount) });
    await batch.commit();
  }

  // For a real, priced event — redirects to Stripe Checkout rather than
  // writing a booking directly. The booking itself only gets created by
  // the webhook, server-side, once payment actually succeeds — this
  // function's whole job is just getting the player to a real checkout
  // page, nothing more.
  async function createBookingCheckout(eventId, selectedChoiceId, location, selectedRentals, attendeeDependentIds, selections, guardianPlaying = true, skins = null, youth = null, tickets = null, discountCode = null) {
    const call = httpsCallable(functions, "createBookingCheckout");
    // Same best-effort { lat, lng } (or null) as bookEvent — carried
    // through Checkout Session metadata since the webhook that actually
    // creates the booking runs with no browser present at all.
    // selectedRentals is [{ id, qty }] (2026-10-24) — ids and quantities
    // only. The server looks up each item's real price, per-person cap and
    // stock itself (resolveRentalsTotal / the hold transaction in
    // functions/index.js), never trusting a price from here.
    const result = await call({
      eventId,
      selectedChoiceId: selectedChoiceId || null,
      location: location || null,
      selectedRentals: selectedRentals && selectedRentals.length > 0 ? selectedRentals : null,
      // Child profile ids only — the server re-reads each one (ownership, age at
      // event date, signature) and works out the real attendee count and total.
      attendeeDependentIds: attendeeDependentIds || [],
      // Organizer events: { groupId: choiceId } for team/role-style groups.
      selections: selections && Object.keys(selections).length > 0 ? selections : null,
      // false = child-only booking (the parent isn't playing).
      guardianPlaying: guardianPlaying !== false,
      // Skin add-on (2026-11-09): { skinIds } or { bundle: true }, ids only —
      // the server prices it from its own catalog.
      skins: skins || null,
      // Youth rules (2026-11-28): the guardian's "on site" and full-face ticks.
      guardianOnSite: youth?.guardianOnSite === true,
      fullFaceAck: youth?.fullFaceAck === true,
      // Majors (Phase B2): one entry per ticket with its own picks, add-ons
      // and answers. The server prices and checks each one itself.
      ...(tickets ? { attendees: tickets } : {}),
      // Phase B4: the discount code's key (previewDiscountCode checked it).
      ...(tickets && discountCode ? { discountCode } : {}),
    });
    return result.data.url;
  }

  return { bookEvent, cancelBooking, createBookingCheckout };
}
