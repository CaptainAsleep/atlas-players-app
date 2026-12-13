// Registration answers after booking (Phase B3, 2026-12-09). Pure logic, no
// Firebase imports: `node --test functions/answers.test.mjs`.
//   - which tickets a booking has (keys) and each ticket's role/add-ons
//   - what's still missing per ticket (for the email, pop-up and roster)
//   - merging an edit (must-ticks stay ticked; after sales close, only
//     blanks can be filled)
//   - the "new questions" email and the 6-month deletion cutoff
// Plan: claude/atlas-phase-b-app-checkout-plan.md (B3).

import { checkTicketAnswers, keepAgreements } from "./registration.js";

export const SELF_KEY = "self";
export const KEEP_ANSWERS_MONTHS = 6;

// Ticket keys on a booking. Per-ticket bookings (Phase B) list them in
// attendeePicks; older bookings are the booker (unless child-only) plus the
// child profile ids from its private attendeeDetails.
export function ticketKeysForBooking(booking, dependentIds = []) {
  if (Array.isArray(booking?.attendeePicks) && booking.attendeePicks.length > 0) {
    return booking.attendeePicks.map((p) => p?.key).filter((k) => typeof k === "string" && k);
  }
  const keys = booking?.guardianPlaying === false ? [] : [SELF_KEY];
  for (const id of dependentIds || []) if (typeof id === "string" && id && !keys.includes(id)) keys.push(id);
  return keys;
}

// Role keys and add-on ids for one ticket. Per-ticket bookings have their
// own picks; older bookings share the booking's one set of picks.
export function ticketContext(booking, key, groups) {
  const pick = Array.isArray(booking?.attendeePicks) ? booking.attendeePicks.find((p) => p?.key === key) : null;
  const selections = pick ? pick.selections : booking?.selections;
  const roleKeys = [];
  for (const s of Array.isArray(selections) ? selections : []) {
    const g = (groups || []).find((x) => x.id === s?.groupId);
    const c = g?.choices?.find((x) => x.id === s?.choiceId);
    if (g?.kind === "role" && c) roleKeys.push(c.roleKey || c.id);
  }
  const addons = pick ? pick.addons : booking?.selectedRentals;
  const addonIds = (Array.isArray(addons) ? addons : []).map((a) => a?.id).filter(Boolean);
  return { roleKeys, addonIds };
}

// Required questions still unanswered on one ticket (answers already saved).
export function missingForTicket(reg, ctx, answers) {
  try {
    return checkTicketAnswers(reg, { ...ctx, answers: answers || {}, app: true }).missing;
  } catch {
    // A stored value that no longer fits (organizer changed the options) —
    // recheck as if blank so it's asked again.
    return checkTicketAnswers(reg, { ...ctx, answers: {}, app: true }).missing;
  }
}

// Merges an edit. Must-ticks that were ticked stay ticked. Once ticket sales
// close, saved answers can't change; only blank questions can be filled
// (questions added late still get answered).
export function mergeAnswerEdit(reg, previous, next, { salesClosed }) {
  const prev = previous && typeof previous === "object" ? previous : {};
  let out = keepAgreements(reg, prev, next && typeof next === "object" ? next : {});
  if (salesClosed) out = { ...out, ...prev };
  return out;
}

// "YYYY-MM-DD" before which an event's answers are deleted.
export function answersDeleteBefore(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - KEEP_ANSWERS_MONTHS, now.getUTCDate()));
  return d.toISOString().slice(0, 10);
}

// --- Email: "<organizer> has new questions for <event>" -----------------------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const p = (html) => `<p style="margin:0 0 14px;">${html}</p>`;

function shell(inner) {
  return `<!DOCTYPE html><html><body style="margin:0; padding:0; background:#F2F2ED;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F2F2ED;"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px; background:#FFFFFF; border-radius:14px;">
<tr><td style="background:#002C48; border-radius:14px 14px 0 0; padding:22px 32px; font-family:Helvetica,Arial,sans-serif; font-size:18px; font-weight:700; color:#FFFFFF; letter-spacing:0.02em;">Airsoft Atlas</td></tr>
<tr><td style="padding:28px 32px 32px; font-family:Helvetica,Arial,sans-serif; font-size:15px; line-height:1.65; color:#2A2E33;">${inner}</td></tr>
</table></td></tr></table></body></html>`;
}

// No link into the app: on iPhone a link opens Safari, not the installed
// Atlas, so the email says where to go instead (guest checkout scope).
export function renderMissingAnswersEmail({ organizerName, eventTitle, eventDate = null, ticketNames = [] }) {
  const org = organizerName || "The organizer";
  const subject = `${org} needs a few more details for ${eventTitle}`;
  const forWho = ticketNames.length > 0 ? ` for ${esc(ticketNames.join(", "))}` : "";
  const inner =
    p(`${esc(org)} has added questions to <strong>${esc(eventTitle)}</strong>${eventDate ? ` (${esc(eventDate)})` : ""} that still need an answer${forWho}.`) +
    p("<strong>Open Atlas from your home screen</strong> and go to <strong>Schedule → Reserved</strong> and open the event, then tap <strong>Answer now</strong>. It only takes a minute.") +
    p(`<span style="color:#686C72; font-size:13px;">You're getting this because you have a ticket to this event. Questions? Reply to this email.</span>`);
  return { subject, html: shell(inner) };
}
