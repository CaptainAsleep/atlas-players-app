import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Gamepad2, X } from "lucide-react";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "./lib/firebase";
import { useTheme } from "./hooks/useTheme";
import posterUrl from "./assets/game/splash-poster.jpg";
import splashUrl from "./assets/game/splash.mp4";
import hit1 from "./assets/game/hit-h1.mp3";
import hit2 from "./assets/game/hit-h2.mp3";
import hit3 from "./assets/game/hit-h3.mp3";
import hit4 from "./assets/game/hit-h4.mp3";
import hitBoss from "./assets/game/hit-boss.mp3";

// Mini games (2026-12-29). Scope: project doc claude/atlas-mini-game-scope.md.
// Screens: the Mini Games list (Profile → Mini Games), the game itself (a
// full-screen layer over the app, loaded only when opened) and the one-time
// video splash. Layering: bottom nav 1000, game 1150, purchase sheet and
// splash 1200, so buying a skin from the game opens on top of it.

export const GAME_NAME = "Call Your Hits";
const VOICES = { h1: hit1, h2: hit2, h3: hit3, h4: hit4, boss: hitBoss };
const GAME_FONT = "https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&display=swap";
const face = { fontFamily: "'Barlow Condensed', 'Arial Narrow', sans-serif" };

function useGameFont() {
  useEffect(() => {
    if (document.querySelector("link[data-game-font]")) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = GAME_FONT;
    link.setAttribute("data-game-font", "1");
    document.head.appendChild(link);
  }, []);
}

// ── Saved progress: the personal best and chosen ship ──────────────────
// On the account (users/{uid}.miniGames.callYourHits), with a copy on this
// device so a best set with no signal isn't lost if the app closes. The best
// comes from the phone, so it can be faked: never use it for prizes,
// discounts or a public leaderboard. It does unlock four patches (2026-12-30,
// Michael): see mini_game_played / mini_game_score in achievementEngine.js.
const localKey = (uid) => `atlas-cyh:${uid}`;
function readLocal(uid) {
  try { return JSON.parse(localStorage.getItem(localKey(uid))) || {}; } catch { return {}; }
}
export function gameProgress(uid, profile) {
  const acct = profile?.miniGames?.callYourHits || {};
  const local = uid ? readLocal(uid) : {};
  return { best: Math.max(Number(acct.best) || 0, Number(local.best) || 0), ship: acct.ship || local.ship || "white", played: acct.played === true };
}
function saveProgress(uid, patch) {
  if (!uid) return;
  try { localStorage.setItem(localKey(uid), JSON.stringify({ ...readLocal(uid), ...patch })); } catch { /* storage off */ }
  const fields = {};
  for (const [k, v] of Object.entries(patch)) fields[`miniGames.callYourHits.${k}`] = v;
  updateDoc(doc(db, "users", uid), fields).catch((err) => console.warn("saveProgress:", err?.message || err));
}

// ── Profile tile ───────────────────────────────────────────────────────
export function MiniGamesTile({ best, onOpen, style }) {
  const { T, display, body } = useTheme();
  return (
    <button type="button" onClick={onOpen} className="w-full flex items-center gap-3.5 px-4 py-3.5 text-left transition-transform duration-100 active:scale-[0.98]" style={style}>
      <span className="w-11 h-11 flex-shrink-0 flex items-center justify-center" style={{ background: T.tint, borderRadius: 10 }}>
        <Gamepad2 size={21} color={T.accent} />
      </span>
      <span className="flex-1 min-w-0 flex flex-col gap-0.5">
        <span className="text-[15px] font-semibold" style={{ ...display, color: T.ash }}>Mini Games</span>
        <span className="text-[12px] truncate" style={{ ...body, color: T.ashDim }}>{best > 0 ? `${GAME_NAME} · Best ${best.toLocaleString("en-US")}` : GAME_NAME}</span>
      </span>
      <ChevronRight size={16} color={T.ashFaint} />
    </button>
  );
}

