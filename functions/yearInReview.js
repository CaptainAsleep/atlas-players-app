// Year in Review emails (2026-12-16). Pure helpers (no Firebase), tested in
// yearInReview.test.mjs. The callable lives in index.js
// (sendYearInReviewEmails).
//
// Who gets one: adult accounts with at least one CHECKED-IN booking in the
// year, the same bar the in-app recap uses (hasYearInReview in the player
// app). Child-only bookings (guardianPlaying === false) never count for the
// parent, matching isPlayedBooking.

export const YIR_APP_URL = "https://playerapp.airsoftatlas.app/?screen=yearInReview";

function esc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// The year a recap covers on a given day: last year during January, this
// year otherwise. Same rule as reviewYear() in the apps, in Detroit time.
export function defaultReviewYear(nowMs = Date.now()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Detroit", year: "numeric", month: "numeric" }).formatToParts(new Date(nowMs));
  const y = Number(parts.find((p) => p.type === "year").value);
  const m = Number(parts.find((p) => p.type === "month").value);
  return m === 1 ? y - 1 : y;
}

// One player's numbers from their users/{uid}/bookings docs and patch docs.
// patches: [{ addedAtMs }]
export function playerYearStats(bookings, patches, year) {
  const yearStr = String(year);
  const attended = (bookings || []).filter(
    (b) => b && b.checkedIn === true && b.guardianPlaying !== false && String(b.endDate || b.date || "").slice(0, 4) === yearStr
  );
  const counts = {};
  attended.forEach((b) => {
    const key = b.fieldId || (b.hostOwnerId ? `major:${b.eventId || b.fieldName}` : "unknown");
    if (!counts[key]) counts[key] = { fieldName: b.fieldName || "Unknown field", count: 0 };
    counts[key].count += 1;
  });
  const byField = Object.values(counts).sort((a, b) => b.count - a.count);
  const patchesEarned = (patches || []).filter((p) => typeof p.addedAtMs === "number" && new Date(p.addedAtMs).getUTCFullYear() === year).length;
  return {
    eventsAttended: attended.length,
    fieldsVisited: byField.length,
    mostVisitedField: byField[0]?.fieldName || null,
    patchesEarned,
  };
}

// Groups collection-group booking rows ({ uid, data }) by player.
export function groupBookingsByUid(rows) {
  const out = new Map();
  for (const r of rows || []) {
    if (!r?.uid) continue;
    if (!out.has(r.uid)) out.set(r.uid, []);
    out.get(r.uid).push(r.data || {});
  }
  return out;
}

// Splits candidates into who gets an email and why the rest don't.
// candidates: [{ uid, email, disabled, eventsAttended }]
export function planRecipients(candidates, { unsubscribed = new Set(), alreadySent = new Set() } = {}) {
  const send = [];
  const skipped = { noEmail: 0, disabled: 0, unsubscribed: 0, alreadySent: 0 };
  for (const c of candidates || []) {
    if (!c || !(c.eventsAttended > 0)) continue;
    if (c.disabled) { skipped.disabled += 1; continue; }
    const email = String(c.email || "").trim().toLowerCase();
    if (!email) { skipped.noEmail += 1; continue; }
    if (unsubscribed.has(email)) { skipped.unsubscribed += 1; continue; }
    if (alreadySent.has(c.uid)) { skipped.alreadySent += 1; continue; }
    send.push({ ...c, email });
  }
  return { send, skipped };
}

function statCell(big, label) {
  return `<td width="50%" style="padding:6px;" valign="top">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td style="background:#F2F2ED; border-radius:10px; padding:20px 12px; text-align:center;">
              <div style="font-family:'Space Grotesk','Trebuchet MS',Helvetica,Arial,sans-serif; font-weight:700; font-size:36px; line-height:1; color:#1554B8;">${esc(big)}</div>
              <div style="font-family:'IBM Plex Mono','Courier New',monospace; font-size:10px; font-weight:600; letter-spacing:0.1em; color:#686C72; text-transform:uppercase; margin-top:8px;">${esc(label)}</div>
            </td>
          </tr></table>
        </td>`;
}

export function yearInReviewSubject(year) {
  return `Your ${year} Atlas Year in Review is here`;
}

