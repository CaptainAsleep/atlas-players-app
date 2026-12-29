import test from "node:test";
import assert from "node:assert/strict";
import { readGuestRequest, splitGuestMoney, nextRateCount, ageOn, placeholderCallsign, renderGuestConfirmationEmail, GuestError } from "./guest.js";
import { ticketFees } from "./tickets.js";

const ctx = { eventDate: "2027-03-05", youth: { minAge: 16, minAgeWithGuardian: 12, fullFaceUnderAge: 18 }, hasRules: true };
const buyer = { firstName: "Mike", lastName: "Reyes", email: "Mike@Example.com", phone: "(517) 555-0123" };
const adult = (key, extra = {}) => ({ key, kind: "adult", dob: "1990-01-01", ...extra });
const child = (key, parentKey, dob = "2012-06-01", extra = {}) => ({ key, kind: "child", firstName: "Jake", lastName: "Reyes", dob, parentKey, ...extra });

test("buyer + friend + buyer's kid: one booking per adult, kid on the buyer's", () => {
  const r = readGuestRequest({
    buyer, rulesAgreed: true, termsAgreed: true, termsVersion: "2027-01-01", fullFaceAck: true,
    tickets: [adult("t1", { isBuyer: true }), adult("t2", { firstName: "Sam", lastName: "Lee", email: "sam@x.com", phone: "5175550199" }), child("t3", "t1")],
  }, ctx);
  assert.equal(r.groups.length, 2);
  assert.deepEqual(r.groups[0], { id: "buyer", isBuyer: true, firstName: "Mike", lastName: "Reyes", email: "mike@example.com", phone: "5175550123", ownKey: "t1", childKeys: ["t3"] });
  assert.equal(r.groups[1].email, "sam@x.com");
  assert.equal(r.tickets[2].parentKey, "buyer");
});

test("parent not playing: kids only, guardian band needs the on-site tick", () => {
  const data = { buyer, rulesAgreed: true, termsAgreed: true, termsVersion: "2027-01-01", fullFaceAck: true, tickets: [child("t1", "buyer", "2013-01-01")] };
  assert.throws(() => readGuestRequest(data, ctx), /legal guardian on site/);
  const r = readGuestRequest({ ...data, guardianOnSite: true }, ctx);
  assert.equal(r.groups[0].ownKey, null);
  assert.deepEqual(r.groups[0].childKeys, ["t1"]);
});

test("refusals: shared emails, ages, missing rules, too young, bad parent", () => {
  const base = { buyer, rulesAgreed: true, termsAgreed: true, termsVersion: "2027-01-01", fullFaceAck: true };
  assert.throws(() => readGuestRequest({ ...base, tickets: [adult("t1", { firstName: "A", lastName: "B", email: "mike@example.com", phone: "5175550100" })] }, ctx), /own email/);
  assert.throws(() => readGuestRequest({ ...base, tickets: [adult("t1", { isBuyer: true, dob: "2010-01-01" })] }, ctx), /under 18/);
  assert.throws(() => readGuestRequest({ ...base, tickets: [child("t1", "buyer", "2000-01-01")] }, ctx), /18 or older/);
  assert.throws(() => readGuestRequest({ ...base, rulesAgreed: false, tickets: [adult("t1", { isBuyer: true })] }, ctx), /event rules/);
  assert.throws(() => readGuestRequest({ ...base, termsAgreed: false, tickets: [adult("t1", { isBuyer: true })] }, ctx), /Terms of Use/);
  assert.throws(() => readGuestRequest({ ...base, termsVersion: undefined, tickets: [adult("t1", { isBuyer: true })] }, ctx), /out of date/);
  assert.throws(() => readGuestRequest({ ...base, tickets: [child("t1", "buyer", "2018-01-01")] }, ctx), /minimum age/);
  assert.throws(() => readGuestRequest({ ...base, tickets: [adult("t1", { isBuyer: true }), child("t2", "t9")] }, ctx), /which adult/);
  assert.throws(() => readGuestRequest({ ...base, tickets: [] }, ctx), GuestError);
  assert.throws(() => readGuestRequest({ ...base, tickets: [1, 2, 3, 4, 5, 6].map((i) => adult(`t${i}`)) }, ctx), /up to 5/);
});

