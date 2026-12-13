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
  // Atlas brand shell (2026-12-12), matching the templates in functions/templates
  // (staff-invite.html etc.): navy header with the logo ring, eyebrow, Space
  // Grotesk headline, founder sign-off, Airsoft Atlas footer.
  const snippet = guestButtonHtml({ eventId, style, text });
  const url = guestPageUrl(eventId);
  const title = esc(eventTitle);
  const subject = `Guest checkout is live for ${eventTitle}`;
  const P = (html, extra = "") => `<p style="margin:0 0 16px; font-size:15px; line-height:1.65; color:#2A2E33;${extra}">${html}</p>`;
  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Guest checkout is live for ${title}</title>
<style>
  body, table, td { margin:0; padding:0; }
  img { border:0; outline:none; text-decoration:none; -ms-interpolation-mode: bicubic; }
  table { border-collapse: collapse !important; }
  body { width:100% !important; height:100% !important; background:#F2F2ED; }
  @media only screen and (max-width:480px) {
    .atlas-px { padding-left:24px !important; padding-right:24px !important; }
    .atlas-h1 { font-size:24px !important; }
  }
  @keyframes atlas-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
  .atlas-ring { animation: atlas-spin 18s linear infinite; transform-origin: center; }
</style>
</head>
<body style="margin:0; padding:0; background:#F2F2ED;">
<div style="display:none; max-height:0; overflow:hidden; mso-hide:all; font-size:1px; line-height:1px; color:#F2F2ED;">Players can now buy ${title} tickets from your website. Here's your button.</div>
<center style="width:100%; background:#F2F2ED;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px; margin:0 auto; background:#FFFFFF;">

  <tr>
    <td class="atlas-px" style="background:#002C48; padding:52px 40px 40px; text-align:center;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto;"><tr><td>
        <svg class="atlas-ring" width="130" height="130" viewBox="0 0 130 130" style="display:block; margin:0 auto;">
          <circle cx="65" cy="65" r="62" fill="none" stroke="#1B4A73" stroke-width="1"/>
          <circle cx="65" cy="65" r="46" fill="none" stroke="#1B4A73" stroke-width="1"/>
          <circle cx="65" cy="3" r="3" fill="#4A7CB5"/>
          <circle cx="127" cy="65" r="2.5" fill="#4A7CB5"/>
          <circle cx="65" cy="127" r="2" fill="#3A628F"/>
          <circle cx="3" cy="65" r="2.5" fill="#4A7CB5"/>
        </svg>
        <img src="https://airsoftatlas.app/assets/email/atlas-logo-mark.png" alt="Atlas" width="52" height="52" style="display:block; position:relative; margin:-86px auto 0; border-radius:12px;">
      </td></tr></table>
      <div style="font-family:'IBM Plex Mono','Courier New',monospace; font-size:11px; font-weight:600; letter-spacing:0.18em; color:#7FB0EE; text-transform:uppercase; margin:10px 0 10px;">
        Atlas Major
      </div>
      <div class="atlas-h1" style="font-family:'Space Grotesk','Trebuchet MS',Helvetica,Arial,sans-serif; font-weight:700; font-size:30px; line-height:1.25; color:#FFFFFF;">
        Guest checkout is live for ${title}
      </div>
    </td>
  </tr>

  <tr>
    <td class="atlas-px" style="padding:40px 40px 8px; font-family:Helvetica,Arial,sans-serif;">
      ${P(`Hey${organizerName ? ` ${esc(organizerName)}` : ""},`)}
      ${P(`Players can now buy tickets to <b>${title}</b> straight from your website, without the app or an account. After they pay, Atlas sets up their account and they sign the waiver in the app.`)}
      ${P(`Here&rsquo;s your button:`, " margin-bottom:12px;")}
    </td>
  </tr>

  <tr>
    <td class="atlas-px" style="padding:0 40px 0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td style="background:#EFF5FF; border:1px solid #CFE0F5; border-radius:12px; padding:28px; text-align:center;">
          ${snippet}
        </td>
      </tr></table>
    </td>
  </tr>

  <tr>
    <td class="atlas-px" style="padding:28px 40px 0; font-family:Helvetica,Arial,sans-serif;">
      <div style="font-family:'IBM Plex Mono','Courier New',monospace; font-size:11px; font-weight:600; letter-spacing:0.14em; color:#1554B8; text-transform:uppercase; margin:0 0 10px;">Add it to your site</div>
      ${P(`Copy the code below and paste it where the button should go. On Squarespace, add a <b>Code</b> block. On WordPress, use a <b>Custom HTML</b> block. On Wix, use <b>Embed Code</b>.`, " margin-bottom:12px;")}
      <div style="background:#F2F2ED; border:1px solid #DDDDD6; border-radius:10px; padding:14px; font-family:'IBM Plex Mono','Courier New',monospace; font-size:12px; line-height:1.55; color:#2A2E33; white-space:pre-wrap; word-break:break-all;">${esc(snippet)}</div>
      <p style="margin:20px 0 8px; font-size:12.5px; line-height:1.6; color:#686C72;">Prefer a plain link? Use this page:</p>
      <p style="margin:0 0 20px; font-size:12px; line-height:1.5; word-break:break-all;"><a href="${esc(url)}" style="color:#1554B8; text-decoration:underline;">${esc(url)}</a></p>
      <p style="margin:0; font-size:12.5px; line-height:1.6; color:#686C72;">You can copy the button again, download a QR code for flyers, or change its color and text from the event page in Atlas Major. If you change the color or text, paste the new code on your site.</p>
    </td>
  </tr>

  <tr>
    <td class="atlas-px" style="padding:32px 40px 0; font-family:Helvetica,Arial,sans-serif;">
      <p style="margin:0; font-size:15px; line-height:1.65; color:#2A2E33;">
        Questions? Just reply &mdash; it comes straight to me.<br>&mdash; Michael, Founder of Airsoft Atlas
      </p>
    </td>
  </tr>

  <tr>
    <td style="padding:44px 40px 36px; text-align:center;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto 14px;"><tr>
        <td style="width:26px; height:26px; background:#002C48; border-radius:7px; text-align:center;">
          <img src="https://airsoftatlas.app/assets/email/atlas-badge-icon.png" alt="Atlas" width="18" height="18" style="display:block; margin:4px auto;">
        </td>
      </tr></table>
      <div style="font-family:'Space Grotesk',Helvetica,Arial,sans-serif; font-weight:700; font-size:13px; color:#002C48; letter-spacing:0.02em; margin-bottom:6px;">AIRSOFT ATLAS</div>
      <div style="font-family:Helvetica,Arial,sans-serif; font-size:11.5px; color:#9A9D9F; line-height:1.6;">
        Bookings, waivers, and check-in &mdash; built for real fields.<br>
        <a href="https://airsoftatlas.app" style="color:#9A9D9F; text-decoration:underline;">airsoftatlas.app</a>
      </div>
    </td>
  </tr>

</table>
</center>
</body>
</html>`;
  return { subject, html };
}
