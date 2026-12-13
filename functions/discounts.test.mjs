import test from "node:test";
import assert from "node:assert/strict";
import { applyDiscount, checkCodeUsable, discountKey, discountLabel, DISCOUNT_FLOOR_CENTS } from "./discounts.js";
import { ticketFees } from "./tickets.js";

const sum = (xs) => xs.reduce((s, x) => s + x, 0);
const total = (r) => sum(r.entries) + r.addons.reduce((s, a) => s + a.priceCents * a.qty, 0);

test("10% off two $150 tickets: $270 + $12.06 fee = $282.06 (guest scope example)", () => {
  const r = applyDiscount({ entries: [15000, 15000], code: { kind: "percent", percentOff: 10 } });
  assert.equal(r.discountCents, 3000);
  assert.deepEqual(r.entries, [13500, 13500]);
  const f = ticketFees({ entries: r.entries, rentalsCents: 0, uncapped: true });
  assert.equal(total(r) + f.bookingFeeCents, 28206);
});

test("$ off is per order and spread across tickets and add-ons", () => {
  const r = applyDiscount({ entries: [15000, 17500], addons: [{ id: "nods", name: "NODs", priceCents: 5000, qty: 2 }], code: { kind: "amount", amountOffCents: 1000 } });
  assert.equal(r.discountCents, 1000);
  assert.equal(total(r), 42500 - 1000);
  assert.equal(r.addons[0].listPriceCents, 5000);
  assert.ok(r.addons[0].priceCents < 5000);
});

test("never below $1.50, and free add-ons stay free", () => {
  const r = applyDiscount({ entries: [1000], addons: [{ id: "bf", name: "Blank Fire", priceCents: 0, qty: 1 }], code: { kind: "amount", amountOffCents: 5000 } });
  assert.equal(total(r), DISCOUNT_FLOOR_CENTS);
  assert.equal(r.clamped, true);
  assert.equal(r.addons[0].priceCents, 0);
  const tiny = applyDiscount({ entries: [150], code: { kind: "percent", percentOff: 50 } });
  assert.equal(tiny.discountCents, 0);
});

test("odd cents land on tickets, totals always match", () => {
  for (const pct of [1, 7, 13, 33, 50, 99]) {
    const entries = [15000, 17500, 14999];
    const addons = [{ id: "a", name: "A", priceCents: 1999, qty: 3 }, { id: "b", name: "B", priceCents: 0, qty: 1 }];
    const r = applyDiscount({ entries, addons, code: { kind: "percent", percentOff: pct } });
    assert.equal(total(r), sum(entries) + 1999 * 3 - r.discountCents, `pct ${pct}`);
    assert.ok(r.entries.every((e) => e >= 0));
  }
});

test("a $0 ticket with a paid add-on still gets (nearly) the whole discount", () => {
  const r = applyDiscount({ entries: [0], addons: [{ id: "r", name: "Rental", priceCents: 4000, qty: 1 }], code: { kind: "percent", percentOff: 25 } });
  assert.equal(r.discountCents, 1000);
  assert.equal(r.addons[0].priceCents, 3000);
});

test("code checks: dates, event, limits, per player", () => {
  const d = { kind: "percent", percentOff: 10, eventIds: ["e1"], startsOn: "2026-12-01", endsOn: "2027-03-01", maxUses: 5, uses: 4, maxPerPlayer: 1 };
  assert.equal(checkCodeUsable(d, { eventId: "e1", today: "2026-12-09" }).ok, true);
  assert.match(checkCodeUsable(null, { eventId: "e1", today: "2026-12-09" }).reason, /isn't recognized/);
  assert.match(checkCodeUsable(d, { eventId: "e2", today: "2026-12-09" }).reason, /isn't for this event/);
  assert.match(checkCodeUsable(d, { eventId: "e1", today: "2026-11-30" }).reason, /starts on Dec 1/);
  assert.match(checkCodeUsable(d, { eventId: "e1", today: "2027-03-02" }).reason, /expired/);
  assert.match(checkCodeUsable({ ...d, uses: 5 }, { eventId: "e1", today: "2026-12-09" }).reason, /used up/);
  assert.match(checkCodeUsable(d, { eventId: "e1", today: "2026-12-09", playerUses: 1 }).reason, /already used/);
  assert.match(checkCodeUsable({ ...d, paused: true }, { eventId: "e1", today: "2026-12-09" }).reason, /isn't active/);
  assert.equal(checkCodeUsable({ ...d, eventIds: [] }, { eventId: "e9", today: "2026-12-09" }).ok, true);
});

test("keys and labels", () => {
  assert.equal(discountKey("I did OCS"), "IDIDOCS");
  assert.equal(discountLabel({ kind: "percent", percentOff: 10 }), "10% off the whole order");
  assert.equal(discountLabel({ kind: "amount", amountOffCents: 1050 }), "$10.50 off the whole order");
});
