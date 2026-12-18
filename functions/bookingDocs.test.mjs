import test from "node:test";
import assert from "node:assert/strict";
import { bookingEmailOf, docsForBooking, peoplePicks, fitAttachments, safeFilename, docIdKey, renderOrganizerBlock, BOOKING_DOC_MAX_BYTES } from "./bookingDocs.js";

const ev = (bookingEmail, extra = {}) => ({ isMajor: true, hostOwnerId: "H", bookingEmail, ...extra });
const doc = (id, scope, size = 1000) => ({ id, scope, path: `hostEventDocs/H/E/${id}.pdf`, filename: `${id}.pdf`, size });
const be = bookingEmailOf(ev({ message: " Report at 0800 ", docs: [
  doc("all", "all"), doc("north", { groupId: "team", choiceId: "n" }), doc("south", { groupId: "team", choiceId: "s" }), doc("sl", { groupId: "role-n", choiceId: "sl" }),
  { id: "evil", scope: "all", path: "hostEventDocs/OTHER/E/x.pdf" }, { id: "dots", scope: "all", path: "hostEventDocs/H/../x.pdf" },
] }));

test("cleaned: message trimmed, foreign or odd paths dropped, Majors only", () => {
  assert.equal(be.message, "Report at 0800");
  assert.deepEqual(be.docs.map((d) => d.id), ["all", "north", "south", "sl"]);
  assert.equal(bookingEmailOf({ isMajor: false, hostOwnerId: "H", bookingEmail: { message: "x" } }), null);
  assert.equal(bookingEmailOf(ev({ message: "  ", docs: [] })), null);
});

test("solo booking on North, squad leader", () => {
  const b = { selections: [{ groupId: "team", choiceId: "n" }, { groupId: "role-n", choiceId: "sl" }] };
  assert.deepEqual(docsForBooking(be, b).map((d) => d.id), ["all", "north", "sl"]);
});

test("party on two teams gets both, each once", () => {
  const b = { attendeePicks: [
    { selections: [{ groupId: "team", choiceId: "n" }] },
    { selections: [{ groupId: "team", choiceId: "s" }] },
    { selections: [{ groupId: "team", choiceId: "n" }] },
  ] };
  assert.deepEqual(docsForBooking(be, b).map((d) => d.id), ["all", "north", "south"]);
  assert.equal(peoplePicks(b).length, 3);
});

test("no picks gets the everyone docs only", () => {
  assert.deepEqual(docsForBooking(be, {}).map((d) => d.id), ["all"]);
});

test("attachment cap and per-file cap", () => {
  const big = fitAttachments([doc("a", "all", 9 * 1024 * 1024), doc("b", "all", 9 * 1024 * 1024), doc("c", "all", 9 * 1024 * 1024), doc("d", "all", 9 * 1024 * 1024), doc("e", "all", BOOKING_DOC_MAX_BYTES + 1)]);
  assert.deepEqual(big.fit.map((d) => d.id), ["a", "b", "c"]);
  assert.deepEqual(big.over.map((d) => d.id), ["d", "e"]);
});

test("filenames are safe and end in .pdf", () => {
  assert.equal(safeFilename("Orders: North/Team?"), "Orders NorthTeam.pdf");
  assert.equal(safeFilename(""), "Orders.pdf");
  assert.equal(safeFilename("CONOP.PDF"), "CONOP.PDF");
});

test("doc id key ignores order", () => {
  assert.equal(docIdKey([{ id: "b" }, { id: "a" }]), docIdKey([{ id: "a" }, { id: "b" }]));
});

test("organizer block escapes and lists files", () => {
  const h = renderOrganizerBlock({ organizerName: "RealSim <LLC>", message: "Bring <water>", attachedNames: ["North.pdf"], failedNames: ["Map.pdf"] });
  assert.ok(h.includes("RealSim &lt;LLC&gt;"));
  assert.ok(h.includes("Bring &lt;water&gt;"));
  assert.ok(h.includes("North.pdf"));
  assert.ok(h.includes("couldn't be attached"));
  assert.equal(renderOrganizerBlock({}), "");
});
