// ---------------------------------------------------------------------------
// Admin "move booking" (2026-12-07, scope: project doc
// claude/atlas-guest-checkout-scope.md §11).
//
// Moves one booking from one Atlas account to another (by email), without
// touching the payment: wrong/typo'd emails, a shared family email, or a
// grandfathered buyer who signs in to Atlas with a different email.
//
// A booking lives in several places, all keyed by the player's uid:
//   events/{eventId}/bookings/{uid}        the event-side booking
//   users/{uid}/bookings/{eventId}         the player's own copy (mirror)
//   bookingCodes/{eventId}_{uid}           check-in code (+ bookingCodeIndex)
//   waiverSignatures/{uid}_{eventId}...    signatures: NOT moved — a
//                                          signature belongs to its signer
// The callable (adminMoveBooking in index.js) moves the first three in one
// transaction and leaves movedBookings/{eventId}_{fromUid} behind so a
// redelivered Stripe webhook for the original payment can't re-create the
// booking on the old account.
//
// v1 limits (Michael, 2026-12-07): no bookings with children on them, and
// nothing that's already checked in.
//
// Free of firebase imports so moveBooking.test.mjs can cover it.
// ---------------------------------------------------------------------------

export const movedBookingId = (eventId, fromUid) => `${eventId}_${fromUid}`;

