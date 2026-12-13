import test from "node:test";
import assert from "node:assert/strict";
import { ticketKeysForBooking, ticketContext, missingForTicket, mergeAnswerEdit, answersDeleteBefore, renderMissingAnswersEmail } from "./answers.js";

const groups = [
  { id: "team", kind: "team", choices: [{ id: "skn", label: "SKN" }] },
  { id: "roles", kind: "role", showIf: { groupId: "team", choiceId: "skn" }, choices: [{ id: "rif", roleKey: "rifleman", label: "Rifleman" }, { id: "snp", roleKey: "sniper", label: "Sniper" }] },
];
const reg = {
  sections: [{ id: "s", title: "Basics", questions: [
    { id: "ack", type: "agree", label: "I understand" },
    { id: "nods", type: "dropdown", label: "NODs", required: true, options: [{ id: "y", label: "Yes" }, { id: "n", label: "No" }] },
    { id: "ghillie", type: "long", label: "Describe your ghillie", required: true, showIf: { kind: "role", roleKeys: ["sniper"] } },
  ] }],
};

test("ticket keys: per-ticket bookings, older party bookings, child-only", () => {
  assert.deepEqual(ticketKeysForBooking({ attendeePicks: [{ key: "self" }, { key: "kid1" }] }), ["self", "kid1"]);
  assert.deepEqual(ticketKeysForBooking({}, ["kid1"]), ["self", "kid1"]);
  assert.deepEqual(ticketKeysForBooking({ guardianPlaying: false }, ["kid1", "kid2"]), ["kid1", "kid2"]);
});

test("ticket context uses the ticket's own role and add-ons", () => {
  const booking = { attendeePicks: [
    { key: "self", selections: [{ groupId: "team", choiceId: "skn" }, { groupId: "roles", choiceId: "snp" }], addons: [] },
    { key: "kid", selections: [{ groupId: "team", choiceId: "skn" }, { groupId: "roles", choiceId: "rif" }], addons: [{ id: "blank_fire", qty: 1 }] },
  ] };
  assert.deepEqual(ticketContext(booking, "self", groups), { roleKeys: ["sniper"], addonIds: [] });
  assert.deepEqual(ticketContext(booking, "kid", groups), { roleKeys: ["rifleman"], addonIds: ["blank_fire"] });
  // Older booking: shared picks.
  assert.deepEqual(ticketContext({ selections: [{ groupId: "roles", choiceId: "rif" }] }, "self", groups).roleKeys, ["rifleman"]);
});

test("missing answers follow the ticket's role; bad stored values are asked again", () => {
  const sniper = { roleKeys: ["sniper"], addonIds: [] };
  assert.deepEqual(missingForTicket(reg, sniper, {}).map((m) => m.id), ["ack", "nods", "ghillie"]);
  assert.deepEqual(missingForTicket(reg, { roleKeys: ["rifleman"] }, { ack: true, nods: "y" }), []);
  assert.deepEqual(missingForTicket(reg, { roleKeys: ["rifleman"] }, { ack: true, nods: "gone" }).map((m) => m.id), ["ack", "nods"]);
});

test("edits keep must-ticks; after sales close only blanks fill in", () => {
  assert.deepEqual(mergeAnswerEdit(reg, { ack: true, nods: "y" }, { nods: "n" }, { salesClosed: false }), { nods: "n", ack: true });
  assert.deepEqual(mergeAnswerEdit(reg, { ack: true, nods: "y" }, { nods: "n", ghillie: "Burlap" }, { salesClosed: true }), { nods: "y", ghillie: "Burlap", ack: true });
});

test("answers are deleted 6 months after the event", () => {
  assert.equal(answersDeleteBefore(new Date("2027-09-07T12:00:00Z")), "2027-03-07");
});

test("missing-answers email names the organizer and has no app link", () => {
  const m = renderMissingAnswersEmail({ organizerName: "RealSim", eventTitle: "Operation Black Mire", ticketNames: ["You", "Jake"] });
  assert.equal(m.subject, "RealSim needs a few more details for Operation Black Mire");
  assert.match(m.html, /You, Jake/);
  assert.doesNotMatch(m.html, /href=/);
});
