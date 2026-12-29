// Parent or guardian consent for a child's public profile and card photo
// (legal review 2026-12-13, Privacy Policy section 6: "the parent is asked
// to confirm their consent before a child's profile goes public or gets a
// card photo"). Same pattern as the adult likeness consent in
// TradingCards.jsx: the exact words below are hashed, and the server
// (functions/cards.js CHILD_CONSENT) only accepts this version and hash.
// Change one word = new version + hash in both places (parents are asked
// again before the next change).
import React, { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { doc, onSnapshot } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "./lib/firebase";
import { useTheme } from "./hooks/useTheme";

export const CHILD_CONSENT_VERSION = "2027-01-01.c1";
export const CHILD_CONSENT_TERMS = [
  "I'm this child's parent or legal guardian, and I'm 18 or older.",
  "I give Atlas permission to show this child's callsign, photos, team, patches and trading card (including their card photo, serial number, rank and Atlas stats) to other players inside the Atlas app.",
  "Any photo I add is a photo of this child, and I have the right to use it.",
  "Atlas won't use this child's card or photos in ads, marketing or merchandise, and won't sell them.",
  "I can withdraw this permission at any time by making this child's profile private. When I do, Atlas stops showing this child's profile and card to other players.",
  "Atlas keeps a record of my choice, the date, and the version of these terms I saw.",
];

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

// Records the parent's consent for one child (setChildConsent).
export async function giveChildConsent(dependentId) {
  const termsHash = await sha256Hex(CHILD_CONSENT_TERMS.join("\n"));
  await httpsCallable(functions, "setChildConsent")({ dependentId, version: CHILD_CONSENT_VERSION, termsHash });
}

// { loading, given } for the current version of the words above.
export function useChildConsent(uid, dependentId) {
  const [s, setS] = useState({ loading: !!(uid && dependentId), given: false });
  useEffect(() => {
    if (!uid || !dependentId) { setS({ loading: false, given: false }); return undefined; }
    return onSnapshot(doc(db, "cardConsents", uid, "children", dependentId),
      (snap) => { const d = snap.data() || {}; setS({ loading: false, given: d.choice === "in" && d.version === CHILD_CONSENT_VERSION }); },
      () => setS({ loading: false, given: false }));
  }, [uid, dependentId]);
  return s;
}

// The words and the "I agree" tick. The parent ticks, then the caller's own
// button calls giveChildConsent.
export function ChildConsentBox({ name, ticked, onToggle }) {
  const { T, body, display } = useTheme();
  return (
    <div className="flex flex-col gap-2">
      <div className="text-[12px] font-semibold" style={{ ...display, color: T.ash }}>Parent or guardian consent{name ? ` for ${name}` : ""}</div>
      <ul className="text-[12px] pl-5" style={{ ...body, color: T.ashDim, listStyle: "disc" }}>
        {CHILD_CONSENT_TERMS.map((t) => <li key={t} className="mb-1">{t}</li>)}
      </ul>
      <button type="button" onClick={onToggle} className="flex items-start gap-2 text-left">
        <span className="w-5 h-5 mt-0.5 flex items-center justify-center flex-shrink-0" style={{ borderRadius: 5, border: `1.5px solid ${ticked ? T.good : T.line}`, background: ticked ? T.good : "transparent" }}>
          {ticked && <Check size={13} color={T.inverse} strokeWidth={3} />}
        </span>
        <span className="text-[12px]" style={{ ...body, color: T.ash }}>I agree, as {name ? `${name}'s` : "this child's"} parent or legal guardian.</span>
      </button>
    </div>
  );
}
