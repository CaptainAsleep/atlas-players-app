import test from "node:test";
import assert from "node:assert/strict";
import { readGuestSignatures, guestSignatureDocs, GuestError } from "./guest.js";

const buyer = { firstName: "Mike", lastName: "Reyes" };
const waiver = { text: "x", version: "v2" };
const venueWaiver = { text: "y", version: "vv1" };
const playing = [{ id: "buyer", isBuyer: true, ownKey: "t1", childKeys: [] }, { id: "t2", isBuyer: false, ownKey: "t2", childKeys: [] }];
const notPlaying = [{ id: "buyer", isBuyer: true, ownKey: null, childKeys: ["t1"] }];
const sig = (v, name = "Mike Reyes") => ({ signedName: name, version: v });

test("old page (no waiversOnPage): nothing required", () => {
  assert.deepEqual(readGuestSignatures({}, { waiver, buyer, groups: playing }), { required: false });
});

test("both waivers signed, name match ignores case and spacing", () => {
  const r = readGuestSignatures({ waiversOnPage: true, signatures: { event: sig("v2", "  mike   REYES "), venue: sig("vv1") } }, { waiver, venueWaiver, buyer, groups: playing });
  assert.equal(r.required, true);
  assert.equal(r.event.version, "v2");
  assert.equal(r.venue.version, "vv1");
  assert.equal(r.absentAck, false);
});

test("missing venue signature refused", () => {
  assert.throws(() => readGuestSignatures({ waiversOnPage: true, signatures: { event: sig("v2") } }, { waiver, venueWaiver, buyer, groups: playing }), GuestError);
});

test("stale version refused", () => {
  assert.throws(() => readGuestSignatures({ waiversOnPage: true, signatures: { event: sig("v1") } }, { waiver, buyer, groups: playing }), /changed/);
});

test("someone else's name refused", () => {
  assert.throws(() => readGuestSignatures({ waiversOnPage: true, signatures: { event: sig("v2", "Sam Lee") } }, { waiver, buyer, groups: playing }), /Mike Reyes/);
});

test("buyer not playing with kids needs the not-playing ack, even with no waiver", () => {
  assert.throws(() => readGuestSignatures({ waiversOnPage: true, signatures: {} }, { buyer, groups: notPlaying }), /not playing/);
  const r = readGuestSignatures({ waiversOnPage: true, signatures: { absentAck: true } }, { buyer, groups: notPlaying });
  assert.equal(r.absentAck, true);
});

test("docs: buyer playing with a child, both waivers", () => {
  const sigs = { required: true, event: sig("v2"), venue: sig("vv1"), absentAck: false };
  const docs = guestSignatureDocs({ sigs, uid: "U", eventId: "E", hostOwnerId: "H", venueName: "Camp", isBuyerGroup: true, ownName: "Mike Reyes", kids: [{ id: "k1", fullName: "Jake Reyes" }], signedAt: "T", buyerName: "Mike Reyes" });
  assert.deepEqual(docs.map((d) => d.id), ["U_E_venue", "U_E_k1_venue", "U_E", "U_E_k1"]);
  assert.equal(docs[0].data.waiverKind, "venue");
  assert.equal(docs[2].data.waiverKind, undefined);
  assert.equal(docs[3].data.guardianNoticeVersion, "2026-10-draft-1");
  assert.equal(docs[2].data.signedByBuyer, undefined);
  assert.equal(docs[2].data.signedVia, "guest_page");
});

test("docs: another adult is marked signed by the buyer", () => {
  const sigs = { required: true, event: sig("v2"), absentAck: false };
  const [d] = guestSignatureDocs({ sigs, uid: "S", eventId: "E", isBuyerGroup: false, ownName: "Sam Lee", kids: [], signedAt: "T", buyerName: "Mike Reyes" });
  assert.equal(d.id, "S_E");
  assert.equal(d.data.signedName, "Sam Lee");
  assert.equal(d.data.signedByBuyer, true);
  assert.equal(d.data.signedBy, "Mike Reyes");
});

test("docs: buyer not playing gets child waivers + not-playing acks, no adult doc", () => {
  const sigs = { required: true, event: sig("v2"), absentAck: true };
  const docs = guestSignatureDocs({ sigs, uid: "U", eventId: "E", isBuyerGroup: true, ownName: null, kids: [{ id: "k1", fullName: "Jake" }], signedAt: "T", buyerName: "Mike Reyes" });
  assert.deepEqual(docs.map((d) => d.id), ["U_E_k1", "U_E_k1_absent"]);
  assert.equal(docs[1].data.guardianAbsent, true);
});

test("docs: old page writes nothing", () => {
  assert.deepEqual(guestSignatureDocs({ sigs: { required: false }, uid: "U", eventId: "E", isBuyerGroup: true, ownName: "x", kids: [], signedAt: "T", buyerName: "x" }), []);
});
