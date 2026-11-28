// Venue waiver (2026-11-28, RealSim request): pure helpers, no Firebase
// imports, so they're unit-tested with `node --test functions/venueWaiver.test.mjs`.
// Scope: project doc claude/atlas-major-dual-waivers-scope.md.
//
// A Major can carry a second, optional waiver from the venue it runs at
// (event.venueWaiver = { text, version, venueName, isDemo:false }), on top
// of the organizer's own event.waiver. Players sign it as its own step
// before the event waiver. Signatures are separate immutable docs in
// waiverSignatures, marked waiverKind:"venue":
//   adult  uid_eventId_venue
//   child  uid_eventId_dependentId_venue
// Majors only — a field event's waiver already is the venue's.
//
// Keep the client copy in atlas-players-app/src/lib/venueWaiver.js identical.

export const VENUE_WAIVER_MAX_CHARS = 20000;

export function hasVenueWaiver(ev) {
  return ev?.isMajor === true
    && typeof ev?.venueWaiver?.text === "string"
    && ev.venueWaiver.text.trim().length > 0;
}

export function venueSigId(uid, eventId, dependentId = null) {
  return dependentId ? `${uid}_${eventId}_${dependentId}_venue` : `${uid}_${eventId}_venue`;
}

export function isVenueSig(sig) {
  return sig?.waiverKind === "venue";
}

// The organizer's own waiver docs (adult + per child), never the venue ones
// or the "parent not playing" acknowledgements.
export function isEventWaiverSig(sig) {
  return !!sig && !isVenueSig(sig) && sig.guardianAbsent !== true;
}

// uids whose adult signature(s) cover everything the event asks for. Used
// by the organizer screens to count "missing waivers".
export function fullySignedUids(signatures, ev) {
  const needEvent = !!ev?.waiver;
  const needVenue = hasVenueWaiver(ev);
  const eventUids = new Set();
  const venueUids = new Set();
  for (const s of signatures || []) {
    if (!s?.uid || s.dependentId) continue;
    if (isVenueSig(s)) venueUids.add(s.uid);
    else if (s.guardianAbsent !== true) eventUids.add(s.uid);
  }
  const all = new Set();
  for (const s of signatures || []) {
    if (!s?.uid) continue;
    if ((!needEvent || eventUids.has(s.uid)) && (!needVenue || venueUids.has(s.uid))) all.add(s.uid);
  }
  return all;
}
