import test from "node:test";
import assert from "node:assert/strict";
import { SKINS, FREE_LOOKS, SkinError, skinById, isOnSale, isKnownLook, bundleOffer, normalizeSkinRequest, resolveSkinPurchase, skinKeyPart, skinMetadata, parseSkinMetadata, readSkinGrantState, writeSkinGrant, eventPerkSkin, bookingEarnsPerk, grantPerkSkin, BUNDLES } from "./skins.js";

const CORE = ["ridgeline", "ridgeline-black", "m81", "gunmetal", "neon"];

const WINTER = ["black-ice", "midnight-camo", "forest-bronze", "tokyo-night", "ucp"];
const MIRE_EVENT = "KnMEwjytfSxaeTl6QTyC";
const IN_DROP = Date.parse("2027-02-01T12:00:00Z");

test("catalog: core, winter and the event perk", () => {
  assert.deepEqual(SKINS.map((s) => s.id), [...CORE, ...WINTER, "black-mire"]);
  for (const s of SKINS) {
    assert.match(s.id, /^[a-z0-9-]{1,40}$/);
    if (!s.perkEventId) assert.equal(s.priceCents, 99);
  }
  assert.deepEqual(FREE_LOOKS, ["light", "dark"]);
});

test("display catalog in the player app matches the server's", async () => {
  const client = await import("../src/skins.js");
  assert.deepEqual(client.SKINS.map(({ swatch, ...s }) => s), SKINS);
  assert.deepEqual(client.BUNDLE_PRICE_BY_REMAINING, { 5: 399, 4: 299, 3: 199 });
  for (const id of Object.keys(BUNDLES)) {
    assert.equal(client.COLLECTIONS[id].name, BUNDLES[id]);
    assert.deepEqual(client.bundleOffer([], IN_DROP, id), bundleOffer([], IN_DROP, id));
  }
  for (const s of client.SKINS) assert.ok(client.COLLECTIONS[s.collection], s.collection);
});

test("winter drop runs Jan 1 through the end of Mar 1, Eastern", () => {
  for (const id of WINTER) {
    const on = (t) => isOnSale(skinById(id), Date.parse(t));
    assert.equal(on("2026-12-31T23:59:59-05:00"), false);
    assert.equal(on("2027-01-01T00:00:00-05:00"), true);
    assert.equal(on("2027-03-01T23:59:59-05:00"), true);
    assert.equal(on("2027-03-02T00:00:00-05:00"), false);
  }
});

test("The Originals stay on sale before, during and after a drop", () => {
  for (const t of ["2026-12-29T00:00:00Z", "2027-02-01T00:00:00Z", "2027-06-01T00:00:00Z", "2035-01-01T00:00:00Z"]) {
    for (const id of CORE) assert.equal(isOnSale(skinById(id), Date.parse(t)), true, `${id} ${t}`);
    assert.equal(bundleOffer([], Date.parse(t)).priceCents, 399);
  }
});

