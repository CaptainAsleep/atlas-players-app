// Guest checkout (Phase C, 2026-12-10). Pure logic, no Firebase imports:
// `node --test functions/guest.test.mjs`. Plan:
// claude/atlas-phase-c-guest-checkout-plan.md; decisions in
// claude/atlas-guest-checkout-scope.md.
//
// A guest purchase: one buyer (pays; may or may not play) and up to 5
// tickets. Adult tickets each belong to their own email (their own Atlas
// account, made or found after payment); child tickets ride on a parent in
// the purchase (an adult ticket, or the buyer when the buyer isn't playing),
// like an app party booking. Each ticket has its own picks, add-ons and
// answers (the same shape as the app's per-ticket checkout).

import { childYouthStatus, blockedMessage } from "./youthRules.js";
import { computeStandardFee, cardProcessingCents } from "./fees.js";

export const GUEST_MAX_TICKETS = 5;
export const BUYER_KEY = "buyer";
const ADULT_AGE = 18;

export class GuestError extends Error {
  constructor(message) {
    super(message);
    this.name = "GuestError";
  }
}

export const normEmail = (e) => String(e || "").trim().toLowerCase();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const clean = (s, n) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);

export function phoneDigits(raw) {
  let d = String(raw || "").replace(/\D/g, "");
  if (d.length === 11 && d[0] === "1") d = d.slice(1);
  return d.length === 10 && d[0] !== "0" && d[0] !== "1" ? d : null;
}
export const formatPhone = (d) => (d ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : null);

// Whole years old on a date (plain YYYY-MM-DD strings, no time zones).
export function ageOn(dob, onDate) {
  const a = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob || "");
  const b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(onDate || "");
  if (!a || !b) return null;
  const [, y, m, d] = a.map(Number);
  const [, Y, M, D] = b.map(Number);
  if (y < 1900 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  let age = Y - y;
  if (M < m || (M === m && D < d)) age -= 1;
  return age >= 0 ? age : null;
}

function person(raw, label, { needEmail, needPhone }) {
  const firstName = clean(raw?.firstName, 40);
  const lastName = clean(raw?.lastName, 40);
  if (!firstName || !lastName) throw new GuestError(`${label}: enter a first and last name.`);
  const out = { firstName, lastName };
  if (needEmail) {
    const email = normEmail(raw?.email).slice(0, 254);
    if (!EMAIL_RE.test(email)) throw new GuestError(`${label}: enter a valid email address.`);
    out.email = email;
  }
  if (needPhone) {
    const phone = phoneDigits(raw?.phone);
    if (!phone) throw new GuestError(`${label}: enter a 10-digit phone number with area code.`);
    out.phone = phone;
  }
  return out;
}

