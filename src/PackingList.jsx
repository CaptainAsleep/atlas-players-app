// Packing List (Majors, 2026-11-28, RealSim request). Scope: project doc
// claude/atlas-packing-list-scope.md.
//   PackingListPreview — public, collapsed, before booking (decision 19).
//   PackingListCard    — after booking: one checklist per person (you, then
//                        each child), ticks saved to
//                        events/{eventId}/packing/{uid} (firestore.rules).
// Ticks are self-reported; the game-day check is a staff job, built with
// staff logins. Per person only (decision 22).
import React, { useEffect, useMemo, useState } from "react";
import { ChevronDown, Check, Backpack } from "lucide-react";
import { collection, deleteField, doc, getDocs, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "./lib/firebase";
import { useTheme } from "./hooks/useTheme";
import { packingCounts, packingProgress, packingAttendeeKeys } from "./lib/packingList";

function Header({ open, onToggle, title, sub }) {
  const { T, display, body } = useTheme();
  return (
    <button onClick={onToggle} className="w-full flex items-center gap-3 text-left" aria-expanded={open}>
      <Backpack size={17} color={T.accent} className="flex-shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="text-[14px] font-semibold" style={{ ...display, color: T.ash }}>{title}</div>
        <div className="text-[12px]" style={{ ...body, color: T.ashDim }}>{sub}</div>
      </div>
      <ChevronDown size={17} color={T.ashDim} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 150ms" }} />
    </button>
  );
}

function ItemText({ item }) {
  const { T, body, mono } = useTheme();
  return (
    <div className="flex-1 min-w-0">
      <div className="text-[13px]" style={{ ...body, color: T.ash }}>
        {item.label}
        {item.qty ? <span style={{ color: T.ashDim }}> · {item.qty}</span> : null}
        {item.required && (
          <span className="ml-1.5 text-[9px] font-semibold uppercase align-middle" style={{ ...mono, color: T.accent, letterSpacing: "0.04em" }}>Required</span>
        )}
      </div>
      {item.note && <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>{item.note}</div>}
    </div>
  );
}

// Required items first within each section.
const sortedItems = (s) => [...(s.items || [])].sort((a, b) => (b.required === true) - (a.required === true));

export function PackingListPreview({ list }) {
  const { T, body, mono } = useTheme();
  const [open, setOpen] = useState(false);
  const n = packingCounts(list);
  return (
    <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
      <Header open={open} onToggle={() => setOpen((v) => !v)} title="Packing List" sub={`${n.required} required · ${n.optional} optional · for each player`} />
      {open && (
        <div className="mt-3">
          {(list.sections || []).map((s) => (
            <div key={s.id} className="mb-3">
              {s.title && <div className="text-[10px] font-semibold uppercase mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.06em" }}>{s.title}</div>}
              {sortedItems(s).map((it) => (
                <div key={it.id} className="flex items-start gap-2 py-1">
                  <span className="mt-1.5 w-1.5 h-1.5 flex-shrink-0" style={{ borderRadius: 99, background: it.required ? T.accent : T.line }} />
                  <ItemText item={it} />
                </div>
              ))}
            </div>
          ))}
          <p className="text-[11px]" style={{ ...body, color: T.ashFaint }}>Once you book, you can tick it off here as you pack.</p>
        </div>
      )}
    </div>
  );
}

// Children on this booking, from the guardian's own private attendeeDetails.
function useBookedChildren(eventId, uid, booking) {
  const [kids, setKids] = useState([]);
  const hasKids = !!booking && ((booking.attendeeCount || 1) > 1 || booking.guardianPlaying === false);
  useEffect(() => {
    if (!eventId || !uid || !hasKids) { setKids([]); return undefined; }
    let cancelled = false;
    getDocs(collection(db, "events", eventId, "bookings", uid, "attendeeDetails"))
      .then((snap) => {
        if (cancelled) return;
        setKids(snap.docs.map((d) => ({ id: d.data().dependentId || d.id, name: d.data().callsign || d.data().fullName || "Child" })));
      })
      .catch((err) => console.error("packing: attendeeDetails read failed:", err));
    return () => { cancelled = true; };
  }, [eventId, uid, hasKids, booking?.attendeeCount]);
  return kids;
}

