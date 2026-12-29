// Event + organizer links shown to players (event page and guest checkout).
// Organizer links (ev.hostLinks, from the organizer's Settings) + this
// event's own links (ev.links). Each is { discord, website, facebook,
// instagram, youtube, custom: [{ label, url }], order? }; links.other is the
// pre-2026-12-08 single custom link.
// Link order (2026-12-18): links.order lists every saved link, e.g.
// ["website", "custom:0", "discord"], set by the reorder arrows in Atlas
// Major (MIRROR of linksToForm there). With an order on either side, the
// event's own links come first in their order, then the organizer's links in
// theirs; a kind the event set (e.g. Website) replaces the organizer's.
// With no order anywhere, the original layout is kept exactly.
export const LINK_LABELS = { discord: "Discord", website: "Website", facebook: "Facebook", instagram: "Instagram", youtube: "YouTube" };
const isUrl = (u) => typeof u === "string" && /^https?:\/\//i.test(u);
const customOf = (l) => [...(l.other?.url ? [l.other] : []), ...(Array.isArray(l.custom) ? l.custom : [])];

// One side's links, in its saved order (or the default order).
export function orderedLinks(links) {
  const l = links && typeof links === "object" ? links : {};
  const custom = customOf(l);
  const offset = l.other?.url ? 1 : 0;
  const out = [];
  const usedFixed = new Set();
  const usedCustom = new Set();
  const pushFixed = (k) => { if (usedFixed.has(k) || !isUrl(l[k])) return; usedFixed.add(k); out.push({ kind: k, label: LINK_LABELS[k], url: l[k] }); };
  const pushCustom = (i) => { if (usedCustom.has(i) || !custom[i] || !isUrl(custom[i].url)) return; usedCustom.add(i); out.push({ kind: "custom", label: String(custom[i].label || "Link").slice(0, 30), url: custom[i].url }); };
  if (Array.isArray(l.order)) {
    for (const tok of l.order) {
      if (typeof tok !== "string") continue;
      const m = /^custom:(\d+)$/.exec(tok);
      if (m) pushCustom(Number(m[1]) + offset);
      else if (LINK_LABELS[tok]) pushFixed(tok);
    }
  }
  Object.keys(LINK_LABELS).forEach(pushFixed);
  custom.forEach((_, i) => pushCustom(i));
  return out;
}

export function eventLinkList(ev) {
  const host = ev?.hostLinks && typeof ev.hostLinks === "object" ? ev.hostLinks : {};
  const own = ev?.links && typeof ev.links === "object" ? ev.links : {};
  const out = [];
  const seen = new Set();
  const push = (label, url) => { if (!isUrl(url) || seen.has(url)) return; seen.add(url); out.push({ label, url }); };
  if (!Array.isArray(host.order) && !Array.isArray(own.order)) {
    for (const key of Object.keys(LINK_LABELS)) push(LINK_LABELS[key], isUrl(own[key]) ? own[key] : host[key]);
    for (const l of [host, own]) customOf(l).forEach((x) => push(String(x?.label || "Link").slice(0, 30), x?.url));
    return out;
  }
  const ownList = orderedLinks(own);
  const ownKinds = new Set(ownList.filter((x) => x.kind !== "custom").map((x) => x.kind));
  ownList.forEach((x) => push(x.label, x.url));
  orderedLinks(host).forEach((x) => { if (x.kind === "custom" || !ownKinds.has(x.kind)) push(x.label, x.url); });
  return out;
}
