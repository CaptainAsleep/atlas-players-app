// Waiver link page (2026-12-18, Michael). Opened from the "Sign your
// waivers" button in a guest-checkout confirmation or reminder email. The
// token in the URL is the only key (no sign-in): getWaiverLink loads the
// event's waivers and who the link is for; signWaiverLink records each
// signature (venue first, then event) for the adult and their children.
// The server checks the typed name and the waiver version again.
import React, { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { httpsCallable } from "firebase/functions";
import { functions } from "../lib/firebase";
import { useTheme } from "../hooks/useTheme";
import { WaiverStep } from "./WaiverStep";

export default function WaiverLinkPage() {
  const { T, display, body, mono } = useTheme();
  const token = new URLSearchParams(window.location.search).get("t") || "";
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);
  const [signError, setSignError] = useState("");

  const firstUnsigned = (d) => d?.steps?.find((s) => !s.signed)?.kind || null;
  useEffect(() => {
    if (!token) { setLoadError("invalid"); return; }
    httpsCallable(functions, "getWaiverLink")({ token })
      .then((r) => {
        if (!r.data?.ok) { setLoadError("invalid"); return; }
        setData(r.data);
        setOpen(firstUnsigned(r.data));
      })
      .catch((err) => { console.error("getWaiverLink:", err); setLoadError("failed"); });
  }, [token]);

  const sign = async (step, typed) => {
    setBusy(true);
    setSignError("");
    try {
      const r = await httpsCallable(functions, "signWaiverLink")({ token, kind: step.kind, version: step.version, signedName: typed });
      setData(r.data);
      const next = firstUnsigned(r.data);
      setOpen(next);
      if (next) setTimeout(() => document.getElementById(`w-${next}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    } catch (err) {
      const msg = String(err?.message || "");
      setSignError(msg && !/^internal$/i.test(msg) ? msg : "Couldn't save your signature. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const card = { background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd };
  const shell = (children) => (
    <div style={{ height: "100%", overflowY: "auto", WebkitOverflowScrolling: "touch", background: T.void, ...body }}>
      <div style={{ maxWidth: 640, margin: "0 auto", padding: "0 0 60px" }}>{children}</div>
    </div>
  );

  if (loadError) {
    return shell(
      <div className="p-6 m-4" style={card}>
        <div className="text-[18px] font-semibold mb-2" style={{ ...display, color: T.ash }}>Sign your waivers</div>
        <p className="text-[14px]" style={{ color: T.ashDim }}>
          {loadError === "invalid"
            ? "This link isn't valid. Use the \"Sign your waivers\" button in your latest Atlas email, or open Atlas and sign the waiver on your event."
            : "Couldn't load your waivers. Check your connection and reload this page."}
        </p>
      </div>
    );
  }
  if (!data) return shell(<div className="p-10 text-center text-[14px]" style={{ color: T.ashFaint }}>Loading…</div>);

  const allSigned = data.steps.length > 0 && data.steps.every((s) => s.signed);
  const covered = [`${data.name} (you)`, ...(data.kids || []).map((k) => `${k} (child)`)];

  return shell(
    <>
      <div style={{ background: "#002C48" }}>
        <div className="flex items-center gap-3 px-4 py-3">
          {data.logoUrl && <img src={data.logoUrl} alt="" style={{ width: 40, height: 40, objectFit: "contain" }} />}
          <div className="flex-1 min-w-0">
            <div className="text-[15px] font-semibold truncate" style={{ color: "#FFFFFF" }}>{data.organizerName || "Event waivers"}</div>
            <div className="text-[11px]" style={{ color: "rgba(255,255,255,0.75)" }}>Waivers by Atlas</div>
          </div>
        </div>
        <div className="px-4 py-4" style={{ background: T.panel }}>
          <div className="text-[22px] font-semibold leading-tight" style={{ ...display, color: T.ash }}>{data.eventTitle}</div>
          {data.eventDate && <div className="text-[13px] mt-1" style={{ ...mono, color: T.accent }}>{data.eventDate}</div>}
          {data.venue && <div className="text-[13px]" style={{ color: T.ashDim }}>{data.venue}</div>}
        </div>
      </div>

      <div className="flex flex-col gap-4 p-3">
        {data.canceled ? (
          <div className="p-4 text-[14px]" style={{ ...card, color: T.ashDim }}>This event was canceled, so there's nothing to sign.</div>
        ) : allSigned ? (
          <div className="p-5" style={card}>
            <div className="flex items-center gap-2 mb-2"><Check size={22} color={T.good} /><div className="text-[18px] font-semibold" style={{ ...display, color: T.ash }}>You're all set</div></div>
            <p className="text-[14px]" style={{ color: T.ashDim }}>
              {data.steps.length > 1 ? "Both waivers are" : "Your waiver is"} signed{data.kids?.length ? ` for you and ${data.kids.join(", ")}` : ""}. Your ticket, check-in QR and packing list are in the Atlas app; your confirmation email shows how to get in.
            </p>
          </div>
        ) : (
          <>
            <div className="px-1">
              <div className="text-[15px] font-semibold" style={{ ...display, color: T.ash }}>Hi {data.name.split(" ")[0]}, sign your waivers</div>
              <p className="text-[12px]" style={{ color: T.ashFaint }}>Required to play. {data.steps.length > 1 ? "Two waivers: the venue's, then the event's." : ""}</p>
            </div>
            {data.steps.map((s) => (
              <WaiverStep key={s.kind} id={`w-${s.kind}`} title={s.title} text={s.text}
                open={open === s.kind} onOpen={() => { setOpen(s.kind); setSignError(""); }}
                signedBy={s.signed ? data.name : null} onSign={(typed) => sign(s, typed)}
                buyerName={data.name} coveredNames={covered} hasKids={(data.kids || []).length > 0} disabled={busy} />
            ))}
            {signError && <p className="text-[13px] p-3" style={{ color: T.alert, background: T.panel, borderRadius: T.rCard, border: `1px solid ${T.alert}` }}>{signError}</p>}
          </>
        )}
      </div>
    </>
  );
}
