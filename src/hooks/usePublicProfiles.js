import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { collection, doc, documentId, getDocs, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { db } from "../lib/firebase";

// One player's public-facing profile — the narrow mirror, never the real
// users/{uid} doc. Safe to read for anyone, including strangers.
export function usePublicProfile(uid) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!uid) {
      setProfile(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsub = onSnapshot(
      doc(db, "publicProfiles", uid),
      (snap) => {
        // A deactivated account (2026-12-13) reads as no profile.
        setProfile(snap.exists() && snap.data().deactivated !== true ? { uid, ...snap.data() } : null);
        setLoading(false);
      },
      (err) => {
        console.error("usePublicProfile error:", err);
        setProfile(null);
        setLoading(false);
      }
    );
    return unsub;
  }, [uid]);

  return { profile, profileLoading: loading };
}

// ---------------------------------------------------------------------------
// Player search + profile lookups (code review item 4, 2026-12-06). The app
// used to keep every public profile (adult and child) in memory and search
// it with "contains". Now search is a callsign prefix query, and the few
// profiles a screen needs are read once by id.
// ---------------------------------------------------------------------------

// Same casing variants as the server's gift search (functions/voucherGift.js):
// as typed, lowercase, Capitalized, UPPERCASE. "ghost" finds Ghost, ghost and
// GHOST, but not mixed case like "GhOsT".
export function callsignVariants(q) {
  const s = String(q ?? "").trim();
  if (!s) return [];
  const cap = s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  return [...new Set([s, s.toLowerCase(), cap, s.toUpperCase()])];
}

export const PLAYER_SEARCH_MIN = 2;
const PER_VARIANT = 10;

async function prefixSearch(collectionName, q) {
  const snaps = await Promise.all(
    callsignVariants(q.slice(0, 40)).map((v) =>
      getDocs(query(collection(db, collectionName), where("callsign", ">=", v), where("callsign", "<", v + ""), orderBy("callsign"), limit(PER_VARIANT)))
    )
  );
  const out = new Map();
  snaps.forEach((s) => s.docs.forEach((d) => { if (d.data().deactivated !== true) out.set(d.id, { uid: d.id, ...d.data() }); }));
  return [...out.values()];
}

// Debounced callsign search. Adults always; public child profiles too when
// includeChildren (marked _child, same as the old in-memory search).
export function usePlayerSearch(text, { includeChildren = false } = {}) {
  const q = String(text || "").trim();
  const [state, setState] = useState({ q: "", results: [], searching: false });

  useEffect(() => {
    if (q.length < PLAYER_SEARCH_MIN) {
      setState({ q, results: [], searching: false });
      return undefined;
    }
    let cancelled = false;
    setState((s) => ({ ...s, searching: true }));
    const t = setTimeout(async () => {
      try {
        const [adults, kids] = await Promise.all([
          prefixSearch("publicProfiles", q),
          includeChildren ? prefixSearch("childPublicProfiles", q) : Promise.resolve([]),
        ]);
        if (cancelled) return;
        const byName = (a, b) => (a.callsign || "").localeCompare(b.callsign || "");
        setState({
          q,
          results: [...adults.sort(byName), ...kids.sort(byName).map((p) => ({ ...p, _child: true }))],
          searching: false,
        });
      } catch (err) {
        console.error("usePlayerSearch error:", err);
        if (!cancelled) setState({ q, results: [], searching: false });
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q, includeChildren]);

  // Results for an older query never show against newer text.
  const current = state.q === q;
  return { results: current ? state.results : [], searching: q.length >= PLAYER_SEARCH_MIN && (!current || state.searching) };
}

// Profile store: adult (publicProfiles) or public child
// (childPublicProfiles) profiles by id, read once per session. null = no
// such profile.
const profileById = new Map();
const profileInFlight = new Set();
const profileSubs = new Set();
let profileSnapshot = { version: 0 };

function publishProfiles() {
  profileSnapshot = { version: profileSnapshot.version + 1 };
  profileSubs.forEach((fn) => fn());
}
function subscribeProfiles(fn) {
  profileSubs.add(fn);
  return () => profileSubs.delete(fn);
}

async function readByIds(collectionName, ids) {
  const found = new Map();
  for (let i = 0; i < ids.length; i += 30) {
    const snap = await getDocs(query(collection(db, collectionName), where(documentId(), "in", ids.slice(i, i + 30))));
    snap.docs.forEach((d) => { if (d.data().deactivated !== true) found.set(d.id, { uid: d.id, ...d.data() }); });
  }
  return found;
}

async function requestProfiles(ids) {
  const missing = [...new Set((ids || []).filter((id) => typeof id === "string" && id && !profileById.has(id) && !profileInFlight.has(id)))];
  if (missing.length === 0) return;
  missing.forEach((id) => profileInFlight.add(id));
  try {
    const adults = await readByIds("publicProfiles", missing);
    const rest = missing.filter((id) => !adults.has(id));
    const kids = rest.length ? await readByIds("childPublicProfiles", rest) : new Map();
    missing.forEach((id) => profileById.set(id, adults.get(id) || kids.get(id) || null));
    publishProfiles();
  } catch (err) {
    console.error("requestProfiles error:", err);
  } finally {
    missing.forEach((id) => profileInFlight.delete(id));
  }
}

// Map of uid -> profile for these ids (missing ones simply absent).
export function useProfilesByIds(ids) {
  const key = useMemo(() => [...new Set((ids || []).filter(Boolean))].sort().join(","), [ids]);
  const snap = useSyncExternalStore(subscribeProfiles, () => profileSnapshot);
  useEffect(() => {
    if (key) requestProfiles(key.split(","));
  }, [key]);
  return useMemo(() => {
    const m = new Map();
    if (key) key.split(",").forEach((id) => { const p = profileById.get(id); if (p) m.set(id, p); });
    return m;
  }, [key, snap]); // eslint-disable-line react-hooks/exhaustive-deps
}
