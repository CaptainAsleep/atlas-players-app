// Waiver signed after booking (Phase C4, 2026-12-10): pure helper, no
// Firebase imports, unit-tested with `node --test functions/waiverBackfill.test.mjs`.
//
// A child's attendeeDetails doc records the waiver signature it was booked
// with (waiverSignatureId / venueWaiverSignatureId). Guest-checkout tickets
// and bookings made before a waiver existed are booked with those empty, and
// the parent signs later in the app. onChildWaiverSigned fills them in from
// the new signature so check-in, rosters and the owner apps see it.

export function attendeeWaiverPatch(sigId, sig, detail) {
  if (!sig || typeof sig.dependentId !== "string" || !sig.dependentId) return null;
  if (sig.guardianAbsent === true) return null;
  if (!detail) return null;
  if (sig.waiverKind === "venue") {
    if (detail.venueWaiverSignatureId) return null;
    return { venueWaiverSignatureId: sigId, venueWaiverVersion: sig.waiverVersion || null };
  }
  if (detail.waiverSignatureId) return null;
  return {
    waiverSignatureId: sigId,
    waiverVersion: sig.waiverVersion || null,
    guardianNoticeVersion: sig.guardianNoticeVersion || null,
  };
}
