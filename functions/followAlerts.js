// Follow alerts (2027-01-01). A player turns on alerts for a field or an
// Atlas Major organizer; when that field or organizer lists new events, the
// player gets one in-app notification and (if they left email on) one email
// per batch of new events. Pure logic only, unit-tested in
// followAlerts.test.mjs. Wiring lives in index.js (search "Follow alerts").
//
// Data model:
//   users/{uid}/follows/{followId}          player-written. followId = "field-{fieldId}" | "major-{hostOwnerId}"
//                                           { type, refId, key, name, email, createdAt }
//   users/{uid}/notifications/{batchId}     server-written; player may mark read or delete
//   followAlertEvents/{eventId}             server-only marker: this event already alerted (never twice)
//   followAlerts/{followId}                 server-only queue: new event ids waiting for the quiet window
//   followAlertBatches/{batchId}            server-only send log
//   followTokens/{uid}                      server-only token for the email's "turn off" link
//
// Batching: an event joins its host's queue when it is first listed. The
// queue is sent once nothing new has joined it for QUIET_MS, so an owner who
// posts five events in a row sends one email, not five.

export const FOLLOW_TYPES = ["field", "major"];
export const QUIET_MS = 10 * 60 * 1000;
export const MAX_EVENTS_IN_EMAIL = 10;
export const MAX_EVENTS_IN_NOTIFICATION = 20;
// Fields Atlas doesn't promote (same list the Explore screen hides).
export const HIDDEN_FIELD_STATUSES = ["relocated", "closed", "no-airsoft", "delisted"];

const ID_PART = /^[A-Za-z0-9_-]{1,128}$/;

export function followId(type, refId) {
  if (!FOLLOW_TYPES.includes(type) || typeof refId !== "string" || !ID_PART.test(refId)) return null;
  return `${type}-${refId}`;
}

export function followKey(type, refId) {
  const id = followId(type, refId);
  return id ? `${type}:${refId}` : null;
}

// "field-abc" -> { type: "field", refId: "abc" }
export function parseFollowId(id) {
  const m = /^(field|major)-([A-Za-z0-9_-]{1,128})$/.exec(String(id || ""));
  return m ? { type: m[1], refId: m[2] } : null;
}

// Which host an event belongs to. Majors are followed by organizer (their
// events have no fieldId); everything else by field.
export function hostOfEvent(ev) {
  if (!ev) return null;
  if (ev.isMajor === true && typeof ev.hostOwnerId === "string" && ev.hostOwnerId) {
    return followId("major", ev.hostOwnerId) ? { type: "major", refId: ev.hostOwnerId } : null;
  }
  if (typeof ev.fieldId === "string" && ev.fieldId) {
    return followId("field", ev.fieldId) ? { type: "field", refId: ev.fieldId } : null;
  }
  return null;
}

// Listed = a player can see and book it: published (not a draft), not
// deleted, not canceled, not a test organizer's event, and not over yet.
// A Major waiting on venue approval is still a draft, so it isn't listed.
export function isListed(ev, todayStr) {
  if (!ev || ev.draft === true || ev.deleted === true || ev.canceled === true || ev.testEvent === true) return false;
  if (typeof ev.date !== "string" || !ev.date) return false;
  const last = typeof ev.endDate === "string" && ev.endDate ? ev.endDate : ev.date;
  return last >= todayStr;
}

// True only on the write that makes an event listed (created published, or
// a draft published). Edits to an already-listed event never alert.
export function becameListed(before, after, todayStr) {
  return isListed(after, todayStr) && !isListed(before, todayStr);
}

const toMs = (v) => (v?.toMillis ? v.toMillis() : v instanceof Date ? v.getTime() : typeof v === "number" ? v : null);

// Is this queue doc quiet long enough to send?
export function queueDue(q, nowMs, quietMs = QUIET_MS) {
  const last = toMs(q?.lastAt);
  return last !== null && nowMs - last >= quietMs;
}

// The events from a batch that are still listed at send time, soonest first.
export function stillListed(events, todayStr) {
  return (events || [])
    .filter((e) => e && isListed(e, todayStr))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.title || "").localeCompare(String(b.title || "")));
}

// Is the host still one players should hear from?
export function hostCanAlert(type, host) {
  if (!host) return false;
  if (type === "field") return !HIDDEN_FIELD_STATUSES.includes(host.status);
  return !host.deactivatedAt && host.testAccount !== true;
}