export function PackingListCard({ ev, list, user, myBooking }) {
  const { T, body, mono } = useTheme();
  const [open, setOpen] = useState(true);
  const [ticks, setTicks] = useState({});
  const [saveError, setSaveError] = useState("");
  const kids = useBookedChildren(ev.id, user?.uid, myBooking);
  const people = useMemo(() => {
    const keys = packingAttendeeKeys(myBooking, kids.map((k) => k.id));
    return keys.map((key) => (key === "self" ? { key, name: "You" } : { key, name: kids.find((k) => k.id === key)?.name || "Child" }));
  }, [myBooking, kids]);
  const [activeKey, setActiveKey] = useState(null);
  const active = people.find((p) => p.key === activeKey) || people[0];

  useEffect(() => {
    if (!user?.uid) return undefined;
    return onSnapshot(
      doc(db, "events", ev.id, "packing", user.uid),
      (snap) => setTicks(snap.exists() ? snap.data().attendees || {} : {}),
      (err) => console.error("packing: read failed:", err)
    );
  }, [ev.id, user?.uid]);

  const toggle = async (key, itemId, on) => {
    setSaveError("");
    try {
      await setDoc(doc(db, "events", ev.id, "packing", user.uid), {
        uid: user.uid,
        attendees: { [key]: { [itemId]: on ? true : deleteField() } },
        listVersion: list.version || null,
        updatedAt: serverTimestamp(),
      }, { merge: true });
    } catch (err) {
      console.error("packing: save failed:", err);
      setSaveError("Couldn't save that tick — check your connection and try again.");
    }
  };

  if (!active) return null;
  const prog = packingProgress(list, ticks[active.key]);
  const allReq = people.every((p) => packingProgress(list, ticks[p.key]).missingRequired.length === 0);
  const sub = people.length > 1
    ? (allReq ? "All required items packed for everyone" : people.map((p) => { const g = packingProgress(list, ticks[p.key]); return `${p.name} ${g.reqDone}/${g.reqTotal}`; }).join(" · ") + " required")
    : `Required ${prog.reqDone}/${prog.reqTotal} · Optional ${prog.optDone}/${prog.optTotal}`;

  return (
    <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
      <Header open={open} onToggle={() => setOpen((v) => !v)} title="Packing List" sub={sub} />
      {open && (
        <div className="mt-3">
          {people.length > 1 && (
            <div className="flex flex-wrap gap-2 mb-3">
              {people.map((p) => {
                const on = p.key === active.key;
                const done = packingProgress(list, ticks[p.key]).missingRequired.length === 0;
                return (
                  <button
                    key={p.key}
                    onClick={() => setActiveKey(p.key)}
                    className="px-3 py-1.5 text-[12px] font-semibold flex items-center gap-1"
                    style={{ ...body, borderRadius: 999, border: `1px solid ${on ? T.accent : T.line}`, color: on ? T.accent : T.ashDim, background: on ? T.panelAlt : "transparent" }}
                  >
                    {done && <Check size={12} color={T.good} strokeWidth={3} />}{p.name}
                  </button>
                );
              })}
            </div>
          )}
          {people.length > 1 && (
            <div className="text-[11px] mb-2" style={{ ...body, color: T.ashDim }}>
              {active.name === "You" ? "Your list" : `${active.name}'s list`}: required {prog.reqDone}/{prog.reqTotal} · optional {prog.optDone}/{prog.optTotal}
            </div>
          )}
          {(list.sections || []).map((s) => (
            <div key={s.id} className="mb-3">
              {s.title && <div className="text-[10px] font-semibold uppercase mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.06em" }}>{s.title}</div>}
              {sortedItems(s).map((it) => {
                const on = ticks[active.key]?.[it.id] === true;
                return (
                  <button key={it.id} onClick={() => toggle(active.key, it.id, !on)} className="w-full flex items-start gap-3 py-2 text-left" style={{ minHeight: 40 }}>
                    <div className="w-5 h-5 mt-0.5 flex items-center justify-center flex-shrink-0" style={{ borderRadius: 5, border: `1.5px solid ${on ? T.good : T.line}`, background: on ? T.good : "transparent" }}>
                      {on && <Check size={13} color={T.inverse} strokeWidth={3} />}
                    </div>
                    <ItemText item={it} />
                  </button>
                );
              })}
            </div>
          ))}
          {saveError && <p className="text-[12px] mb-2" style={{ ...body, color: T.alert }}>{saveError}</p>}
          <p className="text-[11px]" style={{ ...body, color: T.ashFaint }}>
            Ticks are for your own packing. The organizer may check gear at the gate.
          </p>
        </div>
      )}
    </div>
  );
}