test("winter bundle is its own set and doesn't touch The Originals", () => {
  assert.deepEqual(bundleOffer([], IN_DROP, "winter"), { skinIds: WINTER, priceCents: 399, complete: true });
  assert.deepEqual(bundleOffer(CORE, IN_DROP, "winter").skinIds, WINTER);
  assert.deepEqual(bundleOffer(WINTER, IN_DROP).skinIds, CORE);
  assert.equal(bundleOffer(["ucp"], IN_DROP, "winter").priceCents, 299);
  assert.equal(bundleOffer([], Date.parse("2027-04-01T00:00:00Z"), "winter"), null);
  assert.equal(bundleOffer([], IN_DROP, "black-mire"), null);
  assert.equal(bundleOffer([], IN_DROP, "constructor"), null);
  const req = normalizeSkinRequest({ bundle: "winter" });
  assert.deepEqual(req, { bundle: true, collection: "winter", skinIds: [] });
  assert.equal(skinKeyPart(req), "skins:bundle:winter");
  const p = resolveSkinPurchase(req, ["neon"], IN_DROP);
  assert.equal(p.totalCents, 399);
  assert.equal(p.lineItems[0].name, "Atlas skin bundle: Winter Drop (5 skins)");
  assert.deepEqual(parseSkinMetadata(skinMetadata(req, p)), { skinIds: WINTER, via: "bundle", skinCents: 399 });
  assert.throws(() => resolveSkinPurchase(req, [], Date.parse("2026-12-30T00:00:00Z")), /isn't available/);
  assert.deepEqual(normalizeSkinRequest({ bundle: "core" }), { bundle: true, skinIds: [] });
  assert.throws(() => normalizeSkinRequest({ bundle: "nope" }), SkinError);
  assert.throws(() => normalizeSkinRequest({ bundle: "constructor" }), SkinError);
});

test("Black Mire can't be bought, at any time", () => {
  for (const t of ["2026-12-29T00:00:00Z", "2027-02-01T00:00:00Z", "2028-01-01T00:00:00Z"]) {
    assert.throws(() => resolveSkinPurchase({ bundle: false, skinIds: ["black-mire"] }, [], Date.parse(t)), /isn't available/);
  }
  assert.equal(isKnownLook("black-mire"), true);
});

test("perk skin: only its event, only paid tickets", () => {
  assert.equal(eventPerkSkin(MIRE_EVENT).id, "black-mire");
  for (const id of ["other", "", null, undefined]) assert.equal(eventPerkSkin(id), null);
  assert.equal(bookingEarnsPerk({ paid: true, source: "import" }), true);
  for (const b of [{ paid: false }, { paid: "true" }, {}, null, undefined]) assert.equal(bookingEarnsPerk(b), false);
});

test("grantPerkSkin writes once, never overwrites, passes real errors on", async () => {
  const store = {};
  const ref = (p) => ({
    collection: (c) => ({ doc: (d) => ref(`${p}/${c}/${d}`) }),
    create: async (v) => { if (p in store) throw Object.assign(new Error("exists"), { code: 6 }); store[p] = v; },
  });
  const db = { collection: (c) => ({ doc: (d) => ref(`${c}/${d}`) }) };
  const args = { uid: "u1", eventId: MIRE_EVENT, skinId: "black-mire", now: new Date(0) };
  assert.equal(await grantPerkSkin(db, args), true);
  assert.equal(await grantPerkSkin(db, { ...args, now: new Date(9) }), false);
  assert.deepEqual(store, { "users/u1/skins/black-mire": { acquiredAt: new Date(0), via: "event", eventId: MIRE_EVENT, sessionId: null } });
  const down = { collection: () => ({ doc: () => ({ collection: () => ({ doc: () => ({ create: async () => { throw Object.assign(new Error("down"), { code: 14 }); } }) }) }) }) };
  await assert.rejects(grantPerkSkin(down, args), /down/);
});

test("isOnSale honors sale windows; core skins are always on sale", () => {
  const drop = { id: "x", saleStart: "2026-12-01T05:00:00Z", saleEnd: "2027-01-01T05:00:00Z" };
  assert.equal(isOnSale(drop, Date.parse("2026-11-30T00:00:00Z")), false);
  assert.equal(isOnSale(drop, Date.parse("2026-12-15T00:00:00Z")), true);
  assert.equal(isOnSale(drop, Date.parse("2027-01-01T05:00:00Z")), false);
  assert.equal(isOnSale(skinById("neon")), true);
  assert.equal(isOnSale(null), false);
});

test("isKnownLook", () => {
  assert.equal(isKnownLook("light"), true);
  assert.equal(isKnownLook("dark"), true);
  assert.equal(isKnownLook("gunmetal"), true);
  assert.equal(isKnownLook("multicam"), false);
});

test("bundleOffer: $3.99 / $2.99 / $1.99, hidden at 2 or fewer left", () => {
  assert.deepEqual(bundleOffer([]), { skinIds: CORE, priceCents: 399, complete: true });
  assert.equal(bundleOffer(["gunmetal"]).priceCents, 299);
  assert.deepEqual(bundleOffer(["gunmetal"]).skinIds, ["ridgeline", "ridgeline-black", "m81", "neon"]);
  assert.equal(bundleOffer(["gunmetal", "neon"]).priceCents, 199);
  assert.equal(bundleOffer(["gunmetal", "neon", "m81"]), null);
  assert.equal(bundleOffer(CORE), null);
});

test("never pays more than $3.99 total for all five via singles-then-bundle", () => {
  for (let owned = 0; owned <= 2; owned++) {
    const offer = bundleOffer(CORE.slice(0, owned));
    assert.ok(owned * 99 + offer.priceCents <= 399, `owned ${owned}`);
  }
});

test("normalizeSkinRequest", () => {
  assert.equal(normalizeSkinRequest(null), null);
  assert.equal(normalizeSkinRequest(undefined), null);
  assert.equal(normalizeSkinRequest({ skinIds: [] }), null);
  assert.deepEqual(normalizeSkinRequest({ skinIds: ["neon", "m81", "neon"] }), { bundle: false, skinIds: ["m81", "neon"] });
  assert.deepEqual(normalizeSkinRequest({ bundle: true }), { bundle: true, skinIds: [] });
  assert.throws(() => normalizeSkinRequest({ bundle: true, skinIds: ["neon"] }), SkinError);
  assert.throws(() => normalizeSkinRequest({ skinIds: ["../users"] }), SkinError);
  assert.throws(() => normalizeSkinRequest({ skinIds: "neon" }), SkinError);
  assert.throws(() => normalizeSkinRequest([]), SkinError);
  assert.throws(() => normalizeSkinRequest({ skinIds: Array.from({ length: 11 }, (_, i) => `s${i}`) }), SkinError);
});

test("resolveSkinPurchase: singles", () => {
  const p = resolveSkinPurchase({ bundle: false, skinIds: ["m81", "neon"] }, []);
  assert.equal(p.via, "single");
  assert.deepEqual(p.grantIds, ["m81", "neon"]);
  assert.equal(p.totalCents, 198);
  assert.deepEqual(p.lineItems.map((l) => l.name), ["Atlas skin: M81 Woodland", "Atlas skin: Neon"]);
});

test("resolveSkinPurchase refuses owned, unknown, off-sale, empty", () => {
  assert.throws(() => resolveSkinPurchase({ bundle: false, skinIds: ["neon"] }, ["neon"]), /already own Neon/);
  assert.throws(() => resolveSkinPurchase({ bundle: false, skinIds: ["nope"] }, []), /doesn't exist/);
  assert.throws(() => resolveSkinPurchase(null, []), /Pick a skin/);
  const drop = { id: "frost", name: "Frost", collection: "winter", priceCents: 99, saleStart: "2026-12-01T00:00:00Z", saleEnd: "2027-01-01T00:00:00Z" };
  SKINS.push(drop);
  try {
    assert.throws(() => resolveSkinPurchase({ bundle: false, skinIds: ["frost"] }, [], Date.parse("2027-02-01T00:00:00Z")), /isn't available/);
    assert.equal(resolveSkinPurchase({ bundle: false, skinIds: ["frost"] }, [], Date.parse("2026-12-10T00:00:00Z")).totalCents, 99);
    // A drop skin never counts toward the Core bundle.
    assert.equal(bundleOffer([], Date.parse("2026-12-10T00:00:00Z")).skinIds.length, 5);
  } finally {
    SKINS.pop();
  }
});

test("resolveSkinPurchase: bundle prices off what's owned", () => {
  const full = resolveSkinPurchase({ bundle: true, skinIds: [] }, []);
  assert.equal(full.totalCents, 399);
  assert.equal(full.grantIds.length, 5);
  assert.equal(full.lineItems[0].name, "Atlas skin bundle: The Originals (5 skins)");
  const rest = resolveSkinPurchase({ bundle: true, skinIds: [] }, ["gunmetal"]);
  assert.equal(rest.totalCents, 299);
  assert.ok(!rest.grantIds.includes("gunmetal"));
  assert.throws(() => resolveSkinPurchase({ bundle: true, skinIds: [] }, ["gunmetal", "neon", "m81"]), /one at a time/);
});

test("key part and metadata round-trip", () => {
  assert.equal(skinKeyPart(null), "");
  assert.equal(skinKeyPart({ bundle: true, skinIds: [] }), "skins:bundle");
  assert.equal(skinKeyPart({ bundle: false, skinIds: ["m81", "neon"] }), "skins:m81,neon");
  const req = { bundle: false, skinIds: ["m81", "neon"] };
  const meta = skinMetadata(req, resolveSkinPurchase(req, []), "addon");
  assert.deepEqual(meta, { skinIds: "m81,neon", skinVia: "addon", skinCents: "198" });
  assert.deepEqual(parseSkinMetadata(meta), { skinIds: ["m81", "neon"], via: "addon", skinCents: 198 });
  assert.deepEqual(parseSkinMetadata({}), { skinIds: [], via: "single", skinCents: 0 });
  assert.deepEqual(parseSkinMetadata({ skinIds: "neon,../x,neon", skinVia: "evil", skinCents: "-5" }), { skinIds: ["neon"], via: "single", skinCents: 0 });
});

// In-memory stand-in for a Firestore transaction (the emulator suite covers the real thing).
function fakeDb(existing = {}) {
  const store = { ...existing };
  const ref = (path) => ({ path, collection: (c) => ({ doc: (d) => ref(`${path}/${c}/${d}`) }) });
  const db = { store, collection: (c) => ({ doc: (d) => ref(`${c}/${d}`) }) };
  const t = {
    get: async (r) => ({ exists: r.path in store }),
    set: (r, data) => { store[r.path] = data; },
  };
  return { db, t };
}

test("grant writes new skins + purchase record, skips owned, is idempotent", async () => {
  const { db, t } = fakeDb({ "users/u1/skins/neon": { via: "single" } });
  const args = { uid: "u1", sessionId: "cs_1", skinIds: ["m81", "neon"], via: "bundle", amountCents: 299, now: new Date(0) };
  const state = await readSkinGrantState(t, db, "u1", "cs_1", args.skinIds);
  assert.deepEqual(state, { purchaseExists: false, ownedAlready: ["neon"] });
  assert.deepEqual(writeSkinGrant(t, db, args, state).granted, ["m81"]);
  assert.equal(db.store["users/u1/skins/m81"].sessionId, "cs_1");
  assert.equal(db.store["users/u1/skins/neon"].via, "single");
  assert.equal(db.store["skinPurchases/cs_1"].amountCents, 299);
  const again = await readSkinGrantState(t, db, "u1", "cs_1", args.skinIds);
  assert.equal(again.purchaseExists, true);
  assert.deepEqual(writeSkinGrant(t, db, args, again).granted, []);
});
