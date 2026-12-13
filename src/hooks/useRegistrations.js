// Registration answers after booking (Phase B3, 2026-12-09). The player's
// own answer docs (events/{id}/registrations/{uid}_{key}, readable by them
// per firestore.rules) plus the event booking doc they belong to. Saving
// goes through the saveRegistrationAnswers callable (clients can't write).
import { useEffect, useState } from "react";
import { collection, doc, getDoc, getDocs, onSnapshot, query, where } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "../lib/firebase";

export function useMyAnswers(eventId, uid, enabled) {
  const [booking, setBooking] = useState(null);
  const [regs, setRegs] = useState({}); // key -> doc data
  const [detailIds, setDetailIds] = useState([]);
  const [loading, setLoading] = useState(!!enabled);

  useEffect(() => {
    if (!enabled || !eventId || !uid) { setBooking(null); setRegs({}); setLoading(false); return undefined; }
    setLoading(true);
    let gotBooking = false;
    let gotRegs = false;
    const done = () => { if (gotBooking && gotRegs) setLoading(false); };
    const unsubB = onSnapshot(doc(db, "events", eventId, "bookings", uid), (snap) => {
      setBooking(snap.exists() ? snap.data() : null);
      gotBooking = true; done();
    }, (err) => { console.error("useMyAnswers booking:", err.code || err.message); gotBooking = true; done(); });
    const unsubR = onSnapshot(query(collection(db, "events", eventId, "registrations"), where("uid", "==", uid)), (snap) => {
      const out = {};
      snap.docs.forEach((d) => { const r = d.data(); if (r?.key) out[r.key] = r; });
      setRegs(out);
      gotRegs = true; done();
    }, (err) => { console.error("useMyAnswers registrations:", err.code || err.message); gotRegs = true; done(); });
    return () => { unsubB(); unsubR(); };
  }, [eventId, uid, enabled]);

  // Older party bookings (before per-ticket picks): the child ids live in
  // the private attendeeDetails, which the booker can read.
  const needsDetails = !!booking && !(Array.isArray(booking.attendeePicks) && booking.attendeePicks.length > 0)
    && (booking.attendees || []).some((a) => a?.kind === "minor");
  useEffect(() => {
    if (!needsDetails) { setDetailIds([]); return; }
    getDocs(collection(db, "events", eventId, "bookings", uid, "attendeeDetails"))
      .then((s) => setDetailIds(s.docs.map((d) => d.id)))
      .catch((err) => console.error("useMyAnswers details:", err.code || err.message));
  }, [needsDetails, eventId, uid]);

  return { booking, regs, detailIds, loading };
}

// One-shot read for the "new questions" pop-up.
export async function fetchMyAnswers(eventId, uid) {
  const [b, r] = await Promise.all([
    getDoc(doc(db, "events", eventId, "bookings", uid)),
    getDocs(query(collection(db, "events", eventId, "registrations"), where("uid", "==", uid))),
  ]);
  const booking = b.exists() ? b.data() : null;
  const regs = {};
  r.docs.forEach((d) => { const x = d.data(); if (x?.key) regs[x.key] = x; });
  let detailIds = [];
  if (booking && !(Array.isArray(booking.attendeePicks) && booking.attendeePicks.length > 0) && (booking.attendees || []).some((a) => a?.kind === "minor")) {
    const s = await getDocs(collection(db, "events", eventId, "bookings", uid, "attendeeDetails"));
    detailIds = s.docs.map((d) => d.id);
  }
  return { booking, regs, detailIds };
}

export async function saveRegistrationAnswers(eventId, key, answers) {
  const res = await httpsCallable(functions, "saveRegistrationAnswers")({ eventId, key, answers });
  return res.data; // { saved, missing, salesClosed }
}

// Guest tickets bought by someone else (Phase C4): the adult confirms the
// agreements the buyer ticked for them, when they sign the waiver.
export async function confirmMyAgreements(eventId) {
  await httpsCallable(functions, "confirmMyAgreements")({ eventId });
}