test("money split adds up to the session total and matches ticketFees", () => {
  const tickets = [{ key: "t1", entryPriceCents: 15000, addonsCents: 0 }, { key: "t2", entryPriceCents: 17500, addonsCents: 0 }, { key: "t3", entryPriceCents: 15000, addonsCents: 2500 }];
  const groups = [{ id: "buyer", ownKey: "t1", childKeys: ["t3"] }, { id: "t2", ownKey: "t2", childKeys: [] }];
  for (const feeModel of ["pass_to_player", "split_processing", "absorb"]) {
    const s = splitGuestMoney({ tickets, groups, feeModel });
    const f = ticketFees({ entries: tickets.map((t) => t.entryPriceCents), rentalsCents: 2500, uncapped: true });
    assert.equal(s.totals.bookingFeeCents, f.bookingFeeCents);
    const passed = feeModel === "pass_to_player" ? f.bookingFeeCents : feeModel === "split_processing" ? f.splitPassedCents : 0;
    assert.equal(s.totals.amountTotalCents, 47500 + 2500 + passed);
    assert.equal(Object.values(s.groups).reduce((a, g) => a + g.amountPaidCents, 0), s.totals.amountTotalCents);
  }
});

test("helpers", () => {
  assert.equal(ageOn("2009-03-06", "2027-03-05"), 17);
  assert.equal(ageOn("2009-03-05", "2027-03-05"), 18);
  assert.equal(placeholderCallsign("Mike", "Reyes"), "Mike R.");
  const a = nextRateCount(null, 1000, 3600000, 2);
  const b = nextRateCount(a.next, 2000, 3600000, 2);
  const c = nextRateCount(b.next, 3000, 3600000, 2);
  assert.deepEqual([a.ok, b.ok, c.ok], [true, true, false]);
  assert.equal(nextRateCount(c.next, 3601001, 3600000, 2).ok, true);
});