// The full email. This is the first time most players hear about Year in
// Review (the Dec 15 intro email wasn't sent), so it introduces it itself.
export function renderYearInReviewEmail({ callsign, year, stats }) {
  const s = stats || {};
  const name = callsign ? esc(callsign) : "Operator";
  const plural = (n, one, many) => (n === 1 ? one : many);
  const cells = [
    statCell(s.eventsAttended || 0, plural(s.eventsAttended, "Event attended", "Events attended")),
    statCell(s.fieldsVisited || 0, plural(s.fieldsVisited, "Field visited", "Fields visited")),
  ];
  const patchRow = s.patchesEarned > 0
    ? `<tr>${statCell(s.patchesEarned, plural(s.patchesEarned, "Patch earned", "Patches earned"))}<td width="50%"></td></tr>`
    : "";
  const most = s.mostVisitedField && s.fieldsVisited > 1
    ? `<p style="margin:16px 0 0; font-size:15px; line-height:1.65; color:#2A2E33;">You spent the most time at <strong>${esc(s.mostVisitedField)}</strong>.</p>`
    : "";
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(yearInReviewSubject(year))}</title>
<style>
  body, table, td { margin:0; padding:0; }
  img { border:0; outline:none; text-decoration:none; }
  table { border-collapse: collapse !important; }
  body { width:100% !important; height:100% !important; background:#F2F2ED; }
  @media only screen and (max-width:480px) {
    .atlas-px { padding-left:24px !important; padding-right:24px !important; }
    .atlas-h1 { font-size:26px !important; }
  }
</style>
</head>
<body style="margin:0; padding:0; background:#F2F2ED;">
<center style="width:100%; background:#F2F2ED;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px; margin:0 auto; background:#FFFFFF;">
  <tr>
    <td class="atlas-px" style="background:#002C48; padding:44px 40px 36px; text-align:center;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto 14px;"><tr>
        <td style="width:44px; height:44px; background:#1554B8; border-radius:12px; text-align:center;">
          <img src="https://airsoftatlas.app/assets/email/atlas-badge-icon.png" alt="Atlas" width="26" height="26" style="display:block; margin:9px auto;">
        </td>
      </tr></table>
      <div style="font-family:'IBM Plex Mono','Courier New',monospace; font-size:11px; font-weight:600; letter-spacing:0.18em; color:#7FB0EE; text-transform:uppercase; margin:0 0 10px;">Year in Review</div>
      <div class="atlas-h1" style="font-family:'Space Grotesk','Trebuchet MS',Helvetica,Arial,sans-serif; font-weight:700; font-size:30px; line-height:1.25; color:#FFFFFF;">${name}, here's your ${esc(year)}</div>
    </td>
  </tr>
  <tr>
    <td class="atlas-px" style="padding:36px 40px 0; font-family:Helvetica,Arial,sans-serif;">
      <p style="margin:0; font-size:15px; line-height:1.65; color:#2A2E33;">Atlas just put together your Year in Review: every game you checked in to this year, the fields you played, the patches you earned and more. Here's a sneak peek.</p>
    </td>
  </tr>
  <tr>
    <td class="atlas-px" style="padding:22px 34px 0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>${cells.join("")}</tr>
        ${patchRow}
      </table>
    </td>
  </tr>
  <tr>
    <td class="atlas-px" style="padding:0 40px; font-family:Helvetica,Arial,sans-serif;">${most}</td>
  </tr>
  <tr>
    <td class="atlas-px" style="padding:28px 40px 0; text-align:center;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto;"><tr>
        <td style="background:#1554B8; border-radius:8px;">
          <a href="${YIR_APP_URL}" style="display:inline-block; padding:14px 28px; font-family:'Space Grotesk',Helvetica,Arial,sans-serif; font-weight:700; font-size:15px; color:#FFFFFF; text-decoration:none;">See your full Year in Review</a>
        </td>
      </tr></table>
      <div style="font-family:Helvetica,Arial,sans-serif; font-size:12px; color:#686C72; margin-top:10px;">It's also on your Profile in the Atlas app.</div>
    </td>
  </tr>
  <tr>
    <td class="atlas-px" style="padding:32px 40px 0; font-family:Helvetica,Arial,sans-serif;">
      <p style="margin:0; font-size:15px; line-height:1.65; color:#2A2E33;">Thanks for playing with Atlas this year. Here's to an even bigger ${esc(Number(year) + 1)}.<br>&mdash; Michael, Founder of Airsoft Atlas</p>
    </td>
  </tr>
  <tr>
    <td style="padding:40px 40px 32px; text-align:center;">
      <div style="font-family:'Space Grotesk',Helvetica,Arial,sans-serif; font-weight:700; font-size:13px; color:#002C48; letter-spacing:0.02em; margin-bottom:6px;">AIRSOFT ATLAS</div>
      <div style="font-family:Helvetica,Arial,sans-serif; font-size:11.5px; color:#9A9D9F; line-height:1.6;">
        You're getting this because you checked in to an Atlas event in ${esc(year)}.<br>
        Don't want emails like this? Reply with &ldquo;unsubscribe&rdquo;.<br>
        <a href="https://airsoftatlas.app" style="color:#9A9D9F; text-decoration:underline;">airsoftatlas.app</a>
      </div>
    </td>
  </tr>
</table>
</center>
</body>
</html>`;
}
