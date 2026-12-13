import test from "node:test";
import assert from "node:assert/strict";
import { readTicketRequest, attendeeShape, roleKeysOf, isFreeAddon, resolveTicketAddons, ticketFees, ticketLineItems, TicketError } from "./tickets.js";
import { computeStandardFee, passedFeeCents } from "./fees.js";

// Today's formula (index.js computeBookingFeeCents), copied for comparison.
function todayBookingFee(entry, chargeable, n, uncapped) {
  const per = entry > 0 ? computeStandardFee(entry, uncapped) : 0;
  return (n - 1) * per + computeStandardFee(chargeable, uncapped);
}

test("equal prices match today's booking fee and split fee exactly", () => {
  for (const uncapped of [true, false]) {
    for (const entry of [0, 300, 4000, 15000, 17500]) {
      for (const rentals of [0, 1500]) {
        for (const n of [1, 2, 3, 5]) {
          if (entry + rentals <= 0) continue;
          const f = ticketFees({ entries: Array(n).fill(entry), rentalsCents: rentals, uncapped });
          assert.equal(f.bookingFeeCents, todayBookingFee(entry, entry + rentals, n, uncapped), `fee ${entry}/${rentals}/${n}/${uncapped}`);
          assert.equal(f.splitPassedCents, passedFeeCents({ model: "split_processing", entryPriceCents: entry, chargeableCents: entry + rentals, attendeeCount: n, uncapped }), `split ${entry}/${rentals}/${n}`);
        }
      }
    }
  }
});

test("mixed prices: each ticket's own fee, rentals on the last", () => {
  const f = ticketFees({ entries: [15000, 17500], rentalsCents: 0, uncapped: true });
  assert.deepEqual(f.perTicketFees, [655, 743]);
  assert.equal(f.bookingFeeCents, 1398);
  const g = ticketFees({ entries: [15000, 0, 17500], rentalsCents: 2000, uncapped: true });
  assert.deepEqual(g.perTicketFees, [655, 0, computeStandardFee(19500, true)]);
});

test("line items: pass-fee units, grouping, last ticket separate, $0 extras dropped", () => {
  const entries = [15000, 15000, 17500];
  const f = ticketFees({ entries, uncapped: true });
  const lines = ticketLineItems({ entries, labels: ["Rifleman", "Rifleman", "Sniper"], perTicketFees: f.perTicketFees, passFee: true });
  assert.deepEqual(lines, [{ unitCents: 15655, quantity: 2, label: "Rifleman" }, { unitCents: 17500 + 743, quantity: 1, label: "Sniper" }]);
  const total = lines.reduce((s, l) => s + l.unitCents * l.quantity, 0);
  assert.equal(total, 47500 + f.bookingFeeCents);
  const absorb = ticketLineItems({ entries: [0, 0, 5000], labels: ["", "", ""], perTicketFees: [0, 0, 305], passFee: false });
  assert.deepEqual(absorb, [{ unitCents: 5000, quantity: 1, label: "" }]);
});

test("readTicketRequest and attendeeShape", () => {
  assert.equal(readTicketRequest({}), null);
  assert.throws(() => readTicketRequest({ attendees: [] }), TicketError);
  assert.throws(() => readTicketRequest({ attendees: [{ key: "self" }, { key: "self" }] }), TicketError);
  assert.throws(() => readTicketRequest({ attendees: Array.from({ length: 6 }, (_, i) => ({ key: `k${i}` })) }), TicketError);
  const t = readTicketRequest({ attendees: [{ key: "self", selections: { team: "a" } }, { key: "kid1", addons: [{ id: "x", qty: 1 }] }] });
  assert.deepEqual(attendeeShape(t), { guardianPlaying: true, dependentIds: ["kid1"] });
  assert.deepEqual(attendeeShape(readTicketRequest({ attendees: [{ key: "kid1" }] })), { guardianPlaying: false, dependentIds: ["kid1"] });
});

test("roleKeysOf reads role groups only", () => {
  const groups = [{ id: "team", kind: "team", choices: [{ id: "t1" }] }, { id: "r", kind: "role", choices: [{ id: "t1__rif", roleKey: "rif" }] }];
  assert.deepEqual(roleKeysOf(groups, [{ groupId: "team", choiceId: "t1" }, { groupId: "r", choiceId: "t1__rif" }]), ["rif"]);
});

const CATALOG = [
  { id: "blank_fire", name: "Blank Fire", price: "Free", priceCents: 0, maxPerPerson: 1, allowedRoleKeys: ["rif", "rto"] },
  { id: "nods", name: "NOD rental", price: "$40", priceCents: 4000, maxPerPerson: 1 },
  { id: "old0", name: "Old zero", price: "$0", priceCents: 0 },
];

test("add-ons: free and role-limited, per ticket and combined", () => {
  assert.equal(isFreeAddon(CATALOG[0]), true);
  assert.equal(isFreeAddon(CATALOG[2]), false);
  const r = resolveTicketAddons(CATALOG, [
    { key: "self", roleKeys: ["rif"], addons: [{ id: "blank_fire", qty: 1 }, { id: "nods", qty: 1 }] },
    { key: "kid", roleKeys: ["rto"], addons: [{ id: "blank_fire" }] },
  ]);
  assert.equal(r.rentalsCents, 4000);
  assert.deepEqual(r.combined.find((c) => c.id === "blank_fire"), { id: "blank_fire", name: "Blank Fire", priceCents: 0, qty: 2 });
  assert.equal(r.perTicket.kid.length, 1);
  assert.throws(() => resolveTicketAddons(CATALOG, [{ key: "self", roleKeys: ["sniper"], addons: [{ id: "blank_fire", qty: 1 }] }]), /isn't available for that role/);
  assert.throws(() => resolveTicketAddons(CATALOG, [{ key: "self", roleKeys: [], addons: [{ id: "old0", qty: 1 }] }]), TicketError);
  assert.throws(() => resolveTicketAddons(CATALOG, [{ key: "self", roleKeys: ["rif"], addons: [{ id: "nods", qty: 2 }] }]), /at most 1/);
});

test("a $0 last ticket carries no fee and no Stripe line", () => {
  const f = ticketFees({ entries: [15000, 0], rentalsCents: 0, uncapped: true });
  assert.deepEqual(f.perTicketFees, [655, 0]);
  assert.equal(f.bookingFeeCents, 655);
  const lines = ticketLineItems({ entries: [15000, 0], labels: ["A", "B"], perTicketFees: f.perTicketFees, passFee: true });
  assert.deepEqual(lines, [{ unitCents: 15655, quantity: 1, label: "A" }]);
});
