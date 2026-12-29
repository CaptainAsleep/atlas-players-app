// Organizer content in Major booking emails (2026-12-18, Michael / RealSim;
// scope: claude/atlas-major-booking-email-orders-scope.md). Pure helpers, no
// Firebase imports: `node --test functions/bookingDocs.test.mjs`.
//
// event.bookingEmail = {
//   message: "plain text from the organizer",
//   docs: [{ id, scope: "all" | { groupId, choiceId }, path, filename, size, updatedAt }],
// }
// A doc scoped to a choice goes to people who picked that choice: a team
// choice ("military orders" per team) or a role choice (e.g. squad leaders).
// Files live privately in Storage at hostEventDocs/{ownerUid}/{eventId}/…
// and are attached by Cloud Functions.

export const BOOKING_DOC_MAX_BYTES = 10 * 1024 * 1024;
// Raw bytes per email; base64 adds a third, staying under Resend's 40 MB.
export const EMAIL_ATTACH_CAP_BYTES = 28 * 1024 * 1024;
export const BOOKING_MESSAGE_MAX = 2000;

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

// The organizer's booking-email settings, cleaned; null when there's nothing.
// Majors only.
export function bookingEmailOf(eventData) {
  if (eventData?.isMajor !== true || !eventData?.hostOwnerId) return null;
  const be = eventData.bookingEmail;
  if (!be || typeof be !== "object") return null;
  const message = typeof be.message === "string" ? be.message.trim().slice(0, BOOKING_MESSAGE_MAX) : "";
  const prefix = `hostEventDocs/${eventData.hostOwnerId}/`;
  const docs = (Array.isArray(be.docs) ? be.docs : []).filter((d) =>
    d && typeof d.id === "string" && typeof d.path === "string" && d.path.startsWith(prefix) && !d.path.includes("..")
    && (d.scope === "all" || (d.scope && typeof d.scope.groupId === "string" && typeof d.scope.choiceId === "string"))
  ).map((d) => ({
    id: d.id, path: d.path, scope: d.scope === "all" ? "all" : { groupId: d.scope.groupId, choiceId: d.scope.choiceId },
    filename: safeFilename(d.filename), size: Number(d.size) || 0,
  }));
  return message || docs.length ? { message, docs } : null;
}

export function safeFilename(name) {
  let n = String(name || "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!n) n = "Orders";
  return /\.pdf$/i.test(n) ? n : `${n}.pdf`;
}

// Each person's picks on a booking: per-ticket picks when present, else the
// booking-wide picks (older bookings, solo).
export function peoplePicks(booking) {
  if (Array.isArray(booking?.attendeePicks) && booking.attendeePicks.length) {
    return booking.attendeePicks.map((p) => (Array.isArray(p?.selections) ? p.selections : []));
  }
  return [Array.isArray(booking?.selections) ? booking.selections : []];
}

export function docMatches(doc, selections) {
  if (doc.scope === "all") return true;
  return (selections || []).some((s) => s && s.groupId === doc.scope.groupId && s.choiceId === doc.scope.choiceId);
}

// The distinct documents everyone on this booking should get: "everyone"
// docs first, then the rest in the organizer's order.
export function docsForBooking(be, booking) {
  if (!be?.docs?.length) return [];
  const people = peoplePicks(booking);
  const hit = be.docs.filter((d) => people.some((sel) => docMatches(d, sel)));
  return [...hit.filter((d) => d.scope === "all"), ...hit.filter((d) => d.scope !== "all")];
}

// Same set of doc ids? (team-change detection)
export const docIdKey = (docs) => docs.map((d) => d.id).sort().join(",");

// Splits docs into what fits the email cap and what doesn't.
export function fitAttachments(docs) {
  const fit = [];
  const over = [];
  let total = 0;
  for (const d of docs) {
    if (d.size > BOOKING_DOC_MAX_BYTES || total + d.size > EMAIL_ATTACH_CAP_BYTES) { over.push(d); continue; }
    total += d.size;
    fit.push(d);
  }
  return { fit, over };
}

// The organizer's block inside a booking confirmation (Atlas template
// rows), plus a line about attached files and any that couldn't be attached.
export function renderOrganizerBlock({ organizerName, message = "", attachedNames = [], failedNames = [] }) {
  if (!message && !attachedNames.length && !failedNames.length) return "";
  const org = esc(organizerName || "The organizer");
  const msg = message ? `<div style="font-family:Helvetica,Arial,sans-serif; font-size:14px; line-height:1.6; color:#2A2E33; white-space:pre-wrap; margin-top:8px;">${esc(message)}</div>` : "";
  const files = attachedNames.length ? `<div style="font-family:Helvetica,Arial,sans-serif; font-size:13px; line-height:1.55; color:#4E5257; margin-top:12px;">Attached: <strong>${attachedNames.map(esc).join("</strong>, <strong>")}</strong></div>` : "";
  const failed = failedNames.length ? `<div style="font-family:Helvetica,Arial,sans-serif; font-size:13px; line-height:1.55; color:#B3261E; margin-top:8px;">${failedNames.map(esc).join(", ")} couldn't be attached. Contact ${org} for ${failedNames.length === 1 ? "it" : "them"}.</div>` : "";
  return `<tr>
    <td class="atlas-px" style="padding:28px 40px 0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td style="background:#F2F2ED; border:1px solid #E4E4DC; border-radius:10px; padding:22px 24px;">
          <div style="font-family:'Space Grotesk',Helvetica,Arial,sans-serif; font-weight:700; font-size:16px; color:#002C48;">From ${org}</div>
          ${msg}${files}${failed}
        </td>
      </tr></table>
    </td>
  </tr>`;
}

// The same content as plain paragraphs, for the co-branded guest emails.
export function renderOrganizerParagraphs({ organizerName, message = "", attachedNames = [], failedNames = [] }) {
  const org = esc(organizerName || "The organizer");
  const p = (h) => `<p style="margin:0 0 14px;">${h}</p>`;
  return (message ? p(`<strong>From ${org}:</strong><br><span style="white-space:pre-wrap;">${esc(message)}</span>`) : "")
    + (attachedNames.length ? p(`Attached: <strong>${attachedNames.map(esc).join("</strong>, <strong>")}</strong>`) : "")
    + (failedNames.length ? p(`<span style="color:#B3261E;">${failedNames.map(esc).join(", ")} couldn't be attached. Contact ${org} for ${failedNames.length === 1 ? "it" : "them"}.</span>`) : "");
}

// "Your orders" email: a moved ticket or a changed team.
export function renderOrdersEmailInner({ organizerName, eventTitle, eventDate = null, recipientFirstName, reason = "teamChange", message = "", attachedNames = [], failedNames = [] }) {
  const p = (h) => `<p style="margin:0 0 14px;">${h}</p>`;
  const why = reason === "moved"
    ? `A ticket to <strong>${esc(eventTitle)}</strong>${eventDate ? ` (${esc(eventDate)})` : ""} is now yours. Here are your orders.`
    : `Your team or role for <strong>${esc(eventTitle)}</strong>${eventDate ? ` (${esc(eventDate)})` : ""} changed. Here are your new orders.`;
  return {
    subject: `Your orders for ${eventTitle}`,
    inner: p(`Hi ${esc(recipientFirstName || "there")},`) + p(why) + renderOrganizerParagraphs({ organizerName, message, attachedNames, failedNames })
      + p(`<span style="color:#686C72; font-size:13px;">Questions about the event? Contact ${esc(organizerName || "the organizer")}.</span>`),
  };
}
