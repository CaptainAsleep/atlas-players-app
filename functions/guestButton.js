// "Get tickets" button for an organizer's own website (Phase C, 2026-12-10).
// One inline-styled <a> and no script or external CSS, so it pastes into
// Squarespace code blocks, WordPress, Wix or plain HTML. MIRROR of
// atlas-major/src/lib/guestButton.js (the editor preview and Ticket button
// card) — keep in sync.

export const GUEST_BUTTON_STYLES = {
  blue: { label: "Blue", background: "#1A73E8", color: "#FFFFFF", border: "2px solid #1A73E8" },
  white: { label: "White", background: "#FFFFFF", color: "#002C48", border: "2px solid #002C48" },
  black: { label: "Black", background: "#111111", color: "#FFFFFF", border: "2px solid #111111" },
  navy: { label: "Atlas navy", background: "#002C48", color: "#FFFFFF", border: "2px solid #002C48" },
};
export const GUEST_BUTTON_DEFAULT_TEXT = "Get tickets";
export const GUEST_BUTTON_MAX = 30;

export const guestPageUrl = (eventId) => `https://playerapp.airsoftatlas.app/book/?e=${encodeURIComponent(eventId)}`;

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

export function cleanButtonText(text) {
  const t = String(text || "").replace(/\s+/g, " ").trim().slice(0, GUEST_BUTTON_MAX);
  return t || GUEST_BUTTON_DEFAULT_TEXT;
}

export function guestButtonHtml({ eventId, style, text }) {
  const s = GUEST_BUTTON_STYLES[style] || GUEST_BUTTON_STYLES.navy;
  const css = `display:inline-block;padding:14px 28px;border-radius:10px;border:${s.border};background:${s.background};color:${s.color};font-family:Helvetica,Arial,sans-serif;font-size:16px;font-weight:700;line-height:1.2;text-decoration:none;`;
  return `<a href="${esc(guestPageUrl(eventId))}" target="_blank" rel="noopener" style="${css}">${esc(cleanButtonText(text))}</a>`;
}

// --- Server only (not part of the mirror): the email with the button -------
export function renderGuestButtonEmail({ eventTitle, organizerName = null, style, text, eventId }) {
  const snippet = guestButtonHtml({ eventId, style, text });
  const url = guestPageUrl(eventId);
  const subject = `Your ticket button for ${eventTitle}`;
  const inner =
    `<p style="margin:0 0 14px;">Hi${organizerName ? ` ${esc(organizerName)}` : ""},</p>` +
    `<p style="margin:0 0 14px;">Guest checkout is live for <strong>${esc(eventTitle)}</strong>. Players can buy tickets from your website without the app. Here's your button:</p>` +
    `<p style="margin:0 0 18px;">${snippet}</p>` +
    `<p style="margin:0 0 8px;"><strong>Add it to your site:</strong> copy the code below and paste it where the button should go. On Squarespace, add a <em>Code</em> block. On WordPress, use a <em>Custom HTML</em> block. On Wix, use <em>Embed Code</em>.</p>` +
    `<pre style="white-space:pre-wrap; word-break:break-all; background:#F2F2ED; border:1px solid #DDD; border-radius:8px; padding:12px; font-size:12px; font-family:'Courier New',monospace;">${esc(snippet)}</pre>` +
    `<p style="margin:0 0 14px;">Or link to the page directly: <a href="${esc(url)}" style="color:#002C48;">${esc(url)}</a></p>` +
    `<p style="margin:0 0 14px; color:#686C72; font-size:13px;">You can copy the button again, download a QR code, or change its style from the event page in Atlas Major. If you change the style or text, paste the new code.</p>`;
  const html = `<!DOCTYPE html><html><body style="margin:0; padding:0; background:#F2F2ED;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F2F2ED;"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px; background:#FFFFFF; border-radius:14px;">
<tr><td style="background:#002C48; border-radius:14px 14px 0 0; padding:22px 32px; font-family:Helvetica,Arial,sans-serif; font-size:18px; font-weight:700; color:#FFFFFF;">Atlas Major</td></tr>
<tr><td style="padding:28px 32px 32px; font-family:Helvetica,Arial,sans-serif; font-size:15px; line-height:1.65; color:#2A2E33;">${inner}</td></tr>
</table></td></tr></table></body></html>`;
  return { subject, html };
}
