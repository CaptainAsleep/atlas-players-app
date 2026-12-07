import test from "node:test";
import assert from "node:assert/strict";
import { movedBookingId, normalizeMoveEmail, bookingHasChildren, planBookingMove, buildMovedBooking, buildMovedMirror, renderMovedToEmail, renderMovedFromEmail, maskMoveEmail } from "./moveBooking.js";

test("movedBookingId", () => assert.equal(movedBookingId("E", "U"), "E_U"));

test("normalizeMoveEmail", () => {
  assert.equal(normalizeMoveEmail("  TJ@Gmail.com "), "tj@gmail.com");
  assert.equal(normalizeMoveEmail("nope"), null);
  assert.equal(normalizeMoveEmail(""), null);
});

test("bookingHasChildren", () => {
  assert.equal(bookingHasChildren({}), false);
  assert.equal(bookingHasChildren({ attendeeCount: 2 }), true);
  assert.equal(bookingHasChildren({ guardianPlaying: false, attendeeCount: 1 }), true);
  assert.equal(bookingHasChildren({ attendees: [{ kind: "minor" }] }), true);
});

test("planBookingMove: clean move to an existing account", () => {
  const r = planBookingMove({ booking: { uid: "A" }, fromUid: "A", toUid: "B" });
  assert.deepEqual(r.blockers, []);
  assert.ok(r.warnings.some((w) => /Waivers/.test(w)));
});

test("planBookingMove: new account is a warning, not a blocker", () => {
  const r = planBookingMove({ booking: { uid: "A" }, fromUid: "A", toUid: null });
  assert.deepEqual(r.blockers, []);
  assert.ok(r.warnings.some((w) => /will be created/.test(w)));
});

test("planBookingMove: blockers", () => {
  assert.equal(planBookingMove({ booking: null, fromUid: "A", toUid: "B" }).blockers.length, 1);
  assert.ok(planBookingMove({ booking: { checkedIn: true }, fromUid: "A", toUid: "B" }).blockers.some((b) => /checked in/.test(b)));
  assert.ok(planBookingMove({ booking: { attendeeCount: 3 }, fromUid: "A", toUid: "B" }).blockers.some((b) => /children/.test(b)));
  assert.ok(planBookingMove({ booking: {}, fromUid: "A", toUid: "A" }).blockers.some((b) => /already has this booking/.test(b)));
  assert.ok(planBookingMove({ booking: {}, fromUid: "A", toUid: "B", toAlreadyBooked: true }).blockers.some((b) => /own booking/.test(b)));
  assert.ok(planBookingMove({ booking: {}, fromUid: "A", toUid: null, fromEmail: "x@y.com", toEmail: "X@y.com" }).blockers.some((b) => /same email/.test(b)));
});

test("buildMovedBooking keeps payment and picks, swaps identity", () => {
  const at = new Date(0);
  const b = buildMovedBooking(
    { uid: "A", callsign: "Old", avatarUrl: "x", teamId: "t1", paid: true, amountPaidCents: 15500, selections: [{ groupId: "team", choiceId: "c" }], stripeCheckoutSessionId: "cs_1" },
    { toUid: "B", callsign: "New", fromUid: "A", movedAt: at }
  );
  assert.equal(b.uid, "B");
  assert.equal(b.callsign, "New");
  assert.equal(b.avatarUrl, null);
  assert.equal(b.teamId, null);
  assert.equal(b.paid, true);
  assert.equal(b.amountPaidCents, 15500);
  assert.equal(b.stripeCheckoutSessionId, "cs_1");
  assert.deepEqual(b.selections, [{ groupId: "team", choiceId: "c" }]);
  assert.deepEqual(b.movedFrom, { uid: "A", at });
});

test("buildMovedBooking defaults callsign and never carries a check-in", () => {
  const b = buildMovedBooking({ checkedIn: true, checkedInAt: 1 }, { toUid: "B", fromUid: "A", movedAt: 0 });
  assert.equal(b.callsign, "Player");
  assert.equal("checkedIn" in b, false);
  assert.equal("checkedInAt" in b, false);
});

test("buildMovedMirror marks movedFrom", () => {
  const m = buildMovedMirror({ eventId: "E", paid: true }, { fromUid: "A", movedAt: 5 });
  assert.equal(m.paid, true);
  assert.deepEqual(m.movedFrom, { uid: "A", at: 5 });
});

test("emails escape input and include the right parts", () => {
  const a = renderMovedToEmail({ eventTitle: "Op <Black> Mire", eventDate: "Mar 5", teamRole: "ROSA / Rifleman", code: "K7MPQ3XR", passwordLink: "https://x/?a=1&b=2" });
  assert.match(a.subject, /Op <Black> Mire/);
  assert.match(a.html, /Op &lt;Black&gt; Mire/);
  assert.match(a.html, /K7MP-Q3XR/);
  assert.match(a.html, /Set your password/);
  assert.match(a.html, /a=1&amp;b=2/);
  const b = renderMovedToEmail({ eventTitle: "X" });
  assert.doesNotMatch(b.html, /Set your password/);
  assert.match(b.html, /Open Atlas/);
  const c = renderMovedFromEmail({ eventTitle: "X", toEmailMasked: "t***j@gmail.com" });
  assert.match(c.html, /t\*\*\*j@gmail\.com/);
});

test("maskMoveEmail", () => {
  assert.equal(maskMoveEmail("terry@gmail.com"), "t***y@gmail.com");
  assert.equal(maskMoveEmail("tj@gmail.com"), "t*@gmail.com");
  assert.equal(maskMoveEmail("bad"), "");
});
