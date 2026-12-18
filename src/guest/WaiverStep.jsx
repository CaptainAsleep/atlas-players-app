// Waiver signing step, shared by the guest checkout page (/book/) and the
// waiver link page (/sign/), 2026-12-18.
import React, { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { useTheme } from "../hooks/useTheme";
import { GUARDIAN_NOTICE_TEXT } from "../lib/waiverText";

// Waivers on the guest page (2026-12-18, Michael; plan:
// claude/atlas-guest-checkout-waivers-plan.md). The buyer signs each waiver
// (venue first, then event) for everyone on the order: scroll to the end,
// tick, type their full name. The server re-checks name and version; the
// webhook writes the signatures once payment clears.
export const nameKey = (s) => String(s || "").normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
export function WaiverStep({ id, title, text, open, onOpen, signedBy, onSign, onUndo, buyerName, coveredNames, hasKids, disabled, forLabel = "You're signing for:", agreeText = "I have read this waiver and agree to it for myself and on behalf of the children listed above.", signedNote = "", nameHint = "Your details" }) {
  const { T, display, body } = useTheme();
  const boxRef = useRef(null);
  const [read, setRead] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [typed, setTyped] = useState("");
  useEffect(() => {
    if (!open) return;
    setRead(false); setAgreed(false); setTyped("");
    // A waiver too short to scroll counts as read (same as the app).
    const t = setTimeout(() => { const el = boxRef.current; if (el && el.scrollHeight <= el.clientHeight + 20) setRead(true); }, 50);
    return () => clearTimeout(t);
  }, [open]);
  const nameOk = buyerName.trim().length > 0 && nameKey(typed) === nameKey(buyerName);
  const canSign = read && agreed && nameOk && !disabled;
  return (
    <div id={id} className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0 text-[14px] font-semibold" style={{ ...display, color: T.ash }}>{title}</div>
        {signedBy ? (
          <span className="flex items-center gap-1 text-[12px] font-semibold" style={{ color: T.good }}><Check size={14} /> Signed</span>
        ) : !open && (
          <button onClick={onOpen} disabled={disabled} className="px-4 py-2 text-[13px] font-semibold" style={{ color: T.inverse, background: T.cta, borderRadius: 999 }}>Read and sign</button>
        )}
      </div>
      {signedBy && (
        <p className="text-[12px] mt-1" style={{ ...body, color: T.ashDim }}>Signed by {signedBy}{signedNote}.{onUndo && <> <button onClick={onUndo} disabled={disabled} className="underline" style={{ color: T.accent }}>Sign again</button></>}</p>
      )}
      {open && !signedBy && (
        <div className="flex flex-col gap-3 mt-3">
          <div ref={boxRef} onScroll={(e) => { const el = e.target; if (el.scrollHeight - el.scrollTop - el.clientHeight < 20) setRead(true); }}
            className="text-[13px] px-3 py-2 overflow-y-auto" style={{ ...body, color: T.ashDim, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 6, maxHeight: 300, whiteSpace: "pre-wrap" }}>
            {text}
          </div>
          {!read && <p className="text-[12px]" style={{ color: T.accent }}>Scroll to the end of the waiver to continue.</p>}
          <div className="text-[12px]" style={{ ...body, color: T.ash }}>
            <div className="font-semibold mb-1">{forLabel}</div>
            <ul className="pl-5" style={{ listStyle: "disc", color: T.ashDim }}>{coveredNames.map((n, i) => <li key={i}>{n}</li>)}</ul>
          </div>
          {hasKids && <p className="text-[12px]" style={{ ...body, color: T.ashDim }}>{GUARDIAN_NOTICE_TEXT}</p>}
          <button onClick={() => read && setAgreed((x) => !x)} disabled={!read} className="w-full flex items-start gap-3 text-left" style={{ opacity: read ? 1 : 0.5 }}>
            <div className="w-5 h-5 mt-0.5 flex items-center justify-center flex-shrink-0" style={{ borderRadius: 5, border: `1.5px solid ${agreed ? T.good : T.line}`, background: agreed ? T.good : "transparent" }}>
              {agreed && <Check size={13} color={T.inverse} strokeWidth={3} />}
            </div>
            <div className="text-[13px]" style={{ ...body, color: T.ash }}>{agreeText}</div>
          </button>
          <div>
            <label className="text-[12px] font-medium block mb-1" style={{ color: T.ashDim }}>Type your full name to sign{buyerName.trim() ? ` (${buyerName.trim()})` : ""}</label>
            <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="name" placeholder={buyerName.trim() || "Your full name"}
              className="w-full px-3 py-2.5 text-[14px] outline-none" style={{ ...body, color: T.ash, background: T.panelAlt, border: `1px solid ${typed && !nameOk ? T.alert : T.line}`, borderRadius: 6 }} />
            {!buyerName.trim() && <p className="text-[12px] mt-1" style={{ color: T.accent }}>Fill in your name under {nameHint} first.</p>}
            {buyerName.trim() && typed && !nameOk && <p className="text-[12px] mt-1" style={{ color: T.alert }}>Type your name exactly as shown: {buyerName.trim()}.</p>}
          </div>
          <button onClick={() => onSign(typed.trim())} disabled={!canSign} className="px-5 py-2.5 text-[14px] font-semibold self-start" style={{ ...display, color: T.inverse, background: T.cta, borderRadius: 999, opacity: canSign ? 1 : 0.5 }}>Sign</button>
        </div>
      )}
    </div>
  );
}