// Reads and checks the guest request. ctx: { eventDate "YYYY-MM-DD",
// youth (readYouthRules), hasRules }. Returns { buyer, tickets, groups,
// acks }. Throws GuestError with a buyer-facing message.
export function readGuestRequest(data, ctx) {
  const buyer = person(data?.buyer, "Your details", { needEmail: true, needPhone: true });
  const list = data?.tickets;
  if (!Array.isArray(list) || list.length === 0) throw new GuestError("Add at least one ticket.");
  if (list.length > GUEST_MAX_TICKETS) throw new GuestError(`A purchase can include up to ${GUEST_MAX_TICKETS} tickets.`);
  const keys = new Set();
  const tickets = list.map((raw, i) => {
    const key = typeof raw?.key === "string" && /^t[1-9]$/.test(raw.key) ? raw.key : null;
    if (!key || keys.has(key)) throw new GuestError("Invalid ticket list.");
    keys.add(key);
    const kind = raw?.kind === "child" ? "child" : raw?.kind === "adult" ? "adult" : null;
    if (!kind) throw new GuestError("Invalid ticket list.");
    const label = `Ticket ${i + 1}`;
    const isBuyer = kind === "adult" && raw?.isBuyer === true;
    const who = isBuyer
      ? { firstName: buyer.firstName, lastName: buyer.lastName, email: buyer.email, phone: buyer.phone }
      : person(raw, label, { needEmail: kind === "adult", needPhone: kind === "adult" });
    const dob = String(raw?.dob || "");
    const age = ageOn(dob, ctx.eventDate);
    if (age === null) throw new GuestError(`${label}: enter a date of birth.`);
    if (kind === "adult" && age < ADULT_AGE) throw new GuestError(`${label}: ${who.firstName} is under 18 on the event date. A parent books under-18s as a child ticket.`);
    if (kind === "child" && age >= ADULT_AGE) throw new GuestError(`${label}: ${who.firstName} is 18 or older on the event date, so they need an adult ticket with their own email.`);
    const t = {
      key, kind, isBuyer, ...who, dob, age,
      parentKey: kind === "child" ? String(raw?.parentKey || "") : null,
      selections: raw?.selections && typeof raw.selections === "object" && !Array.isArray(raw.selections) ? raw.selections : {},
      addons: Array.isArray(raw?.addons) ? raw.addons : [],
      answers: raw?.answers && typeof raw.answers === "object" && !Array.isArray(raw.answers) ? raw.answers : {},
      label,
    };
    if (kind === "child") {
      const st = childYouthStatus(age, ctx.youth || {});
      if (st.blocked) throw new GuestError(`${label}: ${blockedMessage(who.firstName, ctx.youth || {})}`);
      t.needsGuardian = st.needsGuardian;
      t.fullFace = st.needsFullFace;
    }
    return t;
  });
  if (tickets.filter((t) => t.isBuyer).length > 1) throw new GuestError("Only one ticket can be yours.");
  // Every adult (the buyer included) is a different person with their own email.
  const emails = [buyer.email, ...tickets.filter((t) => t.kind === "adult" && !t.isBuyer).map((t) => t.email)];
  if (new Set(emails).size !== emails.length) {
    throw new GuestError("Each adult needs their own email address. If a ticket is yours, choose \"Me\" instead of entering your email again.");
  }
  const adultKeys = new Set(tickets.filter((t) => t.kind === "adult" && !t.isBuyer).map((t) => t.key));
  const buyerTicket = tickets.find((t) => t.isBuyer) || null;
  for (const t of tickets.filter((x) => x.kind === "child")) {
    if (t.parentKey === BUYER_KEY || (buyerTicket && t.parentKey === buyerTicket.key)) t.parentKey = BUYER_KEY;
    else if (!adultKeys.has(t.parentKey)) throw new GuestError(`${t.label}: pick which adult ${t.firstName} is coming with.`);
  }
  // Groups = one booking per adult account.
  const groups = [];
  const buyerKids = tickets.filter((t) => t.kind === "child" && t.parentKey === BUYER_KEY);
  if (buyerTicket || buyerKids.length) {
    groups.push({ id: BUYER_KEY, isBuyer: true, firstName: buyer.firstName, lastName: buyer.lastName, email: buyer.email, phone: buyer.phone, ownKey: buyerTicket?.key || null, childKeys: buyerKids.map((t) => t.key) });
  }
  for (const a of tickets.filter((t) => t.kind === "adult" && !t.isBuyer)) {
    groups.push({ id: a.key, isBuyer: false, firstName: a.firstName, lastName: a.lastName, email: a.email, phone: a.phone, ownKey: a.key, childKeys: tickets.filter((t) => t.kind === "child" && t.parentKey === a.key).map((t) => t.key) });
  }
  // Youth rules: a guardian-band child whose parent isn't playing needs the
  // "I'll be on site" tick; any full-face child needs the acknowledgement.
  const acks = { guardianOnSite: data?.guardianOnSite === true, fullFaceAck: data?.fullFaceAck === true };
  for (const g of groups) {
    const kids = g.childKeys.map((k) => tickets.find((t) => t.key === k));
    if (!g.ownKey && kids.some((k) => k.needsGuardian) && !acks.guardianOnSite) {
      const kid = kids.find((k) => k.needsGuardian);
      throw new GuestError(`${kid.firstName} needs their legal guardian on site. Tick "I'll be on site for the whole event".`);
    }
  }
  if (tickets.some((t) => t.fullFace) && !acks.fullFaceAck) throw new GuestError("Please confirm the full face protection requirement.");
  if (ctx.hasRules && data?.rulesAgreed !== true) throw new GuestError("Tick \"I have read and agree to the event rules\" to continue.");
  // Legal review 2026-12-13: the buyer agrees to the Terms of Use and Privacy
  // Policy (all sales final) on the page; keep the version they saw.
  if (data?.termsAgreed !== true) throw new GuestError("Tick \"I agree to the Atlas Terms of Use and Privacy Policy\" to continue.");
  const termsVersion = typeof data?.termsVersion === "string" && /^\d{4}-\d{2}-\d{2}$/.test(data.termsVersion) ? data.termsVersion : null;
  if (!termsVersion) throw new GuestError("This page is out of date. Reload it and try again.");
  acks.termsAgreed = true;
  acks.termsVersion = termsVersion;
  return { buyer, tickets, groups, acks };
}

