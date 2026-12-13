import test from "node:test";
import assert from "node:assert/strict";
import { isPaymentCleared, paymentKindOf, checkoutAction, paymentIssueId, paymentIssueDoc, renderPaymentIssueAlert } from "./paymentSafety.js";

const s = (over = {}) => ({ id: "cs_1", mode: "payment", payment_status: "paid", amount_total: 2000, metadata: { firebaseUid: "U", eventId: "E" }, ...over });

test("isPaymentCleared: only unpaid holds things back", () => {
  assert.equal(isPaymentCleared(s()), true);
  assert.equal(isPaymentCleared(s({ payment_status: "no_payment_required" })), true);
  assert.equal(isPaymentCleared(s({ payment_status: "unpaid" })), false);
});

test("paymentKindOf", () => {
  assert.equal(paymentKindOf({ metadata: { kind: "guestBooking", eventId: "e1" } }), "guestBooking");
  assert.equal(paymentKindOf(s()), "booking");
  assert.equal(paymentKindOf(s({ metadata: { kind: "teamTickets", eventId: "E" } })), "teamTickets");
  assert.equal(paymentKindOf(s({ metadata: { kind: "skin" } })), "skin");
  assert.equal(paymentKindOf(s({ metadata: { kind: "cardPhoto" } })), "cardPhoto");
  assert.equal(paymentKindOf(s({ metadata: {} })), "unknown");
  assert.equal(paymentKindOf({}), "unknown");
});

test("checkoutAction: completed + paid routes, completed + unpaid waits", () => {
  assert.equal(checkoutAction("checkout.session.completed", s()), "route");
  assert.equal(checkoutAction("checkout.session.completed", s({ payment_status: "unpaid" })), "pending");
});

test("checkoutAction: async events", () => {
  assert.equal(checkoutAction("checkout.session.async_payment_succeeded", s()), "route");
  assert.equal(checkoutAction("checkout.session.async_payment_failed", s({ payment_status: "unpaid" })), "failed");
});

test("checkoutAction: ignores non-payment sessions and other events", () => {
  assert.equal(checkoutAction("checkout.session.completed", s({ mode: "subscription" })), "ignore");
  assert.equal(checkoutAction("checkout.session.completed", null), "ignore");
  assert.equal(checkoutAction("checkout.session.expired", s()), "ignore");
});

test("paymentIssueId is per session and reason", () => {
  assert.equal(paymentIssueId("cs_1", "payment_pending"), "cs_1_payment_pending");
  assert.notEqual(paymentIssueId("cs_1", "payment_pending"), paymentIssueId("cs_1", "async_failed"));
});

test("paymentIssueDoc shape", () => {
  const now = new Date("2026-12-06T00:00:00Z");
  const d = paymentIssueDoc({
    session: s({ payment_intent: "pi_1", customer_details: { email: "p@x.com" } }),
    kind: "booking", reason: "amount_mismatch", expectedCents: 1800, now,
  });
  assert.deepEqual(d, {
    sessionId: "cs_1", kind: "booking", reason: "amount_mismatch", uid: "U", eventId: "E",
    expectedCents: 1800, chargedCents: 2000, paymentStatus: "paid", paymentIntentId: "pi_1",
    customerEmail: "p@x.com", note: null, resolved: false, createdAt: now, alertSent: false,
  });
  assert.equal(paymentIssueDoc({ session: s({ payment_intent: { id: "pi_2" } }), reason: "bad_metadata" }).paymentIntentId, "pi_2");
  assert.equal(paymentIssueDoc({ session: s(), reason: "bad_metadata" }).kind, "booking");
  assert.equal(paymentIssueDoc({ session: s(), reason: "bad_metadata", expectedCents: "x" }).expectedCents, null);
  assert.throws(() => paymentIssueDoc({ session: s(), reason: "nope" }), /unknown payment issue reason/);
});

test("renderPaymentIssueAlert escapes and flags action", () => {
  const issue = paymentIssueDoc({ session: s({ metadata: { firebaseUid: "<b>U</b>", eventId: "E" } }), reason: "amount_mismatch", expectedCents: 1800 });
  const { subject, html } = renderPaymentIssueAlert(issue);
  assert.match(subject, /^Action needed: Event booking payment issue \(amount mismatch\)$/);
  assert.match(html, /\$20\.00/);
  assert.match(html, /\$18\.00/);
  assert.ok(!html.includes("<b>U</b>"));
  assert.ok(html.includes("&lt;b&gt;U&lt;/b&gt;"));
  const pending = renderPaymentIssueAlert(paymentIssueDoc({ session: s({ payment_status: "unpaid" }), reason: "payment_pending" }));
  assert.ok(!pending.subject.startsWith("Action needed"));
});