export function hostName(type, host, events = []) {
  if (type === "field") return String(host?.name || "").trim() || "A field you follow";
  const fromEvent = events.map((e) => String(e.hostName || "").trim()).find(Boolean);
  return fromEvent || String(host?.organizerName || host?.name || "").trim() || "An organizer you follow";
}

// Which followers get what. A follower whose account is gone or deactivated
// gets nothing. email: false on the follow means in-app only.
export function planRecipients(follows, users) {
  const inApp = [];
  const email = [];
  for (const f of follows || []) {
    const u = users?.[f.uid];
    if (!u || u.deactivatedAt) continue;
    inApp.push(f.uid);
    if (f.email !== false) email.push(f.uid);
  }
  return { inApp: [...new Set(inApp)], email: [...new Set(email)] };
}

// Only verified, enabled sign-ins get email, so nobody can point these at a
// stranger's inbox by signing up with their address.
export function emailFor(authUser) {
  if (!authUser || authUser.disabled || !authUser.emailVerified) return null;
  const e = String(authUser.email || "").trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
}

export function notificationDoc({ type, refId, name, events, createdAt }) {
  const list = (events || []).slice(0, MAX_EVENTS_IN_NOTIFICATION).map((e) => ({
    id: e.id,
    title: String(e.title || "New event").slice(0, 140),
    date: e.date || null,
    endDate: e.endDate || null,
  }));
  return {
    kind: "newEvents",
    type,
    refId,
    followId: followId(type, refId),
    name,
    count: (events || []).length,
    events: list,
    createdAt,
    read: false,
  };
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

export function offLinkUrl(baseUrl, uid, fid, token) {
  const q = new URLSearchParams({ u: uid, k: fid, t: token });
  return `${baseUrl}?${q.toString()}`;
}

// events: [{ id, title, dateText }] already sorted.
export function renderFollowAlertEmail({ type, refId, name, events, appUrl, offUrl }) {
  const n = events.length;
  const subject = `${name} has new events in the Atlas app`;
  const shown = events.slice(0, MAX_EVENTS_IN_EMAIL);
  const more = n - shown.length;
  const eventUrl = (id) => `${appUrl}?event=${encodeURIComponent(id)}`;
  const buttonUrl = type === "field" ? `${appUrl}?field=${encodeURIComponent(refId)}` : n === 1 ? eventUrl(events[0].id) : appUrl;
  const intro = n === 1
    ? `${esc(name)} just listed a new event.`
    : `${esc(name)} just listed ${n} new events.`;
  const rows = shown
    .map((e) => `<tr><td style="padding:12px 0; border-bottom:1px solid #E4E4DE;"><a href="${esc(eventUrl(e.id))}" style="font-size:15px; font-weight:700; color:#002C48; text-decoration:none;">${esc(e.title || "New event")}</a>${e.dateText ? `<div style="font-size:13px; color:#686C72; margin-top:3px;">${esc(e.dateText)}</div>` : ""}</td></tr>`)
    .join("");
  const preheader = shown.map((e) => e.title).filter(Boolean).slice(0, 3).join(", ");
  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(subject)}</title>
<style>
  body, table, td { margin:0; padding:0; }
  table { border-collapse: collapse !important; }
  body { width:100% !important; background:#F2F2ED; }
  @media only screen and (max-width:480px) { .atlas-px { padding-left:24px !important; padding-right:24px !important; } }
</style>
</head>
<body style="margin:0; padding:0; background:#F2F2ED;">
<div style="display:none; max-height:0; overflow:hidden; font-size:1px; line-height:1px; color:#F2F2ED;">${esc(preheader)}</div>
<center style="width:100%; background:#F2F2ED;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px; margin:0 auto; background:#FFFFFF;">
  <tr>
    <td class="atlas-px" style="background:#002C48; padding:36px 40px 30px; text-align:center;">
      <img src="https://airsoftatlas.app/assets/email/atlas-logo-mark.png" alt="Atlas" width="44" height="44" style="display:block; margin:0 auto 12px; border-radius:10px;">
      <div style="font-family:'IBM Plex Mono','Courier New',monospace; font-size:11px; font-weight:600; letter-spacing:0.18em; color:#7FB0EE; text-transform:uppercase; margin:0 0 8px;">New events</div>
      <div style="font-family:'Space Grotesk','Trebuchet MS',Helvetica,Arial,sans-serif; font-weight:700; font-size:26px; line-height:1.25; color:#FFFFFF;">${esc(name)}</div>
    </td>
  </tr>
  <tr>
    <td class="atlas-px" style="padding:32px 40px 8px; font-family:Helvetica,Arial,sans-serif;">
      <p style="margin:0 0 20px; font-size:15px; line-height:1.65; color:#2A2E33;">${intro} You asked to hear when they post, so here ${n === 1 ? "it is" : "they are"}.</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #E4E4DE;">${rows}</table>
      ${more > 0 ? `<p style="margin:12px 0 0; font-size:13px; color:#686C72;">And ${more} more in the app.</p>` : ""}
      <p style="margin:24px 0 0; text-align:center;"><a href="${esc(buttonUrl)}" style="display:inline-block; padding:13px 26px; border-radius:10px; background:#002C48; color:#FFFFFF; font-size:15px; font-weight:700; text-decoration:none;">${n === 1 ? "See the event" : "See the events"}</a></p>
    </td>
  </tr>
  <tr>
    <td style="padding:36px 40px 32px; text-align:center; font-family:Helvetica,Arial,sans-serif;">
      <div style="font-weight:700; font-size:13px; color:#002C48; letter-spacing:0.02em; margin-bottom:6px;">AIRSOFT ATLAS</div>
      <div style="font-size:11.5px; color:#9A9D9F; line-height:1.6;">You get this email because you turned on alerts for ${esc(name)} in the Atlas app.<br><a href="${esc(offUrl)}" style="color:#9A9D9F; text-decoration:underline;">Turn off these emails</a> · <a href="${esc(appUrl)}" style="color:#9A9D9F; text-decoration:underline;">airsoftatlas.app</a></div>
    </td>
  </tr>
</table>
</center>
</body>
</html>`;
  const text = [
    `${name} has new events in the Atlas app.`,
    "",
    ...shown.map((e) => `- ${e.title || "New event"}${e.dateText ? ` (${e.dateText})` : ""}: ${eventUrl(e.id)}`),
    ...(more > 0 ? [`And ${more} more in the app.`] : []),
    "",
    `Open Atlas: ${buttonUrl}`,
    "",
    `Turn off these emails: ${offUrl}`,
  ].join("\n");
  return { subject, html, text };
}

// The small page the "turn off" link opens.
export function renderOffPage({ state, name = null, formAction = "", fields = {} }) {
  const body = {
    confirm: `<h1>Turn off emails${name ? ` from ${esc(name)}` : ""}?</h1><p>You'll still see their new events in the Atlas app.</p>
<form method="post" action="${esc(formAction)}">${Object.entries(fields).map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join("")}<button type="submit">Turn off emails</button></form>`,
    done: `<h1>Done</h1><p>You won't get these emails anymore${name ? ` for ${esc(name)}` : ""}. You can turn them back on from the bell in the Atlas app.</p>`,
    gone: `<h1>Nothing to turn off</h1><p>You're not following this anymore, so no more emails will come.</p>`,
    bad: `<h1>This link doesn't work</h1><p>Open the Atlas app and tap the bell to change your alerts.</p>`,
  }[state] || "";
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="robots" content="noindex"><title>Atlas email alerts</title>
<style>body{margin:0;background:#F2F2ED;font-family:Helvetica,Arial,sans-serif;color:#2A2E33}main{max-width:480px;margin:48px auto;background:#fff;padding:32px;border-radius:12px}h1{font-size:22px;color:#002C48;margin:0 0 12px}p{font-size:15px;line-height:1.6}button{margin-top:12px;padding:12px 22px;border:0;border-radius:10px;background:#002C48;color:#fff;font-size:15px;font-weight:700;cursor:pointer}</style>
</head><body><main>${body}</main></body></html>`;
}

// Inputs to the "turn off" link, checked before any read.
export function readOffParams(src = {}) {
  const u = String(src.u || "");
  const k = String(src.k || "");
  const t = String(src.t || "");
  if (!/^[A-Za-z0-9]{10,128}$/.test(u) || !parseFollowId(k) || !/^[a-f0-9]{32,64}$/.test(t)) return null;
  return { uid: u, fid: k, token: t };
}
