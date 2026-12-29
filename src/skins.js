// Paid skins — the player app's display copy of the catalog (2026-11-09).
// The server copy in functions/skins.js is the only source of truth for
// price and availability; keep ids, names, prices and sale windows in
// sync with it (same arrangement as RANK_TABLES in cards.js /
// TradingCards.jsx). How each skin looks lives in theme.js (SKIN_THEMES).

export const FREE_LOOKS = [
  { id: "light", name: "Light", sub: "Built for sunlight" },
  { id: "dark", name: "Dark", sub: "Night Ops" },
];

const WINTER = { saleStart: "2027-01-01T05:00:00Z", saleEnd: "2027-03-02T05:00:00Z" };

// swatch = the small round preview chip (a CSS background).
export const SKINS = [
  { id: "ridgeline", name: "Ridgeline", collection: "core", priceCents: 99, swatch: "linear-gradient(135deg, #C4B48C 0%, #C4B48C 40%, #7A774A 40%, #7A774A 70%, #5B4A32 70%)" },
  { id: "ridgeline-black", name: "Ridgeline Black", collection: "core", priceCents: 99, swatch: "linear-gradient(135deg, #393C3F 0%, #393C3F 40%, #1B1D1E 40%, #1B1D1E 70%, #4A4E51 70%)" },
  { id: "m81", name: "M81 Woodland", collection: "core", priceCents: 99, swatch: "linear-gradient(135deg, #55663B 0%, #55663B 35%, #A3946B 35%, #A3946B 60%, #5D4631 60%, #5D4631 80%, #1E1E19 80%)" },
  { id: "gunmetal", name: "Gun Metal", collection: "core", priceCents: 99, swatch: "linear-gradient(160deg, #EEF1F4 0%, #8C96A1 45%, #2A2F36 100%)" },
  { id: "neon", name: "Neon", collection: "core", priceCents: 99, swatch: "linear-gradient(135deg, #FF3DDB 0%, #FF3DDB 48%, #19F0FF 52%, #19F0FF 100%)" },
  // Winter Drop (2026-12-28): Jan 1 through the end of Mar 1, 2027, Eastern.
  { id: "black-ice", name: "Black Ice", collection: "winter", priceCents: 99, ...WINTER, swatch: "linear-gradient(135deg, #1E2225 0%, #1E2225 36%, #435058 36%, #435058 58%, #9ADCF8 58%, #9ADCF8 70%, #2E3439 70%)" },
  { id: "midnight-camo", name: "Midnight Camo", collection: "winter", priceCents: 99, ...WINTER, swatch: "linear-gradient(135deg, #283759 0%, #283759 38%, #121A30 38%, #121A30 68%, #3C507F 68%, #3C507F 84%, #060912 84%)" },
  { id: "forest-bronze", name: "Forest & Bronze", collection: "winter", priceCents: 99, ...WINTER, swatch: "radial-gradient(circle at 62% 38%, #173023 0 16%, #DDA765 16% 24%, #173023 24% 42%, #DDA765 42% 50%, #173023 50% 72%, #DDA765 72% 80%, #173023 80%)" },
  { id: "tokyo-night", name: "Tokyo Night", collection: "winter", priceCents: 99, ...WINTER, swatch: "linear-gradient(180deg, #130F40 0%, #5B2A86 38%, #C724B1 70%, #FF7EE3 100%)" },
  { id: "ucp", name: "Universal Camo Pattern", collection: "winter", priceCents: 99, ...WINTER, swatch: "conic-gradient(#CFCAB8 0 25%, #A4A89E 0 50%, #717A6C 0 75%, #A4A89E 0)" },
  // Event perk, never sold: comes with a paid ticket to Operation Black Mire.
  { id: "black-mire", name: "Black Mire", collection: "black-mire", perkEventId: "KnMEwjytfSxaeTl6QTyC", swatch: "linear-gradient(180deg, #1C2F29 0%, #6F9384 48%, #B5C48C 60%, #0A1311 60%, #0A1311 78%, #BACD62 78%, #BACD62 86%, #0A1311 86%)" },
];

export const COLLECTIONS = {
  core: { name: "The Originals", kicker: "Core Collection", bundle: true },
  winter: { name: "Winter Drop", kicker: "Limited drop", bundle: true },
  "black-mire": { name: "Operation Black Mire", kicker: "Ticket perk" },
};

export const BUNDLE_PRICE_BY_REMAINING = { 5: 399, 4: 299, 3: 199 };

export const skinById = (id) => SKINS.find((s) => s.id === id) || null;
export const lookName = (id) => (FREE_LOOKS.find((l) => l.id === id) || skinById(id) || FREE_LOOKS[0]).name;
export const isPaidSkin = (id) => !!skinById(id);

export function isOnSale(skin, nowMs = Date.now()) {
  if (!skin || skin.perkEventId) return false;
  if (skin.saleStart && nowMs < Date.parse(skin.saleStart)) return false;
  if (skin.saleEnd && nowMs >= Date.parse(skin.saleEnd)) return false;
  return true;
}

// The skin that comes with a ticket to this event, or null.
export const eventPerkSkin = (eventId) => (eventId && SKINS.find((s) => s.perkEventId === eventId)) || null;

export function bundleOffer(ownedIds, nowMs = Date.now(), collection = "core") {
  if (!COLLECTIONS[collection]?.bundle) return null;
  const owned = new Set(ownedIds || []);
  const set = SKINS.filter((s) => s.collection === collection && isOnSale(s, nowMs));
  const remaining = set.filter((s) => !owned.has(s.id));
  const priceCents = BUNDLE_PRICE_BY_REMAINING[remaining.length];
  if (!priceCents) return null;
  return { skinIds: remaining.map((s) => s.id), priceCents, complete: remaining.length === set.length };
}

export const fmtSkinPrice = (cents) => `$${(cents / 100).toFixed(2)}`;