// Splits one payment across the bookings it creates (one per adult), so each
// booking's amountPaidCents / bookingFeeCents / ticketsTotalCents add up to
// the session total. tickets: in purchase order, each { key, entryPriceCents,
// addonsCents }. Fees follow ticketFees: each ticket carries the fee on its
// own price; the last ticket carries it on its price + every add-on.
export function splitGuestMoney({ tickets, groups, feeModel, uncapped = true }) {
  const n = tickets.length;
  const rentals = tickets.reduce((s, t) => s + t.addonsCents, 0);
  const per = tickets.map((t, i) => {
    const base = i === n - 1 ? t.entryPriceCents + rentals : t.entryPriceCents;
    const fee = base > 0 ? computeStandardFee(base, uncapped) : 0;
    const processing = base > 0 ? cardProcessingCents(base, uncapped) : 0;
    const passed = feeModel === "pass_to_player" ? fee : feeModel === "split_processing" ? processing : 0;
    return { key: t.key, ticketCents: t.entryPriceCents, addonsCents: t.addonsCents, fee, passed };
  });
  const byKey = Object.fromEntries(per.map((p) => [p.key, p]));
  const out = {};
  for (const g of groups) {
    const keys = [g.ownKey, ...g.childKeys].filter(Boolean);
    const sum = (f) => keys.reduce((s, k) => s + byKey[k][f], 0);
    out[g.id] = {
      ticketsTotalCents: sum("ticketCents"),
      addonsCents: sum("addonsCents"),
      bookingFeeCents: sum("fee"),
      passedFeeCents: sum("passed"),
      amountPaidCents: sum("ticketCents") + sum("addonsCents") + sum("passed"),
    };
  }
  const totals = {
    bookingFeeCents: per.reduce((s, p) => s + p.fee, 0),
    passedFeeCents: per.reduce((s, p) => s + p.passed, 0),
    ticketsTotalCents: per.reduce((s, p) => s + p.ticketCents, 0),
    addonsCents: rentals,
  };
  totals.amountTotalCents = totals.ticketsTotalCents + totals.addonsCents + totals.passedFeeCents;
  return { groups: out, totals };
}

// Simple fixed-window rate limit. doc: { windowStart, count } | null.
export function nextRateCount(doc, nowMs, windowMs, max) {
  const fresh = !doc || nowMs - (doc.windowStart || 0) >= windowMs;
  const next = fresh ? { windowStart: nowMs, count: 1 } : { windowStart: doc.windowStart, count: (doc.count || 0) + 1 };
  return { ok: next.count <= max, next };
}

// "First L." until the player sets up their own profile.
export const placeholderCallsign = (firstName, lastName) => `${clean(firstName, 20)} ${clean(lastName, 1).toUpperCase()}.`.trim();

// --- Co-branded confirmation email (one per adult) ---------------------------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const p = (html) => `<p style="margin:0 0 14px;">${html}</p>`;
const money = (c) => `$${(c / 100).toFixed(2)}`;

