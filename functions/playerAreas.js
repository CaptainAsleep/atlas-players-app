// Players' approximate home area (2026-12-02), saved when the player app's
// load-time location prompt is answered. Only a rounded point (1 decimal,
// about 7 miles) and the state are kept — never the precise position — in
// the server-only playerAreas/{uid} collection. Owners/organizers only get
// totals (by state, by distance band) through getAudienceAreas.
// Pure logic only; tests: `node --test functions/playerAreas.test.mjs`.

export const STATE_NAMES = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California",
  CO: "Colorado", CT: "Connecticut", DE: "Delaware", FL: "Florida", GA: "Georgia",
  HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa",
  KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland",
  MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri",
  MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey",
  NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio",
  OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina",
  SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont",
  VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
  DC: "District of Columbia",
};

export const DISTANCE_BANDS = [
  { id: "lt25", label: "Under 25 mi", max: 25 },
  { id: "25to50", label: "25–50 mi", max: 50 },
  { id: "50to100", label: "50–100 mi", max: 100 },
  { id: "100to250", label: "100–250 mi", max: 250 },
  { id: "250plus", label: "250+ mi", max: Infinity },
];

export function stateCode(v) {
  const s = String(v || "").trim();
  if (!s) return null;
  if (/^[A-Za-z]{2}$/.test(s) && STATE_NAMES[s.toUpperCase()]) return s.toUpperCase();
  const hit = Object.entries(STATE_NAMES).find(([, name]) => name.toLowerCase() === s.toLowerCase());
  return hit ? hit[0] : null;
}

export const roundCoord = (n) => Math.round(n * 10) / 10;

// Throws on anything that isn't a real coordinate pair. A state outside the
// US list is stored as null (the point still gives a distance).
export function normalizeArea(data) {
  const lat = Number(data?.lat);
  const lng = Number(data?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    throw new Error("That location doesn't look right.");
  }
  return { lat: roundCoord(lat), lng: roundCoord(lng), state: stateCode(data?.state) };
}

export function sameArea(a, b) {
  return !!a && !!b && a.lat === b.lat && a.lng === b.lng && (a.state || null) === (b.state || null);
}

export function distanceMiles(lat1, lng1, lat2, lng2) {
  const R = 3958.8;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function distanceBand(miles) {
  return DISTANCE_BANDS.find((b) => miles < b.max)?.id || "250plus";
}

const hasPoint = (p) => p && typeof p.lat === "number" && typeof p.lng === "number";

// attendance: [{ uid, eventPoint: {lat,lng}|null }] — one row per booking.
// areas: { [uid]: {lat,lng,state} }. States count distinct players;
// distance counts each booking (a player's trip to that event).
export function summarizeAreas(attendance, areas) {
  const players = new Set();
  const known = new Set();
  const byState = {};
  const distance = Object.fromEntries(DISTANCE_BANDS.map((b) => [b.id, 0]));
  let distanceKnown = 0;
  let distanceSum = 0;
  attendance.forEach(({ uid, eventPoint }) => {
    if (!uid) return;
    players.add(uid);
    const area = areas[uid];
    if (!area) return;
    if (!known.has(uid)) {
      known.add(uid);
      if (area.state) byState[area.state] = (byState[area.state] || 0) + 1;
    }
    if (hasPoint(area) && hasPoint(eventPoint)) {
      const mi = distanceMiles(area.lat, area.lng, eventPoint.lat, eventPoint.lng);
      distance[distanceBand(mi)] += 1;
      distanceKnown += 1;
      distanceSum += mi;
    }
  });
  return {
    players: players.size,
    known: known.size,
    byState,
    distance,
    distanceKnown,
    avgMiles: distanceKnown ? Math.round(distanceSum / distanceKnown) : null,
  };
}
