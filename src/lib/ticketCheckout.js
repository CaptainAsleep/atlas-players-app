// Per-ticket checkout for Majors (Phase B2, 2026-12-09). Pure helpers, no
// React or Firebase, so they can be checked with plain node. The server
// (functions/tickets.js, functions/selections.js, functions/registration.js)
// is the real gate; these only drive what the checkout shows.
//
// In the app a Major booking is the signed-in player ("self") plus their own
// child profiles: one ticket each, each with its own team/role, add-ons and
// answers (Michael, 2026-12-09: never tickets for other adults in the app).

import { visibleQuestions, checkTicketAnswers, EMERGENCY_KEY, PAIRUP_KEY } from "./registration.js";

export const SELF_KEY = "self";

// ---- Teams & roles (per ticket) ------------------------------------------

// A group with showIf (a team's roles) only applies once that team is picked.
export function groupActive(g, picks) {
  return !g.showIf || !g.showIf.groupId || !g.showIf.choiceId || picks[g.showIf.groupId] === g.showIf.choiceId;
}

export function activeGroupsFor(groups, picks) {
  return groups.filter((g) => groupActive(g, picks));
}

// Drops picks for groups that stopped applying (team changed).
export function prunePicks(groups, picks) {
  const next = { ...picks };
  groups.forEach((g) => { if (!groupActive(g, next)) delete next[g.id]; });
  return next;
}

export function pickedChoice(g, picks) {
  return g.choices.find((c) => c.id === picks[g.id]) || null;
}

// Base price + this ticket's team/role prices (same as resolveEntryPrice).
export function ticketEntryCents(baseCents, groups, picks) {
  return baseCents + activeGroupsFor(groups, picks).reduce((s, g) => s + (pickedChoice(g, picks)?.priceCents || 0), 0);
}

// Role keys this ticket picked (role choices carry roleKey on Majors).
export function roleKeysFor(groups, picks) {
  return activeGroupsFor(groups, picks)
    .filter((g) => g.kind === "role")
    .map((g) => { const c = pickedChoice(g, picks); return c ? (c.roleKey || c.id) : null; })
    .filter(Boolean);
}

export function missingGroupsFor(groups, picks) {
  return activeGroupsFor(groups, picks).filter((g) => g.required && !pickedChoice(g, picks));
}

// "SKN · Rifleman" for collapsed tickets and Stripe-style summaries.
export function picksLabel(groups, picks) {
  return activeGroupsFor(groups, picks).map((g) => pickedChoice(g, picks)?.label).filter(Boolean).join(" · ");
}

// ---- Add-ons (per ticket) -------------------------------------------------

export function isFreeAddon(item) {
  return item?.priceCents === 0 && String(item?.price || "").trim().toLowerCase() === "free";
}

export function addonUsable(item) {
  return !!item && ((typeof item.priceCents === "number" && item.priceCents > 0) || isFreeAddon(item));
}

export function maxPerPerson(item) {
  const n = Number(item?.maxPerPerson);
  return Number.isInteger(n) && n >= 1 ? Math.min(n, 50) : 1;
}

// Is this add-on allowed for the ticket's role? (allowedRoleKeys empty = all)
export function addonAllowed(item, roleKeys) {
  const allowed = Array.isArray(item?.allowedRoleKeys) ? item.allowedRoleKeys : [];
  return allowed.length === 0 || allowed.some((k) => (roleKeys || []).includes(k));
}

// Drops add-ons the ticket can no longer have (role changed).
export function pruneAddons(catalog, roleKeys, addons) {
  const next = {};
  for (const [id, qty] of Object.entries(addons || {})) {
    const item = catalog.find((r) => r.id === id);
    if (addonUsable(item) && addonAllowed(item, roleKeys) && qty > 0) next[id] = Math.min(qty, maxPerPerson(item));
  }
  return next;
}

export function addonsCents(catalog, addons) {
  return Object.entries(addons || {}).reduce((s, [id, qty]) => {
    const item = catalog.find((r) => r.id === id);
    return s + (item && !isFreeAddon(item) ? item.priceCents * qty : 0);
  }, 0);
}

// ---- Fees -------------------------------------------------------------------
// The one place the player app does Atlas Fee math (legal review 2026-12-13:
// every screen that shows a price shows the all-in total, fee included).
// Mirrors functions/fees.js computeStandardFee / cardProcessingCents and
// functions/index.js computeBookingFeeCents: 3.5% + $1.30 per ticket, capped
// at $5 on field events, uncapped on Majors. Every ticket but the last
// carries the fee on its own price (none on $0), the last on its price +
// all add-ons. A fee change (such as the planned $1.50 minimum) is made here
// and in functions/fees.js, and every price on screen follows.

