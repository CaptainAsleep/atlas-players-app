// Per-ticket checkout (Phase B, 2026-12-08). Pure logic, no Firebase
// imports: `node --test functions/tickets.test.mjs`.
//
// A purchase is a list of tickets (the booker "self" and/or their child
// profiles), each with its own team/role picks, add-ons and answers, so
// tickets in one purchase can have different prices. Everything here
// generalizes today's single-price math so that, when every ticket has the
// same price, the numbers are exactly what computeBookingFeeCents /
// passedFeeCents produce today.

import { computeStandardFee, cardProcessingCents } from "./fees.js";
import { maxPerPersonOf, MAX_QTY_PER_ITEM } from "./rentalInventory.js";

export const MAX_TICKETS = 5;
export const SELF_KEY = "self";

export class TicketError extends Error {
  constructor(message) {
    super(message);
    this.name = "TicketError";
  }
}

// The request's `attendees` list -> [{ key, selections, addons, answers }].
// null when the client didn't send one (an older app).
export function readTicketRequest(data) {
  const list = data?.attendees;
  if (list === undefined || list === null) return null;
  if (!Array.isArray(list) || list.length === 0) throw new TicketError("Pick at least one person to book for.");
  if (list.length > MAX_TICKETS) throw new TicketError(`A booking can include up to ${MAX_TICKETS} tickets.`);
  const seen = new Set();
  return list.map((t) => {
    const key = typeof t?.key === "string" ? t.key : "";
    if (!(key === SELF_KEY || /^[A-Za-z0-9_-]{1,64}$/.test(key)) || seen.has(key)) throw new TicketError("Invalid attendee list.");
    seen.add(key);
    const selections = t?.selections && typeof t.selections === "object" && !Array.isArray(t.selections) ? t.selections : {};
    const addons = Array.isArray(t?.addons) ? t.addons : [];
    const answers = t?.answers && typeof t.answers === "object" && !Array.isArray(t.answers) ? t.answers : {};
    return { key, selections, addons, answers };
  });
}

// Who the tickets are for, in the shape resolveAttendees takes.
export function attendeeShape(tickets) {
  const guardianPlaying = tickets.some((t) => t.key === SELF_KEY);
  return { guardianPlaying, dependentIds: tickets.filter((t) => t.key !== SELF_KEY).map((t) => t.key) };
}

// Role keys a ticket picked (choices carry roleKey on Major role groups).
export function roleKeysOf(groups, selections) {
  const keys = [];
  for (const s of selections || []) {
    const g = (groups || []).find((x) => x.id === s.groupId);
    const c = g?.choices?.find((x) => x.id === s.choiceId);
    if (g?.kind === "role" && c) keys.push(c.roleKey || c.id);
  }
  return keys;
}

// An add-on that's deliberately free (Atlas Major saves "Free" with 0).
// Older catalogs with a missing/zero price stay unavailable, as before.
export function isFreeAddon(item) {
  return item?.priceCents === 0 && String(item?.price || "").trim().toLowerCase() === "free";
}

function addonUsable(item) {
  return !!item && ((typeof item.priceCents === "number" && item.priceCents > 0) || isFreeAddon(item));
}

// Per-ticket add-ons. tickets: [{ key, roleKeys, addons:[{id,qty}] }].
// Returns { perTicket: { key: [{id,name,priceCents,qty}] }, combined:
// [{id,name,priceCents,qty}] (same shape as booking.selectedRentals),
// rentalsCents }. Throws TicketError on anything not allowed.
export function resolveTicketAddons(catalog, tickets) {
  const items = Array.isArray(catalog) ? catalog : [];
  const perTicket = {};
  const combined = new Map();
  for (const t of tickets) {
    const mine = new Map();
    for (const p of t.addons || []) {
      const id = typeof p?.id === "string" ? p.id : null;
      const qty = Number(p?.qty ?? 1);
      if (!id) throw new TicketError("An add-on is missing its id.");
      if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY_PER_ITEM) throw new TicketError("An add-on quantity isn't valid.");
      mine.set(id, (mine.get(id) || 0) + qty);
    }
    const list = [];
    for (const [id, qty] of mine) {
      const item = items.find((r) => r.id === id);
      if (!addonUsable(item)) throw new TicketError("One of the selected add-ons isn't available for this event anymore.");
      const allowed = Array.isArray(item.allowedRoleKeys) ? item.allowedRoleKeys : [];
      if (allowed.length && !allowed.some((k) => (t.roleKeys || []).includes(k))) {
        throw new TicketError(`${item.name} isn't available for that role.`);
      }
      if (qty > maxPerPersonOf(item)) throw new TicketError(`You can add at most ${maxPerPersonOf(item)} ${item.name} per person.`);
      const priceCents = isFreeAddon(item) ? 0 : item.priceCents;
      list.push({ id, name: item.name, priceCents, qty });
      const c = combined.get(id) || { id, name: item.name, priceCents, qty: 0 };
      c.qty += qty;
      combined.set(id, c);
    }
    perTicket[t.key] = list;
  }
  const combinedList = [...combined.values()];
  const rentalsCents = combinedList.reduce((s, r) => s + r.priceCents * r.qty, 0);
  return { perTicket, combined: combinedList, rentalsCents };
}

// Fees for tickets priced entries[0..n-1] (cents, ticket order) plus
// rentalsCents. Same rule as today: every ticket but the last carries the
// fee on its own price (none on a $0 ticket); the last carries the fee on
// its price + rentals. With equal prices this equals
// computeBookingFeeCents / passedFeeCents exactly.
export function ticketFees({ entries, rentalsCents = 0, uncapped = false }) {
  const n = entries.length;
  if (n === 0) throw new TicketError("No tickets.");
  const last = n - 1;
  // No fee on a $0 ticket, the last one included (a free last ticket with no
  // add-ons used to get $1.30; equal-price purchases never hit this).
  const perTicketFees = entries.map((e, i) => {
    const c = i === last ? e + rentalsCents : e;
    return c > 0 ? computeStandardFee(c, uncapped) : 0;
  });
  const processing = entries.map((e, i) => (i === last ? cardProcessingCents(e + rentalsCents, uncapped) : e > 0 ? cardProcessingCents(e, uncapped) : 0));
  return {
    perTicketFees,
    bookingFeeCents: perTicketFees.reduce((a, b) => a + b, 0),
    splitPassedCents: processing.reduce((a, b) => a + b, 0),
  };
}

// Stripe ticket lines. passFee: the fee rides on each ticket's line (as
// today). The last ticket gets its own line (it carries the rentals' share
// of the fee); the others are grouped by (unit price, label). $0 extra lines
// are dropped, as today. Returns [{ unitCents, quantity, label }].
export function ticketLineItems({ entries, labels, perTicketFees, passFee }) {
  const n = entries.length;
  const unit = (i) => entries[i] + (passFee ? perTicketFees[i] : 0);
  const grouped = new Map();
  for (let i = 0; i < n - 1; i++) {
    const u = unit(i);
    if (u <= 0) continue;
    const k = `${u}|${labels[i] || ""}`;
    const g = grouped.get(k) || { unitCents: u, quantity: 0, label: labels[i] || "" };
    g.quantity += 1;
    grouped.set(k, g);
  }
  const lines = [...grouped.values()];
  // A $0 last ticket (free role, no add-ons) isn't a Stripe line when other
  // lines carry the charge; Stripe needs at least one line, so a lone one stays.
  if (unit(n - 1) > 0 || lines.length === 0) lines.push({ unitCents: unit(n - 1), quantity: 1, label: labels[n - 1] || "" });
  return lines;
}
