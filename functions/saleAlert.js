// Organizer sale alert (2026-12-18): when a ticket to a Major is paid for,
// through the app or guest checkout, the organizer gets one email per
// purchase. Built only from the booking docs the Stripe webhook wrote, never
// from checkout metadata alone. Wiring: notifyOrganizerOfSale in index.js.

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const money = (cents) => `$${(Number(cents || 0) / 100).toFixed(2)}`;

// One purchase = every booking a session created (guest checkout makes one
// per adult). Returns null when nothing was booked.
export function summarizeSale(bookings, { source = "app", buyerName = null } = {}) {
  const list = (bookings || []).filter(Boolean);
  if (!list.length) return null;
  const people = [];
  let amountCents = 0;
  for (const b of list) {
    amountCents += Number(b.amountPaidCents || 0);
    if (Array.isArray(b.attendees) && b.attendees.length) {
      for (const a of b.attendees) people.push({ name: a.callsign || "Player", minor: a.kind === "minor" });
    } else {
      people.push({ name: b.callsign || "Player", minor: false });
    }
  }
  const tickets = list.reduce((n, b) => n + (typeof b.attendeeCount === "number" ? b.attendeeCount : 1), 0);
  const discounts = list.map((b) => b.discountCode).filter(Boolean);
  return {
    source: source === "guest" ? "guest" : "app",
    buyer: buyerName || list[0].callsign || "A player",
    tickets,
    amountCents,
    people,
    discountCode: discounts[0] || null,
  };
}

export function renderOrganizerSaleEmail({ sale, eventTitle, eventDate = null, organizerName = null, soldCount = null, majorUrl }) {
  const title = esc(eventTitle || "your event");
  const n = sale.tickets;
  const subject = `Ticket sold: ${n} ${n === 1 ? "ticket" : "tickets"} for ${eventTitle || "your event"}`;
  const via = sale.source === "guest" ? "your website (guest checkout)" : "the Atlas app";
  const row = (label, value) => `<tr><td style="padding:8px 0; font-size:13px; color:#686C72; width:38%; vertical-align:top;">${label}</td><td style="padding:8px 0; font-size:14px; color:#2A2E33; font-weight:600;">${value}</td></tr>`;
  const players = sale.people.map((p) => `${esc(p.name)}${p.minor ? " (minor)" : ""}`).join("<br>");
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
<div style="display:none; max-height:0; overflow:hidden; font-size:1px; line-height:1px; color:#F2F2ED;">${esc(sale.buyer)} bought ${n} ${n === 1 ? "ticket" : "tickets"} through ${via}.</div>
<center style="width:100%; background:#F2F2ED;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px; margin:0 auto; background:#FFFFFF;">
  <tr>
    <td class="atlas-px" style="background:#002C48; padding:36px 40px 30px; text-align:center;">
      <img src="https://airsoftatlas.app/assets/email/atlas-logo-mark.png" alt="Atlas" width="44" height="44" style="display:block; margin:0 auto 12px; border-radius:10px;">
      <div style="font-family:'IBM Plex Mono','Courier New',monospace; font-size:11px; font-weight:600; letter-spacing:0.18em; color:#7FB0EE; text-transform:uppercase; margin:0 0 8px;">Ticket sold</div>
      <div style="font-family:'Space Grotesk','Trebuchet MS',Helvetica,Arial,sans-serif; font-weight:700; font-size:26px; line-height:1.25; color:#FFFFFF;">${title}</div>
      ${eventDate ? `<div style="font-family:Helvetica,Arial,sans-serif; font-size:13px; color:#B9CCE0; margin-top:6px;">${esc(eventDate)}</div>` : ""}
    </td>
  </tr>
  <tr>
    <td class="atlas-px" style="padding:32px 40px 8px; font-family:Helvetica,Arial,sans-serif;">
      <p style="margin:0 0 16px; font-size:15px; line-height:1.65; color:#2A2E33;">Hey${organizerName ? ` ${esc(organizerName)}` : ""},</p>
      <p style="margin:0 0 20px; font-size:15px; line-height:1.65; color:#2A2E33;"><b>${esc(sale.buyer)}</b> just bought ${n} ${n === 1 ? "ticket" : "tickets"} through ${via}.</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #E4E4DE; border-bottom:1px solid #E4E4DE;">
        ${row("Tickets", String(n))}
        ${row("Players", players)}
        ${row("Paid", money(sale.amountCents))}
        ${sale.discountCode ? row("Discount code", esc(sale.discountCode)) : ""}
        ${typeof soldCount === "number" ? row("Sold so far", String(soldCount)) : ""}
      </table>
      <p style="margin:24px 0 0; text-align:center;"><a href="${esc(majorUrl)}" style="display:inline-block; padding:13px 26px; border-radius:10px; background:#002C48; color:#FFFFFF; font-size:15px; font-weight:700; text-decoration:none;">Open your roster</a></p>
      <p style="margin:24px 0 0; font-size:12.5px; line-height:1.6; color:#686C72;">"Paid" is what the buyer was charged, including any Atlas fee they covered. Payouts are in your Stripe dashboard.</p>
    </td>
  </tr>
  <tr>
    <td style="padding:36px 40px 32px; text-align:center; font-family:Helvetica,Arial,sans-serif;">
      <div style="font-weight:700; font-size:13px; color:#002C48; letter-spacing:0.02em; margin-bottom:6px;">AIRSOFT ATLAS</div>
      <div style="font-size:11.5px; color:#9A9D9F; line-height:1.6;">You get this email for every ticket sold to your events on Atlas.<br><a href="https://airsoftatlas.app" style="color:#9A9D9F; text-decoration:underline;">airsoftatlas.app</a></div>
    </td>
  </tr>
</table>
</center>
</body>
</html>`;
  return { subject, html };
}
