// "Your answers" on a booked Major (Phase B3, 2026-12-09): each ticket's
// registration answers with Answer now / Edit. Editable until ticket sales
// close (ticked must-ticks stay ticked); after that only blank questions
// can be filled. The server (saveRegistrationAnswers) enforces the same.
import React, { useMemo, useState } from "react";
import { ClipboardList } from "lucide-react";
import { useTheme } from "./hooks/useTheme";
import { useMyAnswers, saveRegistrationAnswers } from "./hooks/useRegistrations";
import { TicketCard } from "./TicketCheckout";
import { SELF_KEY, bookingTicketKeys, ticketCtxFromBooking, missingForTicket, pickLabel, ticketQuestionState } from "./lib/ticketCheckout";

export function MyAnswersCard({ ev, user, dependents = [], salesClosed, eventOver, organizerName }) {
  const { T, display, body } = useTheme();
  const reg = ev.registration && typeof ev.registration === "object" ? ev.registration : null;
  const { booking, regs, detailIds, loading } = useMyAnswers(ev.id, user?.uid, !!reg);
  const groups = useMemo(() => (Array.isArray(ev.selectionGroups) ? ev.selectionGroups : []).filter((g) => g && g.id && Array.isArray(g.choices)), [ev.selectionGroups]);
  const [editKey, setEditKey] = useState(null);
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // isTest: internal bookings (hosts, Atlas admins) have no form to fill in.
  if (!reg || loading || !booking || booking.isTest) return null;
  const nameOf = (key) => {
    if (key === SELF_KEY) return "You";
    const pick = (booking.attendeePicks || []).find((p) => p?.key === key);
    const dep = dependents.find((d) => d.id === key);
    return pick?.callsign || dep?.callsign || dep?.fullName || "Your child";
  };
  const tickets = bookingTicketKeys(booking, detailIds).map((key) => {
    const ctx = ticketCtxFromBooking(booking, key, groups);
    const saved = regs[key]?.answers || {};
    return { key, name: nameOf(key), tag: key === SELF_KEY ? "Adult" : "Child", ctx, saved, label: pickLabel(booking, key), missing: missingForTicket(reg, ctx, saved), editedAt: regs[key]?.editedAt };
  });
  // Nothing to show when the form asks nothing and nothing was answered.
  const anyQuestions = tickets.some((t) => ticketQuestionState(reg, { ...t.ctx, answers: t.saved }).showing.length > 0) || reg.emergencyContact === true || reg.teamAffiliation === true;
  if (tickets.length === 0 || !anyQuestions) return null;
  const totalMissing = tickets.reduce((s, t) => s + t.missing.length, 0);
  const editing = tickets.find((t) => t.key === editKey) || null;

  const openEditor = (t) => { setDraft({ ...t.saved }); setError(""); setEditKey(t.key); };
  const save = async () => {
    if (!editing) return;
    setSaving(true);
    setError("");
    try {
      await saveRegistrationAnswers(ev.id, editing.key, draft);
      setEditKey(null);
    } catch (err) {
      setError(err.message || "Couldn't save — try again.");
    } finally {
      setSaving(false);
    }
  };

  // What can't change: ticked must-ticks always; after sales close,
  // anything that already has an answer.
  const lockedIds = editing ? new Set(Object.entries(editing.saved).filter(([id, v]) => salesClosed || v === true).map(([id]) => id)) : null;
  const editState = editing ? ticketQuestionState(reg, { ...editing.ctx, answers: draft }) : null;

  return (
    <>
      <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd, outline: totalMissing ? `1.5px solid ${T.accent}` : "none", outlineOffset: -1 }}>
        <div className="flex items-center gap-2 mb-2">
          <ClipboardList size={16} color={totalMissing ? T.accent : T.ashDim} />
          <div className="text-[14px] font-semibold flex-1" style={{ ...display, color: T.ash }}>Your answers</div>
        </div>
        {totalMissing > 0 && (
          <p className="text-[12px] mb-3" style={{ ...body, color: T.accent }}>
            {organizerName || "The organizer"} needs more details: {totalMissing} {totalMissing === 1 ? "answer" : "answers"} left.
          </p>
        )}
        <div className="flex flex-col gap-2">
          {tickets.map((t) => (
            <div key={t.key} className="p-2 flex items-center gap-3" style={{ background: T.panelAlt, borderRadius: 6 }}>
              <div className="flex-1 min-w-0">
                <div className="text-[13px] font-medium truncate" style={{ ...body, color: T.ash }}>{t.name}{t.label ? ` · ${t.label}` : ""}</div>
                <div className="text-[11px]" style={{ ...body, color: t.missing.length ? T.accent : T.ashFaint }}>
                  {t.missing.length ? `${t.missing.length} ${t.missing.length === 1 ? "answer" : "answers"} left` : "All answered"}
                </div>
              </div>
              {!eventOver && (t.missing.length > 0 || !salesClosed) && (
                <button onClick={() => openEditor(t)} className="px-3 py-1.5 text-[12px] font-semibold"
                  style={{ ...body, color: t.missing.length ? T.inverse : T.accent, background: t.missing.length ? T.cta : "transparent", border: t.missing.length ? "none" : `1px solid ${T.line}`, borderRadius: 999 }}>
                  {t.missing.length ? "Answer now" : "Edit"}
                </button>
              )}
            </div>
          ))}
        </div>
        {!eventOver && !salesClosed && (
          <p className="text-[11px] mt-2" style={{ ...body, color: T.ashFaint }}>You can change your answers until ticket sales close. Ticked agreements stay ticked.</p>
        )}
      </div>

      {editing && (
        <div onClick={() => !saving && setEditKey(null)} className="fixed inset-0 flex items-end" style={{ background: "rgba(0,0,0,0.5)", zIndex: 1500 }}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-h-[85vh] overflow-y-auto p-4 flex flex-col gap-3" style={{ background: T.void, borderTopLeftRadius: 16, borderTopRightRadius: 16 }}>
            <TicketCard
              index={tickets.indexOf(editing)}
              ticket={editing}
              open
              onOpen={() => {}}
              onClose={() => setEditKey(null)}
              groups={[]}
              groupTitle={() => ""}
              picks={{}}
              onPick={() => {}}
              choiceLeft={() => Infinity}
              catalog={[]}
              addons={{}}
              onAddonQty={() => {}}
              addonLeft={() => null}
              roleKeys={editing.ctx.roleKeys}
              roleLabel=""
              reg={reg}
              showing={editState.showing}
              answers={draft}
              onAnswer={(id, value) => setDraft((prev) => {
                const next = { ...prev };
                if (value === undefined) delete next[id]; else next[id] = value;
                return next;
              })}
              copy={null}
              missingGroups={[]}
              missing={editState.missing}
              entryCents={0}
              summary=""
              disabled={saving}
              answersOnly
              lockedIds={lockedIds}
            />
            {error && <p className="text-[12px] text-center" style={{ ...body, color: T.alert }}>{error}</p>}
            <div className="flex gap-2 pb-2">
              <button onClick={() => setEditKey(null)} disabled={saving} className="flex-1 py-3 text-[13px] font-medium" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>Cancel</button>
              <button onClick={save} disabled={saving} className="flex-1 py-3 text-[13px] font-semibold" style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, opacity: saving ? 0.6 : 1 }}>
                {saving ? "Saving…" : editState.missing.length ? "Save for now" : "Save answers"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
