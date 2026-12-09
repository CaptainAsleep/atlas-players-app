import test from "node:test";
import assert from "node:assert/strict";
import { takenSeats, assertCapacityForTickets, resolveSelections, SelectionError } from "./selections.js";

const EVENT = {
  price: "150",
  selectionGroups: [
    { id: "team", kind: "team", label: "Team", required: true, choices: [{ id: "skn", label: "SKN", capacity: 52 }, { id: "rosa", label: "ROSA", capacity: 57 }] },
    { id: "r_skn", kind: "role", label: "Role", required: true, showIf: { groupId: "team", choiceId: "skn" }, choices: [
      { id: "skn__rif", roleKey: "rif", label: "Rifleman", capacity: null },
      { id: "skn__med", roleKey: "med", label: "Medic", capacity: 3 },
      { id: "skn__snp", roleKey: "snp", label: "SNOT Sniper", capacity: 1, priceCents: 2500 },
    ] },
  ],
};
const pick = (role) => resolveSelections(EVENT, { selections: { team: "skn", r_skn: role } });

test("takenSeats: per-ticket bookings count each ticket; old bookings count every head", () => {
  const bookings = [
    { attendeeCount: 3, selections: [{ groupId: "r_skn", choiceId: "skn__med" }] }, // old: 3 heads
    { attendeeCount: 2, selections: [{ groupId: "r_skn", choiceId: "skn__med" }], attendeePicks: [
      { key: "self", selections: [{ groupId: "r_skn", choiceId: "skn__rif" }] },
      { key: "k1", selections: [{ groupId: "r_skn", choiceId: "skn__med" }] },
    ] },
  ];
  assert.equal(takenSeats(bookings, "r_skn", "skn__med"), 4);
  assert.equal(takenSeats(bookings, "r_skn", "skn__rif"), 1);
});

test("assertCapacityForTickets: the whole purchase counts together", () => {
  assert.doesNotThrow(() => assertCapacityForTickets(EVENT, [pick("skn__med"), pick("skn__med")], [{ attendeeCount: 1, selections: [{ groupId: "r_skn", choiceId: "skn__med" }] }]));
  assert.throws(() => assertCapacityForTickets(EVENT, [pick("skn__med"), pick("skn__med")], [
    { attendeeCount: 2, selections: [{ groupId: "r_skn", choiceId: "skn__med" }] },
  ]), (e) => e instanceof SelectionError && /Only 1 spot left on Medic/.test(e.message));
  assert.throws(() => assertCapacityForTickets(EVENT, [pick("skn__snp")], [{ attendeePicks: [{ key: "self", selections: [{ groupId: "r_skn", choiceId: "skn__snp" }] }] }]), /SNOT Sniper is full/);
  // Team cap counts every ticket.
  const full = Array.from({ length: 51 }, () => ({ attendeeCount: 1, selections: [{ groupId: "team", choiceId: "skn" }] }));
  assert.throws(() => assertCapacityForTickets(EVENT, [pick("skn__rif"), pick("skn__rif")], full), /Only 1 spot left on SKN/);
});

test("each ticket gets its own price", () => {
  assert.equal(pick("skn__rif").entryPriceCents, 15000);
  assert.equal(pick("skn__snp").entryPriceCents, 17500);
});