export const FIELD_FEE_CAP_CENTS = 500;
export function atlasFeeCents(c, uncapped = true) {
  const fee = Math.round(c * 0.035) + 130;
  return uncapped ? fee : Math.min(fee, FIELD_FEE_CAP_CENTS);
}
const cardFee = (c, uncapped) => (c > 0 ? Math.min(Math.round(c * 0.029) + 30, atlasFeeCents(c, uncapped)) : 0);

// What the PLAYER pays of the fee for one order. feeModel: "pass_to_player",
// "split_processing" (Majors) or anything else = absorbed by the host.
export function playerFeeCents({ feeModel, entries, rentalsCents, uncapped = true }) {
  if (!entries.length || (feeModel !== "pass_to_player" && feeModel !== "split_processing")) return 0;
  const part = feeModel === "split_processing" ? (c) => cardFee(c, uncapped) : (c) => (c > 0 ? atlasFeeCents(c, uncapped) : 0);
  const last = entries.length - 1;
  return entries.reduce((s, e, i) => s + (i === last ? (e + rentalsCents > 0 ? part(e + rentalsCents) : 0) : (e > 0 ? part(e) : 0)), 0);
}

// Who pays the fee on an event. Majors: the event's own feeModel (unset =
// absorb, as createBookingCheckout). Field events: the field's server-kept
// playerPaysFee mirror of the owner's choice (missing = passed, the
// server's default for owners who never chose).
export function eventFeeModel(ev, field) {
  if (ev?.isMajor) return ev.feeModel === "pass_to_player" || ev.feeModel === "split_processing" ? ev.feeModel : "absorb";
  return field?.playerPaysFee === false ? "absorb" : "pass_to_player";
}

// All-in price of `count` tickets at `entryCents` each plus `extrasCents`
// (rentals/add-ons) for an event, and the fee inside it.
export function allInCents(ev, field, { entryCents, count = 1, extrasCents = 0 }) {
  const feeCents = playerFeeCents({
    feeModel: eventFeeModel(ev, field),
    entries: Array.from({ length: Math.max(1, count) }, () => entryCents),
    rentalsCents: extrasCents,
    uncapped: !!ev?.isMajor,
  });
  return { totalCents: entryCents * Math.max(1, count) + extrasCents + feeCents, feeCents };
}

// ---- Questions (per ticket) -----------------------------------------------

// Questions "Same answers as" may copy: the organizer's own questions that
// don't depend on a role or add-on (directly or through a follow-up chain).
// Built-ins (emergency contact, pair-up) are never copied.
export function copyableQuestionIds(reg) {
  const all = [];
  for (const s of Array.isArray(reg?.sections) ? reg.sections : []) for (const q of s.questions || []) if (q?.id) all.push(q);
  const byId = Object.fromEntries(all.map((q) => [q.id, q]));
  const ok = (q, depth = 0) => {
    if (depth > 20) return false;
    const c = q.showIf;
    if (!c) return true;
    if (c.kind === "role" || c.kind === "addon") return false;
    if (c.kind === "answer") return !!byId[c.questionId] && ok(byId[c.questionId], depth + 1);
    return true;
  };
  return new Set(all.filter((q) => ok(q)).map((q) => q.id));
}

// The answers a ticket actually sends: its own, with the copyable ones taken
// from the buyer's ticket when "Same answers as" is on.
export function effectiveAnswers(reg, own, buyerAnswers, copying) {
  if (!copying) return own || {};
  const ids = copyableQuestionIds(reg);
  const out = {};
  for (const [k, v] of Object.entries(own || {})) if (!ids.has(k)) out[k] = v;
  for (const id of ids) if (buyerAnswers && buyerAnswers[id] !== undefined) out[id] = buyerAnswers[id];
  return out;
}

// What's showing and what's still needed on one ticket. An invalid value
// (bad phone, bad email) counts as needed, with the server's own message.
// app: false on the guest checkout page, which also asks "guest only" questions.
export function ticketQuestionState(reg, { roleKeys, addonIds, answers }, { app = true } = {}) {
  if (!reg || typeof reg !== "object") return { showing: [], missing: [], error: null };
  const showing = visibleQuestions(reg, { roleKeys, addonIds, answers, app });
  try {
    const { missing } = checkTicketAnswers(reg, { roleKeys, addonIds, answers, app });
    return { showing, missing, error: null };
  } catch (err) {
    return { showing, missing: [{ id: "_invalid", label: err.message, sectionTitle: "" }], error: err.message };
  }
}

export { EMERGENCY_KEY, PAIRUP_KEY };

// ---- After booking (Phase B3): mirrors functions/answers.js -------------

// Ticket keys on an event booking doc (events/{id}/bookings/{uid}).
export function bookingTicketKeys(booking, dependentIds = []) {
  if (Array.isArray(booking?.attendeePicks) && booking.attendeePicks.length > 0) {
    return booking.attendeePicks.map((p) => p?.key).filter((k) => typeof k === "string" && k);
  }
  const keys = booking?.guardianPlaying === false ? [] : [SELF_KEY];
  for (const id of dependentIds || []) if (typeof id === "string" && id && !keys.includes(id)) keys.push(id);
  return keys;
}

