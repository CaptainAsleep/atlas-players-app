import test from "node:test";
import assert from "node:assert/strict";
import { hasVenueWaiver, venueSigId, isVenueSig, isEventWaiverSig, fullySignedUids } from "./venueWaiver.js";

test("hasVenueWaiver: Majors with text only", () => {
  assert.equal(hasVenueWaiver({ isMajor: true, venueWaiver: { text: "Terms" } }), true);
  assert.equal(hasVenueWaiver({ isMajor: true, venueWaiver: { text: "   " } }), false);
  assert.equal(hasVenueWaiver({ isMajor: true, venueWaiver: null }), false);
  assert.equal(hasVenueWaiver({ isMajor: false, venueWaiver: { text: "Terms" } }), false);
  assert.equal(hasVenueWaiver(null), false);
});

test("venueSigId shapes", () => {
  assert.equal(venueSigId("u", "e"), "u_e_venue");
  assert.equal(venueSigId("u", "e", "d"), "u_e_d_venue");
});

test("sig kind helpers", () => {
  assert.equal(isVenueSig({ waiverKind: "venue" }), true);
  assert.equal(isVenueSig({}), false);
  assert.equal(isEventWaiverSig({ uid: "u" }), true);
  assert.equal(isEventWaiverSig({ uid: "u", waiverKind: "venue" }), false);
  assert.equal(isEventWaiverSig({ uid: "u", guardianAbsent: true }), false);
});

test("fullySignedUids needs both waivers when both exist", () => {
  const ev = { isMajor: true, waiver: { text: "x" }, venueWaiver: { text: "y" } };
  const sigs = [
    { uid: "a" }, { uid: "a", waiverKind: "venue" },
    { uid: "b" },
    { uid: "c", waiverKind: "venue" },
    { uid: "d", dependentId: "k" }, { uid: "d", dependentId: "k", waiverKind: "venue" },
  ];
  assert.deepEqual([...fullySignedUids(sigs, ev)].sort(), ["a"]);
  assert.deepEqual([...fullySignedUids(sigs, { isMajor: true, waiver: { text: "x" } })].sort(), ["a", "b"]);
  assert.deepEqual([...fullySignedUids(sigs, { isMajor: true, venueWaiver: { text: "y" } })].sort(), ["a", "c"]);
});