// No links into the app: on iPhone a link opens Safari, not the installed
// Atlas, so the steps are spelled out (guest checkout scope §9).
export function renderGuestConfirmationEmail({ organizerName, logoUrl = null, eventTitle, eventDate = null, venue = null, recipientFirstName, buyerName = null, people = [], code = null, amountPaidCents = null, passwordLink = null, links = [], imported = false, sharedEmailName = null, waiversSigned = false, waiverLink = null, extraHtml = "" }) {
  const org = organizerName || "The organizer";
  // imported: a ticket bought on the organizer's old ticket page, moved onto
  // Atlas at cutover (scripts/import-realsim-black-mire.mjs). sharedEmailName:
  // the ticket holder, when the buyer used their own email for someone else's
  // ticket (we can't tell an adult from a child from the old list).
  const subject = imported ? `Your ${eventTitle} ticket is now on Atlas` : `You're in: ${eventTitle}`;
  const peopleRows = people.map((x) => `<li style="margin:0 0 6px;"><strong>${esc(x.name)}</strong>${x.kind === "child" ? " (child)" : ""}${x.picks ? ` · ${esc(x.picks)}` : ""}${x.addons ? ` · ${esc(x.addons)}` : ""}</li>`).join("");
  const codeLine = code ? p(`Check-in code: <strong style="font-family:'Courier New',monospace; letter-spacing:0.08em;">${esc(code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code)}</strong>`) : "";
  const steps = passwordLink
    ? p("<strong>Your Atlas account is ready.</strong> Three steps to get it on your phone:") +
      `<ol style="margin:0 0 14px; padding-left:20px;">
<li style="margin:0 0 8px;"><a href="${esc(passwordLink)}" style="color:#002C48; font-weight:700;">Set your password</a> (opens in your browser). Gmail address? You can use <strong>Continue with Google</strong> instead.</li>
<li style="margin:0 0 8px;"><strong>Add Atlas to your home screen.</strong> iPhone: open <strong>playerapp.airsoftatlas.app</strong> in Safari, tap Share, then <em>Add to Home Screen</em>. Android: open it in Chrome, tap the ⋮ menu, then <em>Install app</em>.</li>
<li style="margin:0 0 8px;"><strong>Open Atlas from your home screen</strong> and sign in with this email and your new password.</li>
</ol>`
    : p("<strong>Your ticket is in your Atlas account.</strong> Open Atlas from your home screen and you'll find it under Schedule → Reserved.");
  const linkRow = links.length ? p(links.map((l) => `<a href="${esc(l.url)}" style="color:#002C48;">${esc(l.label)}</a>`).join(" · ")) : "";
  const inner =
    p(`Hi ${esc(recipientFirstName || "there")},`) +
    (imported
      ? p(`${esc(org)} has moved ticketing for <strong>${esc(eventTitle)}</strong>${eventDate ? ` (${esc(eventDate)})` : ""}${venue ? ` at ${esc(venue)}` : ""} to Airsoft Atlas. The ticket you bought on their website is already here, with your team and role. There's nothing to pay.`)
      : p(`${buyerName ? `${esc(buyerName)} got you a ticket to` : "You're going to"} <strong>${esc(eventTitle)}</strong>${eventDate ? ` (${esc(eventDate)})` : ""}${venue ? ` at ${esc(venue)}` : ""}.`)) +
    (sharedEmailName
      ? p(`<strong>Is this ${esc(sharedEmailName)}'s own email?</strong> This ticket is for ${esc(sharedEmailName)}, and it was bought with this email. If ${esc(sharedEmailName)} is 18 or older and has their own email, reply with it and we'll move the ticket to them. If ${esc(sharedEmailName)} is under 18, reply and let us know, and we'll put the ticket on a child profile under your account. If this is ${esc(sharedEmailName)}'s email, there's nothing to do. Your reply goes to ${esc(org)}.`)
      : "") +
    (peopleRows ? `<ul style="margin:0 0 14px; padding-left:20px;">${peopleRows}</ul>` : "") +
    codeLine +
    (amountPaidCents != null && !buyerName ? p(`Paid: ${money(amountPaidCents)}`) : "") +
    // Organizer's message and attached orders (Majors, 2026-12-18).
    extraHtml +
    steps +
    (waiverLink
      ? p(`<strong>Sign your waivers</strong> (required to play). No password or app needed:`) +
        `<p style="margin:0 0 18px;"><a href="${esc(waiverLink)}" style="display:inline-block; padding:12px 22px; border-radius:10px; background:#002C48; color:#FFFFFF; font-weight:700; text-decoration:none;">Sign your waivers</a></p>` +
        p("In the app: check the packing list and get your check-in QR. Open Atlas before you head out; it works without signal once it's loaded.")
      : waiversSigned
      ? p("Your waivers were signed at checkout. In the app: check the packing list and get your check-in QR. Open Atlas before you head out; it works without signal once it's loaded.")
      : p("In the app: <strong>sign the event waiver</strong> (required to play), check the packing list, and get your check-in QR. Open Atlas before you head out; it works without signal once it's loaded.")) +
    linkRow +
    p(`<span style="color:#686C72; font-size:13px;">Questions about the event? Contact ${esc(org)}. Trouble with Atlas? Reply to this email.</span>`);
  return { subject, html: guestEmailFrame(org, logoUrl, inner) };
}