// ── Profile → Mini Games ───────────────────────────────────────────────
// patchRows: [{ patch, owned, path }] for this game's catalog patches; empty
// until the catalog has them.
export function MiniGamesScreen({ best, patchRows = [], onBack, onPlay }) {
  const { T, display, body } = useTheme();
  useGameFont();
  return (
    <div className="h-full overflow-y-auto pb-28" style={{ background: T.void }}>
      <div className="px-4 lg:px-7 lg:pt-6 pt-3 pb-3 flex items-center gap-3">
        <button type="button" onClick={onBack} aria-label="Back" className="w-11 h-11 flex items-center justify-center" style={{ background: T.panel, borderRadius: 999, boxShadow: T.shadowMd }}>
          <ChevronLeft size={20} color={T.ash} />
        </button>
        <h1 className="text-[22px] font-semibold" style={{ ...display, color: T.ash }}>Mini Games</h1>
      </div>
      <div className="px-4 lg:px-7">
        <button type="button" onClick={onPlay} aria-label={`Play ${GAME_NAME}`} className="relative block w-full max-w-[460px] overflow-hidden text-left transition-transform duration-100 active:scale-[0.99]" style={{ height: 420, borderRadius: T.rHero, boxShadow: T.shadowLg, background: "#0A100D" }}>
          <img src={posterUrl} alt="" className="absolute inset-0 w-full h-full" style={{ objectFit: "cover", objectPosition: "50% 18%" }} />
          <span aria-hidden="true" className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(8,12,10,0) 45%, rgba(8,12,10,0.92) 88%)" }} />
          <span className="absolute left-5 right-5 bottom-5 flex items-end justify-between gap-3" style={{ color: "#F3F0E6" }}>
            <span className="flex flex-col">
              <span className="text-[38px] leading-none" style={{ ...face, fontWeight: 700 }}>{GAME_NAME}</span>
              <span className="mt-1.5 text-[14px]" style={{ ...body, color: "rgba(243,240,230,0.82)" }}>{best > 0 ? `Your best: ${best.toLocaleString("en-US")}` : "Drones, bosses and guys who won't call it"}</span>
            </span>
            <span className="flex-shrink-0 h-11 px-6 flex items-center text-[15px] font-semibold" style={{ ...display, background: "#F3F0E6", color: "#121813", borderRadius: 999 }}>Play</span>
          </span>
        </button>
        {patchRows.length > 0 && (
          <section className="mt-6 max-w-[460px]" aria-label="Patches to earn">
            <h2 className="text-[16px] font-semibold mb-3" style={{ ...display, color: T.ash }}>Patches to earn</h2>
            <ul className="grid grid-cols-2 gap-3">
              {patchRows.map(({ patch, owned, path }) => (
                <li key={patch.id} className="p-3 flex flex-col items-center text-center" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                  <img src={patch.imageUrl} alt="" className="w-24 h-24" style={{ objectFit: "contain", filter: owned ? "none" : "grayscale(0.85)", opacity: owned ? 1 : 0.6 }} />
                  <span className="mt-2 text-[14px] font-semibold" style={{ ...display, color: T.ash }}>{patch.name}</span>
                  <span className="mt-0.5 text-[12px]" style={{ ...body, color: owned ? T.accent : T.ashDim }}>
                    {owned ? "Earned" : path?.target > 1 ? `${path.target.toLocaleString("en-US")} points` : "Play a game"}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

// ── The game, full screen ──────────────────────────────────────────────
// onBuy(skinId) opens the app's SkinPurchaseSheet; owned is the live,
// server-written list, so a ship unlocks only once payment is confirmed.
export function CallYourHitsScreen({ uid, profile, owned, sheetOpen, onBuy, onBuySet, onClose, onReload }) {
  const hostRef = useRef(null);
  const gameRef = useRef(null);
  const live = useRef({});
  live.current = { uid, owned, onBuy, onBuySet, onClose };
  const [state, setState] = useState("loading"); // loading | ready | failed
  useGameFont();

  useEffect(() => {
    let gone = false;
    const { best, ship, played } = gameProgress(uid, profile);
    // A best set with no signal lives only on this phone. Copy it up, so the
    // account (and its patches) catches up.
    if (best > (Number(profile?.miniGames?.callYourHits?.best) || 0)) saveProgress(uid, { best });
    let countedPlay = played;
    Promise.all([import("./game/call-your-hits.js"), import("./game/shipSkins.js")])
      .then(([{ createGame }, { shipSkins, shipSetOffer, drawShipSkin }]) => {
        if (gone || !hostRef.current) return;
        gameRef.current = createGame(hostRef.current, {
          skins: shipSkins(live.current.owned),
          drawSkin: drawShipSkin,
          owned: live.current.owned,
          ship,
          best,
          voices: VOICES,
          onBuy: (id) => live.current.onBuy(id),
          offer: shipSetOffer,
          onBuySet: (id) => live.current.onBuySet(shipSetOffer(id, live.current.owned)?.collection),
          onClose: () => live.current.onClose(),
          onShip: (id) => saveProgress(live.current.uid, { ship: id }),
          onBest: (n) => saveProgress(live.current.uid, { best: n }),
          onFinish: () => { if (!countedPlay) { countedPlay = true; saveProgress(live.current.uid, { played: true }); } },
        });
        setState("ready");
      })
      .catch((err) => {
        console.error("mini game failed to load:", err);
        if (!gone) setState("failed");
      });
    return () => {
      gone = true;
      gameRef.current?.destroy();
      gameRef.current = null;
    };
    // Built once per visit; owned skins are pushed in below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ownedKey = owned.join(",");
  useEffect(() => { gameRef.current?.setOwned(owned); }, [ownedKey, state]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { gameRef.current?.setHold(!!sheetOpen); }, [sheetOpen, state]);

  return (
    <div role="dialog" aria-modal="true" aria-label={GAME_NAME} className="fixed inset-0" style={{ zIndex: 1150, background: "#0A100D" }}>
      <div ref={hostRef} className="absolute inset-0" />
      {state !== "ready" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8 text-center" style={{ ...face, color: "#F3F0E6" }}>
          {state === "loading" ? (
            <span role="status" className="text-[24px] font-semibold">Loading {GAME_NAME}…</span>
          ) : (
            <>
              <span className="text-[28px] font-bold leading-tight">The game couldn't load</span>
              <span className="text-[18px] max-w-[300px]" style={{ color: "rgba(243,240,230,0.8)" }}>Check your signal, then reload Atlas and try again. Some older phones can't run 3D games.</span>
              <button type="button" onClick={onReload} className="mt-2 h-12 px-7 text-[19px] font-bold" style={{ background: "#F3F0E6", color: "#121813", borderRadius: 12 }}>Reload Atlas</button>
            </>
          )}
          <button type="button" onClick={onClose} className="h-11 px-5 text-[18px] font-semibold">Back</button>
        </div>
      )}
    </div>
  );
}

// ── Video splash ───────────────────────────────────────────────────────
// Shown over Explore when the app opens, once per account. When the Black Mire
// splash ad ships, that one goes first (Michael, 2026-12-29).
// (users/{uid}.seenAnnouncements.callYourHits); AppShell decides when. Muted
// and looping. If the phone blocks autoplay (Low Power Mode) or the player
// has reduced motion on, the poster frame stands in for the video.
export function GameSplash({ onPlay, onClose }) {
  useGameFont();
  const videoRef = useRef(null);
  const [calm] = useState(() => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return undefined;
    v.muted = true; // React doesn't write the attribute, and iOS needs it to autoplay
    v.play?.().catch(() => {});
    return undefined;
  }, []);
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="game-splash-title" className="fixed inset-0 flex items-center justify-center" style={{ zIndex: 1200, background: "rgba(5,8,6,0.88)" }}>
      <div className="relative w-full h-full lg:w-[430px] lg:h-[min(880px,92vh)] overflow-hidden lg:rounded-[28px]" style={{ background: "#0A100D", color: "#F3F0E6" }}>
        <img src={posterUrl} alt="" className="absolute inset-0 w-full h-full" style={{ objectFit: "cover" }} />
        {!calm && (
          <video ref={videoRef} src={splashUrl} poster={posterUrl} autoPlay muted loop playsInline preload="auto" disablePictureInPicture aria-hidden="true" className="absolute inset-0 w-full h-full" style={{ objectFit: "cover" }} />
        )}
        <div aria-hidden="true" className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(8,12,10,0.55) 0%, rgba(8,12,10,0) 16%, rgba(8,12,10,0) 50%, rgba(8,12,10,0.94) 79%)" }} />
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 w-11 h-11 flex items-center justify-center" style={{ top: "calc(env(safe-area-inset-top, 0px) + 12px)", background: "rgba(8,12,10,0.6)", borderRadius: 999 }}>
          <X size={21} color="#F3F0E6" />
        </button>
        <div className="absolute left-0 right-0 bottom-0 px-6 flex flex-col" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 18px)" }}>
          <h2 id="game-splash-title" style={{ ...face, fontWeight: 700, fontSize: "clamp(48px, 16vw, 68px)", lineHeight: 0.88, letterSpacing: "-0.01em" }}>{GAME_NAME}</h2>
          <p className="mt-3 mb-5" style={{ ...face, fontWeight: 600, fontSize: 21, lineHeight: 1.25, color: "rgba(243,240,230,0.88)" }}>Fly the Atlas A. Take down drones. Beat the guy who won't call it.</p>
          <button type="button" onClick={onPlay} className="w-full transition-transform duration-100 active:scale-[0.98]" style={{ ...face, height: 60, borderRadius: 12, background: "#F3F0E6", color: "#121813", fontSize: 25, fontWeight: 700 }}>Play now</button>
          <button type="button" onClick={onClose} className="w-full h-12 mt-1" style={{ ...face, fontSize: 19, fontWeight: 600 }}>Not now</button>
        </div>
      </div>
    </div>
  );
}
