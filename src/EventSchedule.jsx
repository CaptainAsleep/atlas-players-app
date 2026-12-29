// Schedule of events, player side (2026-12-18). The list (event page and the
// pop-up), the pop-up itself, and the "Now / Next" line for the Home event
// card on event day. Data: lib/schedule.js.
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarClock, X } from "lucide-react";
import { useTheme } from "./hooks/useTheme";
import { eventSchedule, scheduleByDay, scheduleNowNext } from "./lib/schedule";

const fmtTime = (t) => {
  const m = /^(\d{2}):(\d{2})$/.exec(t || "");
  if (!m) return t || "";
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h >= 12 ? "PM" : "AM"}`;
};
const fmtDay = (ymd) => {
  const [y, mo, d] = ymd.split("-").map(Number);
  return new Date(y, mo - 1, d).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
};
const fmtUpdated = (ts) => {
  const d = ts?.toDate ? ts.toDate() : ts ? new Date(ts) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : null;
};

// Re-render once a minute so Now / Next moves on its own.
function useMinuteTick(on) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return undefined;
    const t = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(t);
  }, [on]);
  return now;
}

export function ScheduleList({ ev, items, nowId = null }) {
  const { T, display, body, mono } = useTheme();
  const days = scheduleByDay(items);
  return (
    <div className="flex flex-col gap-3">
      {days.map((d) => (
        <div key={d.day}>
          {days.length > 1 && <div className="text-[11px] font-semibold uppercase mb-1.5" style={{ ...mono, color: T.accent, letterSpacing: "0.06em" }}>{fmtDay(d.day)}</div>}
          <div className="flex flex-col">
            {d.items.map((it) => {
              const live = it.id === nowId;
              return (
                <div key={it.id} className="flex gap-3 py-2" style={{ borderTop: `1px solid ${T.line}`, ...(live ? { background: T.tintGood, margin: "0 -8px", padding: "8px", borderRadius: 6, borderTop: "none" } : {}) }}>
                  <div className="text-[12px] font-semibold flex-shrink-0" style={{ ...mono, color: live ? T.good : T.ash, width: 74 }}>
                    {fmtTime(it.time)}{it.endTime && <div className="text-[10px] font-normal" style={{ color: T.ashFaint }}>to {fmtTime(it.endTime)}</div>}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold" style={{ ...display, color: T.ash }}>{it.title}{live && <span className="text-[10px] font-semibold ml-2" style={{ ...mono, color: T.good }}>NOW</span>}</div>
                    {it.note && <div className="text-[12px] mt-0.5" style={{ ...body, color: T.ashDim, whiteSpace: "pre-wrap" }}>{it.note}</div>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {fmtUpdated(ev.scheduleUpdatedAt) && <p className="text-[11px]" style={{ ...body, color: T.ashFaint }}>Updated {fmtUpdated(ev.scheduleUpdatedAt)}. Times are local to the venue.</p>}
    </div>
  );
}

// Event page section.
export function ScheduleSection({ ev, Eyebrow }) {
  const { T } = useTheme();
  const items = eventSchedule(ev);
  const tick = useMinuteTick(items.length > 0);
  if (!items.length) return null;
  const { now } = scheduleNowNext(ev, items, tick);
  return (
    <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
      <Eyebrow>Schedule of Events</Eyebrow>
      <ScheduleList ev={ev} items={items} nowId={now?.id || null} />
    </div>
  );
}

// Home event card: the "Schedule of events" link, the pop-up, and (on event
// day) Now / Next above it.
export function ScheduleCardLink({ ev, isToday }) {
  const { T, display, body, mono } = useTheme();
  const [open, setOpen] = useState(false);
  const items = eventSchedule(ev);
  const tick = useMinuteTick(items.length > 0 && (isToday || open));
  if (!items.length) return null;
  const { now, next } = scheduleNowNext(ev, items, tick);
  return (
    <>
      {isToday && (now || next) && (
        <div className="mt-3 p-2.5 text-[12px]" style={{ ...body, background: T.panelAlt, borderRadius: 6, color: T.ash }}>
          {now && <div><span className="font-semibold" style={{ ...mono, color: T.good }}>NOW</span> · {now.title}{now.endTime ? ` until ${fmtTime(now.endTime)}` : ""}</div>}
          {next && <div className={now ? "mt-0.5" : ""}><span className="font-semibold" style={{ ...mono, color: T.accent }}>NEXT</span> · {next.title} at {fmtTime(next.time)}{next.day !== (now?.day || next.day) ? ` (${fmtDay(next.day)})` : ""}</div>}
        </div>
      )}
      <button onClick={() => setOpen(true)} className="mt-3 flex items-center gap-1.5 text-[12px] font-semibold" style={{ ...body, color: T.accent }}>
        <CalendarClock size={14} /> Schedule of events
      </button>
      {open && createPortal(
        <div className="fixed inset-0 flex items-end sm:items-center justify-center" style={{ background: "rgba(0,0,0,0.5)", zIndex: 3000 }} onClick={() => setOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full flex flex-col" style={{ background: T.panel, borderRadius: "16px 16px 0 0", maxWidth: 520, maxHeight: "85vh" }}>
            <div className="flex items-center justify-between px-5 pt-4 pb-3" style={{ borderBottom: `1px solid ${T.line}` }}>
              <div className="min-w-0">
                <div className="text-[16px] font-semibold" style={{ ...display, color: T.ash }}>Schedule of events</div>
                <div className="text-[12px] truncate" style={{ ...body, color: T.ashDim }}>{ev.title}</div>
              </div>
              <button onClick={() => setOpen(false)} aria-label="Close" className="w-8 h-8 flex items-center justify-center"><X size={18} color={T.ashDim} /></button>
            </div>
            <div className="px-5 py-4 overflow-y-auto" style={{ paddingBottom: "calc(16px + env(safe-area-inset-bottom, 0px))" }}>
              <ScheduleList ev={ev} items={items} nowId={now?.id || null} />
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