test("confirmation email: new account gets the steps, no app links", () => {
  const m = renderGuestConfirmationEmail({ organizerName: "RealSim LLC", logoUrl: "https://x/logo.png", eventTitle: "Operation Black Mire", recipientFirstName: "Sam", buyerName: "Mike Reyes", people: [{ name: "Sam Lee", picks: "SKN · Rifleman" }], code: "ABCD2345", passwordLink: "https://airsoftatlas.app/reset-password.html?x=1" });
  assert.equal(m.subject, "You're in: Operation Black Mire");
  assert.match(m.html, /Mike Reyes got you a ticket/);
  assert.match(m.html, /Set your password/);
  assert.match(m.html, /ABCD-2345/);
  assert.doesNotMatch(m.html, /href="https:\/\/playerapp/);
  const existing = renderGuestConfirmationEmail({ organizerName: "RealSim LLC", eventTitle: "Operation Black Mire", recipientFirstName: "Mike", amountPaidCents: 31310 });
  assert.match(existing.html, /in your Atlas account/);
  assert.match(existing.html, /\$313\.10/);
});

import { dayNumber, guestReminderDue, renderGuestReminderEmail } from "./guest.js";

test("guest reminders follow the scope's shifting rules", () => {
  const ev = dayNumber("2027-03-05");
  const due = (bought, today, sent) => guestReminderDue({ purchaseDay: dayNumber(bought), eventDay: ev, today: dayNumber(today), sent });
  // Bought months out: +1 week, then 1 week before.
  assert.equal(due("2026-12-14", "2026-12-20"), null);
  assert.equal(due("2026-12-14", "2026-12-21"), "after1w");
  assert.equal(due("2026-12-14", "2026-12-22", { after1w: true }), null);
  assert.equal(due("2026-12-14", "2027-02-26", { after1w: true }), "before1w");
  assert.equal(due("2026-12-14", "2027-02-27", { after1w: true, before1w: true }), null);
  // +1 week within 3 days of 1-week-before: skipped.
  assert.equal(due("2027-02-16", "2027-02-23"), null);
  assert.equal(due("2027-02-16", "2027-02-26"), "before1w");
  // Bought 5 days out: one reminder 2 days before.
  assert.equal(due("2027-02-28", "2027-03-02"), null);
  assert.equal(due("2027-02-28", "2027-03-03"), "final2d");
  // Bought 3 days out: none. Event day or later: none.
  assert.equal(due("2027-03-02", "2027-03-03"), null);
  assert.equal(due("2026-12-14", "2027-03-05"), null);
  // Missed run catches up; a later reminder replaces an unsent earlier one.
  assert.equal(due("2026-12-14", "2027-01-10"), "after1w");
  assert.equal(due("2026-12-14", "2027-03-01"), "before1w");
});

test("reminder email lists only what's left", () => {
  const m = renderGuestReminderEmail({ organizerName: "RealSim", eventTitle: "Operation Black Mire", recipientFirstName: "Sam", todo: { waiver: true }, kind: "before1w" });
  assert.match(m.subject, /Finish setting up for Operation Black Mire/);
  assert.match(m.html, /is next week/);
  assert.match(m.html, /Sign the event waiver/);
  assert.doesNotMatch(m.html, /home screen\.<\/strong> iPhone/);
  const n = renderGuestReminderEmail({ eventTitle: "X", todo: { setUp: true }, passwordLink: "https://x.test/a?b=1&c=2" });
  assert.match(n.html, /Set your password/);
  assert.match(n.html, /&amp;c=2/);
});

test("imported ticket email: moved wording, shared-email question, no amount", () => {
  const m = renderGuestConfirmationEmail({ organizerName: "RealSim", eventTitle: "Operation Black Mire", recipientFirstName: "Terry", imported: true, sharedEmailName: "TJ Timmons", people: [{ name: "TJ Timmons", kind: "adult" }], code: "ABCD2345" });
  assert.equal(m.subject, "Your Operation Black Mire ticket is now on Atlas");
  assert.match(m.html, /nothing to pay/);
  assert.match(m.html, /Is this TJ Timmons's own email/);
  assert.match(m.html, /under 18/);
  assert.doesNotMatch(m.html, /Paid:/);
});

import { accountProfileWrites } from "./guest.js";

test("guest form details carry into the Atlas account", () => {
  const now = new Date(0);
  const a = accountProfileWrites(null, false, { email: "t@x.com", firstName: " Terry ", lastName: "Timmons", phone: "(555) 123-4567", callsign: "Terry T.", now });
  assert.equal(a.user.firstName, "Terry");
  assert.equal(a.user.lastName, "Timmons");
  assert.equal(a.user.phone, "(555) 123-4567");
  assert.equal(a.user.completedOnboarding, false);
  assert.equal(a.pub.callsign, "Terry T.");
  assert.equal("firstName" in a.pub, false); // public profile never carries a real name
  const b = accountProfileWrites({ firstName: "T", callsign: "Ghost" }, true, { email: "t@x.com", firstName: "Terry", lastName: "Timmons", phone: "", callsign: "Ghost", now });
  assert.deepEqual(b, { user: { lastName: "Timmons" }, pub: null });
  assert.deepEqual(accountProfileWrites({ firstName: "A", lastName: "B", phone: "1" }, true, { firstName: "X", lastName: "Y", phone: "2", now }), { user: null, pub: null });
});

test("terms: the version the buyer agreed to is kept with the acks", () => {
  const r = readGuestRequest({ buyer, rulesAgreed: true, fullFaceAck: true, termsAgreed: true, termsVersion: "2027-01-01", tickets: [adult("t1", { isBuyer: true })] }, ctx);
  assert.equal(r.acks.termsAgreed, true);
  assert.equal(r.acks.termsVersion, "2027-01-01");
});