export function normalizeMoveEmail(input) {
  const e = String(input || "").trim().toLowerCase();
  if (!e || e.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return null;
  return e;
}

export function bookingHasChildren(b = {}) {
  if (b.guardianPlaying === false) return true;
  if ((Number(b.attendeeCount) || 1) > 1) return true;
  return Array.isArray(b.attendees) && b.attendees.some((a) => a?.kind === "minor");
}

// What stops a move, and what's worth knowing before confirming.
// booking: event-side booking data (or null). toUid: target account uid,
// or null when a new account would be created.
export function planBookingMove({ booking, fromUid, toUid, toAlreadyBooked = false, fromEmail = null, toEmail = null }) {
  const blockers = [];
  const warnings = [];
  if (!booking) {
    blockers.push("There's no booking for that player on this event.");
    return { blockers, warnings };
  }
  if (booking.checkedIn) blockers.push("This booking is already checked in. Moving it would lose the check-in.");
  if (bookingHasChildren(booking)) blockers.push("This booking includes children. Moving bookings with children isn't supported yet.");
  if (toUid && toUid === fromUid) blockers.push("That email is the account that already has this booking.");
  if (fromEmail && toEmail && fromEmail.toLowerCase() === toEmail.toLowerCase()) blockers.push("That's the same email the booking is already on.");
  if (toAlreadyBooked) blockers.push("That account already has its own booking for this event.");
  if (!toUid) warnings.push("No Atlas account uses this email yet. One will be created, and the email includes a link to set a password.");
  warnings.push("Waivers don't move. The new owner signs their own in the app.");
  if (booking.skinIds?.length) warnings.push("Skins bought with this ticket stay with the original account.");
  return { blockers, warnings };
}

// The event-side booking, re-pointed at the new owner. Payment fields,
// selections, rentals, price tier etc. are kept exactly; only the owner's
// identity copies change, plus a movedFrom record.
export function buildMovedBooking(booking, { toUid, callsign, avatarUrl = null, teamId = null, fromUid, movedAt }) {
  const out = { ...booking };
  delete out.checkedIn;
  delete out.checkedInAt;
  return {
    ...out,
    uid: toUid,
    callsign: callsign || "Player",
    avatarUrl: avatarUrl || null,
    teamId: teamId || null,
    movedFrom: { uid: fromUid, at: movedAt },
  };
}

// The player's own copy. movedFrom also tells sendBookingConfirmationEmail
// to stay quiet (the move sends its own email).
export function buildMovedMirror(mirror, { fromUid, movedAt }) {
  return { ...(mirror || {}), movedFrom: { uid: fromUid, at: movedAt } };
}

// --- Emails -----------------------------------------------------------------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

function shell(inner) {
  return `<!DOCTYPE html><html><body style="margin:0; padding:0; background:#F2F2ED;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F2F2ED;"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px; background:#FFFFFF; border-radius:14px;">
<tr><td style="background:#002C48; border-radius:14px 14px 0 0; padding:22px 32px; font-family:Helvetica,Arial,sans-serif; font-size:18px; font-weight:700; color:#FFFFFF; letter-spacing:0.02em;">Airsoft Atlas</td></tr>
<tr><td style="padding:28px 32px 32px; font-family:Helvetica,Arial,sans-serif; font-size:15px; line-height:1.65; color:#2A2E33;">${inner}</td></tr>
</table></td></tr></table></body></html>`;
}

const p = (html) => `<p style="margin:0 0 14px;">${html}</p>`;
const button = (href, label) =>
  `<p style="margin:20px 0;"><a href="${esc(href)}" style="display:inline-block; background:#002C48; color:#FFFFFF; text-decoration:none; font-weight:700; padding:12px 22px; border-radius:10px;">${esc(label)}</a></p>`;

// To the new owner. passwordLink is set only for a brand-new account.
export function renderMovedToEmail({ eventTitle, eventDate, teamRole, code, passwordLink = null, appUrl = "https://playerapp.airsoftatlas.app/" }) {
  const subject = `Your ticket to ${eventTitle} is in your Atlas account`;
  const codeLine = code ? p(`Your check-in code: <strong style="font-family:'Courier New',monospace; letter-spacing:0.08em;">${esc(code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code)}</strong>`) : "";
  const inner =
    p(`Your ticket to <strong>${esc(eventTitle)}</strong>${eventDate ? ` (${esc(eventDate)})` : ""} has been added to the Atlas account for this email.`) +
    (teamRole ? p(`Team and role: <strong>${esc(teamRole)}</strong>`) : "") +
    codeLine +
    (passwordLink
      ? p("This is a new Atlas account. Set a password to sign in, or use <strong>Continue with Google</strong> if this is a Gmail address.") + button(passwordLink, "Set your password")
      : button(appUrl, "Open Atlas")) +
    p("In the app, <strong>sign the event waiver</strong> (required to play), check the packing list and get your check-in QR.") +
    p(`<span style="color:#686C72; font-size:13px;">Questions? Reply to this email.</span>`);
  return { subject, html: shell(inner) };
}

// To the previous holder, so a ticket never vanishes without a word.
export function renderMovedFromEmail({ eventTitle, toEmailMasked, organizerName = null }) {
  const subject = `Your ${eventTitle} ticket was moved`;
  const who = organizerName
    ? `by ${esc(organizerName)}, the event organizer`
    : "at the request of the ticket holder or event organizer";
  const inner =
    p(`The ticket to <strong>${esc(eventTitle)}</strong> that was on your Atlas account has been moved to another account${toEmailMasked ? ` (${esc(toEmailMasked)})` : ""}, ${who}.`) +
    p(organizerName
      ? `If you didn't expect this, contact ${esc(organizerName)}, or reply to this email and we'll help sort it out.`
      : "If you didn't expect this, just reply to this email and we'll sort it out.");
  return { subject, html: shell(inner) };
}

// "terry@gmail.com" -> "t***y@gmail.com"
export function maskMoveEmail(email) {
  const [user, domain] = String(email || "").split("@");
  if (!user || !domain) return "";
  return user.length <= 2 ? `${user[0]}*@${domain}` : `${user[0]}***${user[user.length - 1]}@${domain}`;
}

// Organizer ticket moves (2026-12-08). Who may move a booking on an event:
// the admin always; otherwise only the event's own organizer (hostOwnerId),
// whose owners doc is verified by Atlas. Read the verified flag from the
// owners doc (server-side), never from anything the client sends or copies.
export const ORGANIZER_MOVES_PER_DAY = 30;
export function moveAccess({ callerUid, adminUid, eventData, ownerData }) {
  if (!callerUid) return { ok: false, reason: "Sign in first." };
  if (callerUid === adminUid) return { ok: true, role: "admin" };
  if (!eventData?.hostOwnerId || eventData.hostOwnerId !== callerUid) {
    return { ok: false, reason: "Only this event's organizer can move its tickets." };
  }
  if (ownerData?.organizerVerified !== true) {
    return { ok: false, reason: "Moving tickets is available to verified organizers." };
  }
  return { ok: true, role: "organizer" };
}
// Daily limit per organizer. counter = { day: "YYYY-MM-DD", count } or null.
export function nextMoveCount(counter, today, limit = ORGANIZER_MOVES_PER_DAY) {
  const count = counter && counter.day === today ? (counter.count || 0) : 0;
  if (count >= limit) return { ok: false, count };
  return { ok: true, next: { day: today, count: count + 1 } };
}
