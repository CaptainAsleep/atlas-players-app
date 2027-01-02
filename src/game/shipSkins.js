// Ship skins for Call Your Hits (2026-12-29). Every ship skin IS an Atlas
// skin: same id, same price, same ownership doc (users/{uid}/skins). One
// purchase covers the app look and the ship. The art comes from the same
// tokens and images as the app look (theme.js / SkinTexture.jsx), so a new
// drop shows up on the ship without any work here.
import { resolveLook } from "../theme";
import { SKIN_IMAGES, camoBlobs, fieldCamoSvg } from "../SkinTexture";
import { SKINS, skinById, isOnSale, bundleOffer, fmtSkinPrice } from "../skins.js";

export const FREE_SHIP = { id: "white", name: "Atlas White", color: "#F4F1E8", trim: "#F4F1E8" };

// Edge color of the hull: light, so a camo ship still reads against the field.
const TRIM = {
  ridgeline: "#EFE6CC", "ridgeline-black": "#C7CDD0", m81: "#E9E3CC", gunmetal: "#DFE6EA", neon: "#4FF2FF",
  "black-ice": "#B9E8FB", "midnight-camo": "#A9BCEB", "forest-bronze": "#DDA765", "tokyo-night": "#FF9BEA", ucp: "#F0EEE4", "black-mire": "#BACD62",
};

// On sale now, or already owned (a finished drop or a ticket perk).
export function shipSkins(ownedIds, nowMs = Date.now()) {
  const owned = new Set(ownedIds || []);
  return [FREE_SHIP, ...SKINS.filter((s) => owned.has(s.id) || isOnSale(s, nowMs)).map((s) => ({
    id: s.id,
    name: s.name,
    price: s.priceCents ? fmtSkinPrice(s.priceCents) : "",
    trim: TRIM[s.id] || resolveLook(s.id).T.accent,
    glow: s.id === "neon",
  }))];
}

// The set price for the collection this skin is in, if one is on offer.
export function shipSetOffer(id, ownedIds) {
  const collection = skinById(id)?.collection;
  const offer = collection ? bundleOffer(ownedIds, Date.now(), collection) : null;
  if (!offer) return null;
  return { collection, label: offer.complete ? `Get all ${offer.skinIds.length}` : `Get the other ${offer.skinIds.length}`, price: fmtSkinPrice(offer.priceCents) };
}

const N = 512;
const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

// Draws a skin onto a 512px canvas: a plain base color right away, then the
// finished art, calling onReady when it's worth uploading again.
export function drawShipSkin(id, onReady) {
  const { T } = resolveLook(id);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = N;
  const x = canvas.getContext("2d");
  x.fillStyle = T.camo?.base || T.panelAlt;
  x.fillRect(0, 0, N, N);
  const cover = (img) => {
    const w = img.naturalWidth || N;
    const h = img.naturalHeight || N;
    const s = Math.min(w, h);
    x.drawImage(img, (w - s) / 2, (h - s) / 2, s, s, 0, 0, N, N);
    onReady();
  };
  const late = (src) => { loadImage(src).then(cover).catch((err) => console.warn("ship skin art:", id, err?.message || err)); };
  if (T.texture === "image") late(SKIN_IMAGES[T.textureImage].hero);
  else if (T.texture === "camo" && T.camo.style === "field") late(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(fieldCamoSvg(T.camo, 340, 340))}`);
  else if (T.texture === "camo") {
    x.save();
    x.scale(N / 340, N / 340);
    for (const b of camoBlobs(T.camo, 340, 340)) { x.fillStyle = b.fill; x.fill(new Path2D(b.d)); }
    x.restore();
  } else if (T.texture === "brushed") {
    x.fillStyle = "#87919B";
    x.fillRect(0, 0, N, N);
    for (let y = 0; y < N; y += 2) {
      x.fillStyle = Math.random() > 0.5 ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.12)";
      x.fillRect(0, y, N, 1 + Math.random());
    }
  } else if (T.texture === "grid") {
    x.fillStyle = "#1A0F2E";
    x.fillRect(0, 0, N, N);
    x.strokeStyle = "#FF3DDB";
    x.lineWidth = 7;
    for (let i = 32; i < N; i += 64) {
      x.beginPath();
      x.moveTo(i, 0); x.lineTo(i, N); x.moveTo(0, i); x.lineTo(N, i);
      x.stroke();
    }
  }
  return canvas;
}
