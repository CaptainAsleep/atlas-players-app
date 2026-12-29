import test from "node:test";
import assert from "node:assert/strict";
import { isBlankPriceText, noPayoutsPriceTBA } from "./priceTba.js";

const claimedNoPayouts = { ownerId: "o1", bookingsLive: false };
const claimedLive = { ownerId: "o1", bookingsLive: true };

test("blank price text", () => {
  assert.equal(isBlankPriceText(null), true);
  assert.equal(isBlankPriceText(""), true);
  assert.equal(isBlankPriceText(" $ "), true);
  assert.equal(isBlankPriceText("$25"), false);
  assert.equal(isBlankPriceText("Price varies"), false);
});

test("no price at a claimed field without payouts is TBA", () => {
  assert.equal(noPayoutsPriceTBA({ price: null }, claimedNoPayouts, false), true);
  assert.equal(noPayoutsPriceTBA({ price: "$" }, { ownerId: "o1" }, false), true);
});

test("free stays free once payouts are live", () => {
  assert.equal(noPayoutsPriceTBA({ price: null }, claimedLive, false), false);
});

test("unclaimed fields, priced events, Majors and stored priceTBD aren't caught", () => {
  assert.equal(noPayoutsPriceTBA({ price: null }, {}, false), false);
  assert.equal(noPayoutsPriceTBA({ price: "$20" }, claimedNoPayouts, false), false);
  assert.equal(noPayoutsPriceTBA({ price: "Price varies" }, claimedNoPayouts, false), false);
  assert.equal(noPayoutsPriceTBA({ price: null }, claimedNoPayouts, true), false);
  assert.equal(noPayoutsPriceTBA({ price: null, priceTBD: true }, claimedNoPayouts, false), false);
});
