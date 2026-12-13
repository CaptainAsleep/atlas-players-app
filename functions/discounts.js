// Discount codes at checkout (Phase B4, 2026-12-09). Pure logic, no
// Firebase imports: `node --test functions/discounts.test.mjs`. Mirrored by
// hand into the player app's src/lib/ticketCheckout.js (applyDiscount).
//
// Codes live at owners/{organizerUid}/discountCodes/{KEY} (Atlas Major →
// Settings → Manage Discount Codes). Decided 2026-12-08 (Michael):
//   - % or $ off the WHOLE order (tickets incl. role prices, and add-ons);
//     $ off is per order. Atlas's fee is worked out on the discounted prices.
//   - The discounted order never goes below $1.50 (no free orders).
//   - maxPerPlayer counts purchases per buyer account.
//   - A canceled booking (deleted, or turned into a voucher) gives the use back.

export const DISCOUNT_FLOOR_CENTS = 150;

export const discountKey = (code) => String(code || "").toUpperCase().replace(/ /g, "");

export function discountLabel(d) {
  if (d?.kind === "percent") return `${d.percentOff}% off the whole order`;
  const c = d?.amountOffCents || 0;
  return `${c % 100 === 0 ? `$${c / 100}` : `$${(c / 100).toFixed(2)}`} off the whole order`;
}

// Can this code be used on this event by this buyer right now? `today` is
// "YYYY-MM-DD" in the event's time zone; `playerUses` = this account's past
// purchases with the code. Returns { ok } or { ok: false, reason }.
export function checkCodeUsable(d, { eventId, today, playerUses = 0 }) {
  if (!d) return { ok: false, reason: "That code isn't recognized." };
  if (d.paused) return { ok: false, reason: "That code isn't active right now." };
  if (d.startsOn && today < d.startsOn) return { ok: false, reason: `That code starts on ${fmtDay(d.startsOn)}.` };
  if (d.endsOn && today > d.endsOn) return { ok: false, reason: "That code has expired." };
  if (Array.isArray(d.eventIds) && d.eventIds.length > 0 && !d.eventIds.includes(eventId)) return { ok: false, reason: "That code isn't for this event." };
  if (typeof d.maxUses === "number" && (d.uses || 0) >= d.maxUses) return { ok: false, reason: "That code has been used up." };
  const perPlayer = typeof d.maxPerPlayer === "number" ? d.maxPerPlayer : 1;
  if (playerUses >= perPlayer) return { ok: false, reason: perPlayer === 1 ? "You've already used that code." : `You've already used that code ${perPlayer} times.` };
  if (d.kind === "percent" ? !(d.percentOff >= 1 && d.percentOff <= 99) : !(d.amountOffCents >= 1)) return { ok: false, reason: "That code isn't recognized." };
  return { ok: true };
}

function fmtDay(ymd) {
  const [y, m, dd] = String(ymd).split("-").map(Number);
  if (!y || !m || !dd) return ymd;
  return new Date(Date.UTC(y, m - 1, dd)).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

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