// One ticket's role keys and add-on ids from the booking.
export function ticketCtxFromBooking(booking, key, groups) {
  const pick = Array.isArray(booking?.attendeePicks) ? booking.attendeePicks.find((p) => p?.key === key) : null;
  const selections = pick ? pick.selections : booking?.selections;
  const roleKeys = [];
  for (const s of Array.isArray(selections) ? selections : []) {
    const g = (groups || []).find((x) => x.id === s?.groupId);
    const c = g?.choices?.find((x) => x.id === s?.choiceId);
    if (g?.kind === "role" && c) roleKeys.push(c.roleKey || c.id);
  }
  const addons = pick ? pick.addons : booking?.selectedRentals;
  return { roleKeys, addonIds: (Array.isArray(addons) ? addons : []).map((a) => a?.id).filter(Boolean) };
}

// Required answers still missing on a saved ticket.
export function missingForTicket(reg, ctx, answers) {
  try {
    return checkTicketAnswers(reg, { ...ctx, answers: answers || {}, app: true }).missing;
  } catch {
    return checkTicketAnswers(reg, { ...ctx, answers: {}, app: true }).missing;
  }
}

// "SKN · Rifleman" from a booking pick's selection snapshot.
export function pickLabel(booking, key) {
  const pick = Array.isArray(booking?.attendeePicks) ? booking.attendeePicks.find((p) => p?.key === key) : null;
  const sel = pick ? pick.selections : booking?.selections;
  return (Array.isArray(sel) ? sel : []).map((s) => s?.choiceLabel).filter(Boolean).join(" · ");
}

// ---- Discount codes (Phase B4): MIRROR of functions/discounts.js ----------
// applyDiscount below is copied as-is; keep the two in sync by hand. The
// server works out the real price; this shows the same total beforehand.
export const DISCOUNT_FLOOR_CENTS = 150;

// Applies a code to a purchase. entries: each ticket's price (cents);
// addons: [{ id, name, priceCents, qty }] (combined, priceCents per unit).
// Returns the discounted entries and add-ons (add-ons keep listPriceCents),
// and discountCents. Add-ons get the same share per unit, rounded down, so
// every unit of an add-on stays the same price; tickets take the rest. If
// tickets can't absorb those leftover cents (a $0 ticket with paid add-ons),
// the discount drops by those few cents.
export function applyDiscount({ entries, addons = [], code }) {
  const ticketsCents = entries.reduce((s, e) => s + e, 0);
  const addonsCents = addons.reduce((s, a) => s + a.priceCents * a.qty, 0);
  const subtotal = ticketsCents + addonsCents;
  const same = { entries: [...entries], addons: addons.map((a) => ({ ...a })), discountCents: 0, clamped: false };
  if (!code || subtotal <= DISCOUNT_FLOOR_CENTS) return { ...same, clamped: !!code && subtotal > 0 };
  const raw = code.kind === "percent" ? Math.round(subtotal * code.percentOff / 100) : code.amountOffCents;
  let want = Math.min(raw, subtotal - DISCOUNT_FLOOR_CENTS);
  const clamped = want < raw;
  if (want <= 0) return { ...same, clamped };
  const ratio = want / subtotal;
  const newAddons = addons.map((a) => {
    const off = Math.floor(a.priceCents * ratio);
    return { ...a, listPriceCents: a.priceCents, priceCents: a.priceCents - off };
  });
  const addonsOff = addons.reduce((s, a, i) => s + (a.priceCents - newAddons[i].priceCents) * a.qty, 0);
  let rest = want - addonsOff;
  if (rest > ticketsCents) { want -= rest - ticketsCents; rest = ticketsCents; }
  // Tickets: proportional, largest remainder, never below $0.
  const newEntries = [...entries];
  if (rest > 0 && ticketsCents > 0) {
    const shares = entries.map((e, i) => ({ i, exact: (e * rest) / ticketsCents }));
    let given = 0;
    shares.forEach((s) => { const f = Math.floor(s.exact); newEntries[s.i] = entries[s.i] - f; given += f; });
    shares.sort((a, b) => (b.exact - Math.floor(b.exact)) - (a.exact - Math.floor(a.exact)) || b.i - a.i);
    for (let k = 0; given < rest && k < shares.length; k++) {
      if (newEntries[shares[k].i] > 0) { newEntries[shares[k].i] -= 1; given += 1; }
    }
    want -= rest - given; // only if no ticket could take the last cent
  } else {
    want -= rest;
  }
  return { entries: newEntries, addons: newAddons, discountCents: want, clamped };
}
