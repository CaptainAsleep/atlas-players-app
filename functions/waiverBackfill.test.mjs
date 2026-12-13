import { test } from "node:test";
import assert from "node:assert/strict";
import { attendeeWaiverPatch } from "./waiverBackfill.js";

test("event waiver fills an empty child record", () => {
  assert.deepEqual(
    attendeeWaiverPatch("u_e_k", { dependentId: "k", waiverVersion: 3, guardianNoticeVersion: 2 }, { waiverSignatureId: null }),
    { waiverSignatureId: "u_e_k", waiverVersion: 3, guardianNoticeVersion: 2 },
  );
});

test("venue waiver fills only the venue fields", () => {
  assert.deepEqual(
    attendeeWaiverPatch("u_e_k_venue", { dependentId: "k", waiverKind: "venue", waiverVersion: 1 }, { waiverSignatureId: null }),
    { venueWaiverSignatureId: "u_e_k_venue", venueWaiverVersion: 1 },
  );
});

test("nothing for adults, absent acks, missing records or already-signed records", () => {
  assert.equal(attendeeWaiverPatch("u_e", { waiverVersion: 1 }, {}), null);
  assert.equal(attendeeWaiverPatch("u_e_k_absent", { dependentId: "k", guardianAbsent: true }, {}), null);
  assert.equal(attendeeWaiverPatch("u_e_k", { dependentId: "k" }, null), null);
  assert.equal(attendeeWaiverPatch("u_e_k", { dependentId: "k" }, { waiverSignatureId: "old" }), null);
  assert.equal(attendeeWaiverPatch("u_e_k_venue", { dependentId: "k", waiverKind: "venue" }, { venueWaiverSignatureId: "old" }), null);
});
