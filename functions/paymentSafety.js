// Webhook payment safety (2026-12-05 code review, items 1 and 2).
//
// 1. Nothing is granted until Stripe says the money has actually cleared.
//    With a delayed method (ACH), checkout.session.completed fires while
//    payment_status is still "unpaid"; the real "paid" signal is
//    checkout.session.async_payment_succeeded. ACH is off today (Michael,
//    2026-12-06), so this is insurance if a delayed method is ever enabled.
// 2. A paid session that grants nothing (amount mismatch, bad metadata,
//    failed bank payment) is recorded in paymentIssues/{id} and emailed to
//    Michael, instead of only a log line nobody sees.
//
// Pure helpers only: no Firestore, no Stripe, no email. index.js does I/O.

export const PAYMENT_ISSUE_REASONS = ["amount_mismatch", "bad_metadata", "payment_pending", "async_failed", "missing_draft"];

// "paid" and "no_payment_required" both mean there is nothing left to
// collect. Only "unpaid" means money is still on its way.
export function isPaymentCleared(session) {
  return session?.payment_status !== "unpaid";
}

// Which product a checkout session paid for, from its metadata.
export function paymentKindOf(session) {
  const m = session?.metadata || {};
  if (m.kind === "skin" || m.kind === "cardPhoto" || m.kind === "teamTickets" || m.kind === "guestBooking") return m.kind;
  if (m.eventId) return "booking";
  return "unknown";
}

// What the webhook should do with a checkout event:
//   "route"         grant whatever the session paid for
//   "pending"       record that the payment hasn't cleared yet; grant nothing
//   "failed"        record that a delayed payment failed; grant nothing
//   "ignore"        not a one-time Atlas payment session
export function checkoutAction(eventType, session) {
  if (!session || session.mode !== "payment") return "ignore";
  if (eventType === "checkout.session.async_payment_failed") return "failed";
  if (eventType === "checkout.session.async_payment_succeeded") return "route";
  if (eventType === "checkout.session.completed") return isPaymentCleared(session) ? "route" : "pending";
  return "ignore";
}

// One doc per (session, reason): a pending payment that later fails gets
// two records, and a retried webhook dedupes on the same id.
export function paymentIssueId(sessionId, reason) {
  return `${String(sessionId)}_${reason}`;
}

function numOrNull(v) {
  const n = Number(v);
  return v == null || v === "" || !Number.isFinite(n) ? null : n;
}

export function paymentIssueDoc({ session, kind, reason, expectedCents = null, note = null, now = new Date() }) {
  if (!PAYMENT_ISSUE_REASONS.includes(reason)) throw new Error(`unknown payment issue reason: ${reason}`);
  const m = session?.metadata || {};
  return {
    sessionId: session?.id || null,
    kind: kind || paymentKindOf(session),
    reason,
    uid: m.firebaseUid || null,
    eventId: m.eventId || null,
    expectedCents: numOrNull(expectedCents),
    chargedCents: numOrNull(session?.amount_total),
    paymentStatus: session?.payment_status || null,
    paymentIntentId: typeof session?.payment_intent === "string" ? session.payment_intent : session?.payment_intent?.id || null,
    customerEmail: session?.customer_details?.email || session?.customer_email || null,
    note: note ? String(note).slice(0, 500) : null,
    resolved: false,
    createdAt: now,
    alertSent: false,
  };
}

const REASON_TEXT = {
  amount_mismatch: "Stripe charged a different amount than Atlas expected, so nothing was granted. The player was charged.",
  bad_metadata: "The checkout was missing the details Atlas needs, so nothing was granted. The player was charged.",
  payment_pending: "The payment hasn't cleared yet (a delayed method such as a bank debit). Nothing is granted until Stripe confirms it. If it clears, Atlas grants it automatically.",
  async_failed: "A delayed payment failed. Nothing was granted and the player was not charged.",
  missing_draft: "The booking was created, but its saved ticket details (team/role picks, add-ons, answers) were missing, so the booking has none. The player was charged. Set their picks by hand; the app will ask them for their answers.",
};

const KIND_TEXT = { booking: "Event booking", teamTickets: "Team tickets", skin: "Skin purchase", cardPhoto: "Card photo change", unknown: "Payment" };

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function usd(cents) {
  return cents == null ? "—" : `$${(cents / 100).toFixed(2)}`;
}

export function renderPaymentIssueAlert(issue) {
  const kindLabel = KIND_TEXT[issue.kind] || KIND_TEXT.unknown;
  const needsAction = issue.reason === "amount_mismatch" || issue.reason === "bad_metadata" || issue.reason === "missing_draft";
  const subject = `${needsAction ? "Action needed: " : ""}${kindLabel} payment issue (${issue.reason.replace(/_/g, " ")})`;
  const rows = [
    ["What happened", REASON_TEXT[issue.reason]],
    ["Product", kindLabel],
    ["Charged", usd(issue.chargedCents)],
    ["Expected", usd(issue.expectedCents)],
    ["Player uid", issue.uid || "—"],
    ["Player email", issue.customerEmail || "—"],
    ["Event id", issue.eventId || "—"],
    ["Checkout session", issue.sessionId || "—"],
    ["Payment intent", issue.paymentIntentId || "—"],
    ...(issue.note ? [["Note", issue.note]] : []),
  ];
  const html = `<div style="font-family:-apple-system,Segoe UI,Arial,sans-serif;font-size:14px;color:#111">
<p><strong>${esc(subject)}</strong></p>
<table cellpadding="6" style="border-collapse:collapse">${rows
    .map(([k, v]) => `<tr><td style="color:#555;vertical-align:top">${esc(k)}</td><td>${esc(v)}</td></tr>`)
    .join("")}</table>
<p style="color:#555">${needsAction ? "Check the payment in Stripe, then either book the player by hand or refund them." : "No action needed unless the player contacts you."} Recorded in Firestore at paymentIssues.</p>
</div>`;
  return { subject, html };
}
