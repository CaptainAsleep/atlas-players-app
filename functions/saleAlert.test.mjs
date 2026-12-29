import test from "node:test";
import assert from "node:assert/strict";
import { summarizeSale, renderOrganizerSaleEmail } from "./saleAlert.js";

test("nothing booked -> null", () => {
  assert.equal(summarizeSale([]), null);
  assert.equal(summarizeSale(null), null);
});

test("solo app booking", () => {
  const s = summarizeSale([{ callsign: "Ghost", amountPaidCents: 9500 }]);
  assert.deepEqual(s, { source: "app", buyer: "Ghost", tickets: 1, amountCents: 9500, people: [{ name: "Ghost", minor: false }], discountCode: null });
});

test("party booking counts every attendee", () => {
  const s = summarizeSale([{ callsign: "Dad", amountPaidCents: 20000, attendeeCount: 2, attendees: [{ kind: "adult", callsign: "Dad" }, { kind: "minor", callsign: "Jake" }] }]);
  assert.equal(s.tickets, 2);
  assert.deepEqual(s.people, [{ name: "Dad", minor: false }, { name: "Jake", minor: true }]);
});

test("child-only booking: parent not counted", () => {
  const s = summarizeSale([{ callsign: "Mom", amountPaidCents: 9000, attendeeCount: 1, attendees: [{ kind: "minor", callsign: "Jake" }] }]);
  assert.equal(s.tickets, 1);
  assert.deepEqual(s.people, [{ name: "Jake", minor: true }]);
});

test("guest purchase: several bookings summed, buyer name used", () => {
  const s = summarizeSale([
    { callsign: "Mike R.", amountPaidCents: 10500, discountCode: "OCS10" },
    { callsign: "Sam L.", amountPaidCents: 9500 },
  ], { source: "guest", buyerName: "Mike Reyes" });
  assert.equal(s.source, "guest");
  assert.equal(s.buyer, "Mike Reyes");
  assert.equal(s.tickets, 2);
  assert.equal(s.amountCents, 20000);
  assert.equal(s.discountCode, "OCS10");
});

test("email escapes names and says where it was bought", () => {
  const sale = summarizeSale([{ callsign: "<b>x</b>", amountPaidCents: 12345 }], { source: "guest", buyerName: "A & B" });
  const m = renderOrganizerSaleEmail({ sale, eventTitle: "Op Black Mire", eventDate: "Mar 5–7, 2027", organizerName: "RealSim", soldCount: 41, majorUrl: "https://majorapp.airsoftatlas.app/" });
  assert.equal(m.subject, "Ticket sold: 1 ticket for Op Black Mire");
  assert.ok(m.html.includes("A &amp; B"));
  assert.ok(m.html.includes("&lt;b&gt;x&lt;/b&gt;"));
  assert.ok(!m.html.includes("<b>x</b>"));
  assert.ok(m.html.includes("your website (guest checkout)"));
  assert.ok(m.html.includes("$123.45"));
  assert.ok(m.html.includes("Sold so far"));
});

test("plural subject", () => {
  const sale = summarizeSale([{ callsign: "Dad", amountPaidCents: 1, attendeeCount: 3, attendees: [{ kind: "adult", callsign: "Dad" }, { kind: "minor", callsign: "A" }, { kind: "minor", callsign: "B" }] }]);
  assert.equal(renderOrganizerSaleEmail({ sale, eventTitle: "E", majorUrl: "u" }).subject, "Ticket sold: 3 tickets for E");
});
