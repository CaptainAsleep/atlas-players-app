// Legal review 2026-12-13: the player app shows the all-in price from
// src/lib/ticketCheckout.js (allInCents). This checks that copy against the
// server's fee math, so a fee change made in one place and not the other
// fails here instead of on a receipt.
import test from "node:test";
import assert from "node:assert/strict";
import { computeStandardFee, passedFeeCents } from "./fees.js";
import { allInCents, eventFeeModel } from "../src/lib/ticketCheckout.js";

// Same formula as computeBookingFeeCents in index.js.
function serverPlayerFee({ model, entry, rentals, count, uncapped }) {
  const chargeable = entry + rentals;
  const perTicket = entry > 0 ? computeStandardFee(entry, uncapped) : 0;
  const bookingFeeCents = (count - 1) * perTicket + computeStandardFee(chargeable, uncapped);
  return passedFeeCents({ model, entryPriceCents: entry, chargeableCents: chargeable, attendeeCount: count, uncapped, bookingFeeCents });
}

test("client all-in fee matches the server for fields and Majors", () => {
  const cases = [];
  for (const entry of [0, 500, 1500, 2000, 3500, 9999, 25000])
    for (const rentals of [0, 1000, 4500])
      for (const count of [1, 2, 4]) cases.push({ entry, rentals, count });
  const events = [
    { ev: { isMajor: false }, field: {}, model: "pass_to_player", uncapped: false },
    { ev: { isMajor: false }, field: { playerPaysFee: true }, model: "pass_to_player", uncapped: false },
    { ev: { isMajor: false }, field: { playerPaysFee: false }, model: "absorb", uncapped: false },
    { ev: { isMajor: true, feeModel: "pass_to_player" }, field: null, model: "pass_to_player", uncapped: true },
    { ev: { isMajor: true, feeModel: "split_processing" }, field: null, model: "split_processing", uncapped: true },
    { ev: { isMajor: true }, field: null, model: "absorb", uncapped: true },
  ];
  for (const { ev, field, model, uncapped } of events) {
    assert.equal(eventFeeModel(ev, field), model);
    for (const { entry, rentals, count } of cases) {
      if (entry + rentals === 0) continue; // free bookings never reach checkout
      const { totalCents, feeCents } = allInCents(ev, field, { entryCents: entry, count, extrasCents: rentals });
      const expected = serverPlayerFee({ model, entry, rentals, count, uncapped });
      assert.equal(feeCents, expected, JSON.stringify({ model, entry, rentals, count }));
      assert.equal(totalCents, entry * count + rentals + expected);
    }
  }
});