// The co-branded shell shared by the guest confirmation and reminders.
export function guestEmailFrame(org, logoUrl, inner) {
  const header = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
${logoUrl ? `<td width="64" style="padding-right:14px;"><img src="${esc(logoUrl)}" width="56" alt="${esc(org)}" style="display:block; max-width:56px; height:auto;"></td>` : ""}
<td style="font-family:Helvetica,Arial,sans-serif; color:#FFFFFF;"><div style="font-size:18px; font-weight:700;">${esc(org)}</div><div style="font-size:12px; opacity:0.8;">Tickets by Airsoft Atlas</div></td></tr></table>`;
  return `<!DOCTYPE html><html><body style="margin:0; padding:0; background:#F2F2ED;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F2F2ED;"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px; background:#FFFFFF; border-radius:14px;">
<tr><td style="background:#002C48; border-radius:14px 14px 0 0; padding:18px 28px;">${header}</td></tr>
<tr><td style="padding:28px 32px 32px; font-family:Helvetica,Arial,sans-serif; font-size:15px; line-height:1.65; color:#2A2E33;">${inner}</td></tr>
</table></td></tr></table></body></html>`;
}

// ---- Reminders (Phase C4, 2026-12-10; scope section 9) ----------------------
// Days are whole calendar days in the event's time zone ("YYYY-MM-DD").
export function dayNumber(ymd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ""));
  return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : null;
}

// Which reminder is due today, if any. Bought a week or more out: "+1 week"
// (skipped when it lands within 3 days of, or after, "1 week before") and
// "1 week before". Bought less than a week out: one "2 days before", only if
// bought more than 3 days out. A missed day catches up, never past the event,
// and a later reminder replaces an earlier one that hadn't gone out yet.
// sent: { after1w?, before1w?, final2d? } truthy when already sent.
export function guestReminderDue({ purchaseDay, eventDay, today, sent = {} }) {
  if (purchaseDay == null || eventDay == null || today == null || today >= eventDay) return null;
  const lead = eventDay - purchaseDay;
  if (lead >= 7) {
    const before = eventDay - 7;
    const after = purchaseDay + 7;
    if (today >= before) return sent.before1w ? null : "before1w";
    if (after < before - 3 && today >= after && !sent.after1w) return "after1w";
    return null;
  }
  if (lead > 3 && today >= eventDay - 2 && !sent.final2d) return "final2d";
  return null;
}

// todo: { setUp (never signed in), waiver, answers } booleans.
export function renderGuestReminderEmail({ organizerName, logoUrl = null, eventTitle, eventDate = null, recipientFirstName, todo = {}, passwordLink = null, kind = "after1w", waiverLink = null }) {
  const org = organizerName || "The organizer";
  const soon = kind === "before1w" ? "next week" : kind === "final2d" ? "in 2 days" : null;
  const subject = `Finish setting up for ${eventTitle}`;
  const items = [];
  if (todo.setUp) {
    items.push(passwordLink
      ? `<a href="${esc(passwordLink)}" style="color:#002C48; font-weight:700;">Set your password</a> (opens in your browser; this link is new, the old one has expired). Gmail address? You can use <strong>Continue with Google</strong> instead.`
      : "<strong>Sign in to Atlas</strong> with this email.");
    items.push("<strong>Add Atlas to your home screen.</strong> iPhone: open <strong>playerapp.airsoftatlas.app</strong> in Safari, tap Share, then <em>Add to Home Screen</em>. Android: open it in Chrome, tap the ⋮ menu, then <em>Install app</em>.");
    items.push("<strong>Open Atlas from your home screen</strong> and sign in with this email.");
  }
  if (todo.waiver) items.push(waiverLink
    ? `<a href="${esc(waiverLink)}" style="color:#002C48; font-weight:700;">Sign your waivers</a> (required to play; no password or app needed).`
    : "<strong>Sign the event waiver</strong> (required to play). Open the event in Atlas: Schedule → Reserved.");
  if (todo.answers) items.push("<strong>Answer the organizer's missing questions</strong> on your ticket in Atlas: Schedule → Reserved.");
  const inner =
    p(`Hi ${esc(recipientFirstName || "there")},`) +
    p(`${soon ? `<strong>${esc(eventTitle)}</strong> is ${soon}` : `You have a ticket to <strong>${esc(eventTitle)}</strong>`}${eventDate ? ` (${esc(eventDate)})` : ""}. A few things are still left to do:`) +
    `<ol style="margin:0 0 14px; padding-left:20px;">${items.map((x) => `<li style="margin:0 0 8px;">${x}</li>`).join("")}</ol>` +
    p("Open Atlas before you head out; it works without signal once it's loaded.") +
    p(`<span style="color:#686C72; font-size:13px;">Questions about the event? Contact ${esc(org)}. Trouble with Atlas? Reply to this email.</span>`);
  return { subject, html: guestEmailFrame(org, logoUrl, inner) };
}

// ---- Account profile from the guest form (2026-12-10) -----------------------
// What to write so the buyer's typed details carry into their Atlas account.
// New account (no users doc): the full starting profile, same shape the app's
// createPlayerDocs writes, plus real name and phone; onboarding and terms
// still run at first sign-in, with name prefilled. Existing account: only
// blank name/phone fields are filled; nothing the player set is changed.
// pubExists: whether publicProfiles/{uid} exists (never overwritten).
export function accountProfileWrites(existingUser, pubExists, { email, firstName, lastName, phone, callsign, now }) {
  const fn = clean(firstName, 40), ln = clean(lastName, 40);
  if (!existingUser) {
    return {
      user: { email, callsign, firstName: fn, lastName: ln, ...(phone ? { phone } : {}), createdAt: now, completedOnboarding: false, createdBy: "guestCheckout" },
      pub: pubExists ? null : { callsign, avatarUrl: null, featuredPatch: null, teamId: null, teamName: null, createdAt: now, verified: false, referralCount: 0 },
    };
  }
  const patch = {};
  if (!existingUser.firstName && fn) patch.firstName = fn;
  if (!existingUser.lastName && ln) patch.lastName = ln;
  if (!existingUser.phone && phone) patch.phone = phone;
  return { user: Object.keys(patch).length ? patch : null, pub: null };
}

// ---------------------------------------------------------------------------
// Waivers on the guest page (2026-12-18, Michael; plan:
// claude/atlas-guest-checkout-waivers-plan.md). The BUYER signs the venue
// waiver (when the event has one), then the event waiver, on behalf of
// everyone on the order, other adults included (Michael's decision: it
// counts as their signature). A buyer who isn't playing but brings children
// also ticks the "I'm not playing" acknowledgement. The typed name must be
// the buyer's own first + last name. Versions must be the event's current
// ones, so nobody is recorded as agreeing to text they never saw.
// MIRROR of src/hooks/useWaiverSignature.js versions:
export const GUARDIAN_NOTICE_VERSION = "2026-10-draft-1";
export const GUARDIAN_ABSENT_NOTICE_VERSION = "2026-11-28";

export const nameKey = (s) => String(s || "").normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();

// -> { required, event?, venue?, absentAck } or throws GuestError.
// required:false when the page didn't send waiversOnPage (an older page
// still open during the deploy); nothing is recorded then.
export function readGuestSignatures(data, { waiver = null, venueWaiver = null, buyer, groups }) {
  if (data?.waiversOnPage !== true) return { required: false };
  const s = data?.signatures && typeof data.signatures === "object" ? data.signatures : {};
  const want = `${buyer.firstName} ${buyer.lastName}`;
  // A buyer with no ticket and no children on the order signs nothing; the
  // other adults sign from their email links.
  if (!groups.some((g) => g.isBuyer)) return { required: true, absentAck: false };
  const one = (kind, w, label) => {
    if (!w) return null;
    const got = s[kind];
    if (!got || typeof got !== "object") throw new GuestError(`Sign the ${label} to continue.`);
    if ((got.version ?? null) !== (w.version ?? null)) throw new GuestError("The waiver changed since this page loaded. Reload the page and sign again.");
    if (nameKey(got.signedName) !== nameKey(want)) throw new GuestError(`Type your full name (${want}) to sign the ${label}.`);
    return { signedName: clean(got.signedName, 80), version: w.version ?? null };
  };
  const venueOut = one("venue", venueWaiver, "venue waiver");
  const eventOut = one("event", waiver, "event waiver");
  const absentNeeded = groups.some((g) => g.isBuyer && !g.ownKey && g.childKeys.length > 0);
  if (absentNeeded && s.absentAck !== true) throw new GuestError("Tick the \"I'm not playing\" acknowledgement for your children to continue.");
  return { required: true, ...(venueOut ? { venue: venueOut } : {}), ...(eventOut ? { event: eventOut } : {}), absentAck: absentNeeded };
}

// The waiverSignatures docs one group's booking gets, given its uid and
// child-profile ids. Same shapes and ids as the app writes
// (hooks/useWaiverSignature.js), plus where and by whom it was signed.
// -> [{ id, data }]
export function guestSignatureDocs({ sigs, uid, eventId, hostOwnerId, fieldId = null, venueName = null, isBuyerGroup, ownName = null, kids = [], signedAt, ip = null, userAgent = null, buyerName }) {
  // 2026-12-18 (Michael, later the same day): the buyer signs only for
  // themselves and their own children. Every other adult signs their own
  // waivers from the link in their confirmation email (waiverLinkDocs).
  if (!sigs?.required || !isBuyerGroup) return [];
  const base = {
    uid, eventId, fieldId: fieldId ?? null, ...(hostOwnerId ? { hostOwnerId } : {}),
    signedAt, source: "guest", signedVia: "guest_page", signedIp: ip, signedUserAgent: userAgent,
  };
  // Another adult's docs: the buyer signed for them. signedName stays that
  // adult's own name (rosters, check-in and the CSV show signedName as the
  // player's name); signedBy records who actually signed.
  const holderName = isBuyerGroup ? null : ownName;
  const forOther = !isBuyerGroup ? { signedByBuyer: true, signedBy: buyerName } : {};
  const out = [];
  const kinds = [...(sigs.venue ? [["venue", sigs.venue]] : []), ...(sigs.event ? [["event", sigs.event]] : [])];
  for (const [kind, s] of kinds) {
    const venue = kind === "venue";
    const extra = venue ? { waiverKind: "venue", venueName: venueName || null } : {};
    if (ownName) {
      out.push({ id: venue ? `${uid}_${eventId}_venue` : `${uid}_${eventId}`, data: { ...base, ...extra, ...forOther, signedName: holderName || s.signedName || buyerName, waiverVersion: s.version } });
    }
    for (const k of kids) {
      out.push({
        id: venue ? `${uid}_${eventId}_${k.id}_venue` : `${uid}_${eventId}_${k.id}`,
        data: { ...base, ...extra, ...forOther, dependentId: k.id, dependentName: k.fullName, signedName: holderName || s.signedName || buyerName, waiverVersion: s.version, guardianNoticeVersion: GUARDIAN_NOTICE_VERSION },
      });
    }
  }
  if (sigs.absentAck && isBuyerGroup && !ownName) {
    for (const k of kids) {
      out.push({
        id: `${uid}_${eventId}_${k.id}_absent`,
        data: { ...base, dependentId: k.id, dependentName: k.fullName, guardianAbsent: true, signedName: buyerName, guardianAbsentNoticeVersion: GUARDIAN_ABSENT_NOTICE_VERSION },
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Waiver links (2026-12-18): each other adult on a guest order gets a private
// link (in their confirmation email and reminders) to a sign-in-free page
// where they sign both waivers for themselves and their children.
export const waiverLinkUrl = (token) => `https://playerapp.airsoftatlas.app/sign/?t=${encodeURIComponent(token)}`;
export const isWaiverToken = (t) => typeof t === "string" && /^[A-Za-z0-9_-]{24,64}$/.test(t);

// The waiver steps an event asks for, venue first (decision F).
export function waiverStepsFor({ waiver = null, venueWaiver = null, venueName = null }) {
  return [
    ...(venueWaiver ? [{ kind: "venue", title: `Venue Waiver${venueWaiver.venueName || venueName ? ` · ${venueWaiver.venueName || venueName}` : ""}`, text: String(venueWaiver.text || ""), version: venueWaiver.version ?? null }] : []),
    ...(waiver ? [{ kind: "event", title: "Event Waiver", text: String(waiver.text || ""), version: waiver.version ?? null }] : []),
  ];
}

// Signature doc ids one link covers, per kind.
export function waiverLinkSigIds({ uid, eventId, kind, kids = [] }) {
  const venue = kind === "venue";
  return [
    venue ? `${uid}_${eventId}_venue` : `${uid}_${eventId}`,
    ...kids.map((k) => (venue ? `${uid}_${eventId}_${k.id}_venue` : `${uid}_${eventId}_${k.id}`)),
  ];
}

// The docs to write when the link's adult signs one waiver. Same ids and
// fields as the app (hooks/useWaiverSignature.js).
export function waiverLinkDocs({ link, kind, signedName, version, hostOwnerId, fieldId = null, venueName = null, signedAt, ip = null, userAgent = null }) {
  const venue = kind === "venue";
  const base = {
    uid: link.uid, eventId: link.eventId, fieldId: fieldId ?? null, ...(hostOwnerId ? { hostOwnerId } : {}),
    ...(venue ? { waiverKind: "venue", venueName: venueName || null } : {}),
    signedName, waiverVersion: version ?? null, signedAt,
    source: "guest", signedVia: "email_link", signedIp: ip, signedUserAgent: userAgent,
  };
  const ids = waiverLinkSigIds({ uid: link.uid, eventId: link.eventId, kind, kids: link.kids || [] });
  return ids.map((id, i) => (i === 0
    ? { id, data: base }
    : { id, data: { ...base, dependentId: link.kids[i - 1].id, dependentName: link.kids[i - 1].fullName, guardianNoticeVersion: GUARDIAN_NOTICE_VERSION } }));
}

// Checks one signing request against the link. Throws GuestError.
export function readWaiverLinkSign(data, { link, steps }) {
  const kind = data?.kind === "venue" ? "venue" : data?.kind === "event" ? "event" : null;
  const step = steps.find((s) => s.kind === kind);
  if (!step) throw new GuestError("This event doesn't have that waiver.");
  if ((data?.version ?? null) !== step.version) throw new GuestError("The waiver changed since this page loaded. Reload the page and sign again.");
  if (nameKey(data?.signedName) !== nameKey(link.name)) throw new GuestError(`Type your full name (${link.name}) to sign.`);
  return { kind, version: step.version, signedName: clean(data.signedName, 80) };
}
