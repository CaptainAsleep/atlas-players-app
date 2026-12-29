// Per-ticket checkout for Majors (Phase B2, 2026-12-09). One card per ticket
// (you, then each child profile you tick): team, role, add-ons allowed for
// that role, then that ticket's registration questions with follow-ups.
// Plan: claude/atlas-phase-b-app-checkout-plan.md. Built to be reused by the
// guest checkout page (Phase C), so it takes plain props and no Firebase.
import React from "react";
import { ChevronDown, Check, Copy, Trash2 } from "lucide-react";
import { useTheme } from "./hooks/useTheme";
import { EMERGENCY_KEY, PAIRUP_KEY, isFreeAddon, addonUsable, addonAllowed, maxPerPerson } from "./lib/ticketCheckout";

const fmt = (c) => (c % 100 === 0 ? `$${c / 100}` : `$${(c / 100).toFixed(2)}`);

// DOM id for a question, so "Still needed" can jump to it.
export const questionDomId = (ticketKey, qid) => `tq-${ticketKey}-${qid}`.replace(/[^A-Za-z0-9_-]/g, "_");

function Tick({ on, T }) {
  return (
    <div className="w-5 h-5 mt-0.5 flex items-center justify-center flex-shrink-0" style={{ borderRadius: 5, border: `1.5px solid ${on ? T.good : T.line}`, background: on ? T.good : "transparent" }}>
      {on && <Check size={13} color={T.inverse} strokeWidth={3} />}
    </div>
  );
}

function Pill({ picked, disabled, onClick, children }) {
  const { T, body } = useTheme();
  return (
    <button disabled={disabled} onClick={onClick} className="px-3 py-2 text-[12px] font-semibold"
      style={{ ...body, color: picked ? T.inverse : T.ashDim, background: picked ? T.cta : T.panelAlt, borderRadius: 999, opacity: disabled ? 0.45 : 1 }}>
      {children}
    </button>
  );
}

function TextBox({ value, onChange, placeholder, multiline, type = "text", inputMode, disabled }) {
  const { T, body } = useTheme();
  const style = { ...body, color: T.ash, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 6 };
  return multiline ? (
    <textarea value={value || ""} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} rows={3} disabled={disabled}
      className="w-full px-3 py-2 text-[13px] outline-none" style={style} />
  ) : (
    <input value={value || ""} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} type={type} inputMode={inputMode} disabled={disabled}
      className="w-full px-3 py-2 text-[13px] outline-none" style={style} />
  );
}

// One registration question.
function QuestionInput({ q, value, onChange, disabled }) {
  const { T, body } = useTheme();
  switch (q.type) {
    case "short": return <TextBox value={value} onChange={onChange} disabled={disabled} />;
    case "long": return <TextBox value={value} onChange={onChange} multiline disabled={disabled} />;
    case "email": return <TextBox value={value} onChange={onChange} type="email" inputMode="email" disabled={disabled} />;
    case "phone": return <TextBox value={value} onChange={onChange} type="tel" inputMode="tel" placeholder="10-digit number" disabled={disabled} />;
    case "date": return <TextBox value={value} onChange={onChange} type="date" disabled={disabled} />;
    case "dropdown":
      return (
        <select value={value || ""} onChange={(e) => onChange(e.target.value || undefined)} disabled={disabled}
          className="w-full px-3 py-2 text-[13px] outline-none" style={{ ...body, color: T.ash, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 6 }}>
          <option value="">Choose…</option>
          {(q.options || []).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      );
    case "single":
      return (
        <div className="flex flex-wrap gap-2">
          {(q.options || []).map((o) => (
            <Pill key={o.id} picked={value === o.id} disabled={disabled} onClick={() => onChange(value === o.id ? undefined : o.id)}>{o.label}</Pill>
          ))}
        </div>
      );
    case "multi": {
      const list = Array.isArray(value) ? value : [];
      return (
        <div className="flex flex-wrap gap-2">
          {(q.options || []).map((o) => {
            const on = list.includes(o.id);
            return <Pill key={o.id} picked={on} disabled={disabled} onClick={() => onChange(on ? list.filter((x) => x !== o.id) : [...list, o.id])}>{o.label}</Pill>;
          })}
        </div>
      );
    }
    case "agree":
      return (
        <button onClick={() => onChange(value === true ? undefined : true)} disabled={disabled}
          className="w-full flex items-start gap-3 p-2 text-left" style={{ background: value === true ? T.tintGood : T.panelAlt, borderRadius: 6 }}>
          <Tick on={value === true} T={T} />
          <div className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>{q.tickLabel || "I agree"}</div>
        </button>
      );
    default: return null;
  }
}

// Collapsed one-liner: "Ticket 1 · You · SKN · Rifleman" + status.
function CollapsedTicket({ index, ticket, summary, neededCount, onOpen }) {
  const { T, display, body } = useTheme();
  return (
    <button onClick={onOpen} className="w-full p-4 flex items-center gap-3 text-left" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
      <div className="flex-1 min-w-0">
        <div className="text-[13px] font-semibold truncate" style={{ ...display, color: T.ash }}>
          Ticket {index + 1} · {ticket.name}{summary ? ` · ${summary}` : ""}
        </div>
        <div className="text-[12px]" style={{ ...body, color: neededCount ? T.accent : T.good }}>
          {neededCount ? `${neededCount} ${neededCount === 1 ? "answer" : "answers"} left · Finish` : "All answers done · Edit"}
        </div>
      </div>
      <span className="px-2 py-0.5 text-[10px] font-semibold uppercase" style={{ ...body, color: T.ashDim, background: T.panelAlt, borderRadius: 999 }}>{ticket.tag}</span>
      <ChevronDown size={16} color={T.ashDim} />
    </button>
  );
}

/**
 * One ticket. Props (all plain data + callbacks):
 *  index, ticket {key, name, tag "Adult"|"Child"}, open, onOpen, onClose
 *  groups (active groups for this ticket's picks), groupTitle(g), picks, onPick(g, choiceId|null),
 *  choiceLeft(g, c) -> seats left for THIS ticket (Infinity = uncapped)
 *  hideLeft -> the host hides attendance: show "Full" but never "N left"
 *  catalog (add-ons), addons {id: qty}, onAddonQty(id, qty), addonLeft(item) -> stock left for this ticket (null = unlimited)
 *  roleKeys, roleLabel (picked role's name, for "not available for X")
 *  reg, showing (visibleQuestions result), answers (effective), onAnswer(id, value)
 *  copy: null | { on, from, count, onToggle } ("Same answers as …")
 *  missingGroups [g], missing [{id,label,sectionTitle}], entryCents, summary
 *  answersOnly: after booking — questions only (no team/role/add-ons/copy)
 *  lockedIds: Set of question ids that can't change (ticked must-ticks;
 *             everything already answered once ticket sales close)
 *  topSlot: shown under the header (guest checkout: who the ticket is for)
 *  onRemove: shows a red "Remove this ticket" button on the open card
 */
// Fixed destructive red — not T.alert, which is orange/yellow in some skins.
const REMOVE_RED = "#D63027";

export function TicketCard(props) {
  const { T, display, body, mono } = useTheme();
  const { index, ticket, open, onOpen, onClose, groups, groupTitle, picks, onPick, choiceLeft, hideLeft = false, catalog, addons, onAddonQty, addonLeft,
    roleKeys, roleLabel, reg, showing, answers, onAnswer, copy, missingGroups, missing, entryCents, summary, disabled, answersOnly = false, lockedIds = null,
    topSlot = null, onRemove = null } = props;
  const neededCount = missingGroups.length + missing.length;
  const locked = (id) => !!lockedIds && lockedIds.has(id);
  if (!open) return <CollapsedTicket index={index} ticket={ticket} summary={summary} neededCount={neededCount} onOpen={onOpen} />;

  const usable = (catalog || []).filter(addonUsable);
  const copiedIds = copy?.on ? copy.ids : null;
  let lastSection = null;
  const jump = (id) => {
    const el = document.getElementById(questionDomId(ticket.key, id));
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <div className="p-4 flex flex-col gap-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
      <button onClick={onClose} className="flex items-center gap-2 text-left w-full">
        <div className="flex-1 min-w-0">
          <div className="text-[15px] font-semibold truncate" style={{ ...display, color: T.ash }}>Ticket {index + 1} · {ticket.name}</div>
          {entryCents > 0 && <div className="text-[11px]" style={{ ...mono, color: T.ashFaint }}>{fmt(entryCents)} ticket</div>}
        </div>
        <span className="px-2 py-0.5 text-[10px] font-semibold uppercase" style={{ ...body, color: T.ashDim, background: T.panelAlt, borderRadius: 999 }}>{ticket.tag}</span>
        <ChevronDown size={16} color={T.ashDim} style={{ transform: "rotate(180deg)" }} />
      </button>
      {onRemove && (
        <button onClick={onRemove} disabled={disabled}
          className="self-start -mt-1 flex items-center gap-1.5 px-3 py-2 text-[13px] font-semibold disabled:opacity-50"
          style={{ ...body, color: REMOVE_RED, background: "rgba(214,48,39,0.10)", border: `1px solid ${REMOVE_RED}`, borderRadius: T.rCard }}>
          <Trash2 size={14} color={REMOVE_RED} /> Remove this ticket
        </button>
      )}
      {topSlot}

      {!answersOnly && groups.map((g) => {
        const isMissing = missingGroups.some((m) => m.id === g.id);
        return (
          <div key={g.id} id={questionDomId(ticket.key, `g_${g.id}`)}>
            <div className="text-[12px] font-semibold mb-2" style={{ ...body, color: isMissing ? T.accent : T.ash }}>{groupTitle(g)}{g.required ? "" : " (optional)"}</div>
            <div className="flex flex-wrap gap-2">
              {g.choices.map((c) => {
                const picked = picks[g.id] === c.id;
                const left = choiceLeft(g, c);
                const full = !picked && left <= 0;
                const extra = c.priceCents > 0 ? ` +${fmt(c.priceCents)}` : "";
                const note = full ? " · Full" : !hideLeft && left !== Infinity && left <= 5 ? ` · ${left} left` : "";
                return (
                  <Pill key={c.id} picked={picked} disabled={disabled || full}
                    onClick={() => onPick(g, picked ? (g.required ? c.id : null) : c.id)}>
                    {c.label}{extra}{note}
                  </Pill>
                );
              })}
            </div>
          </div>
        );
      })}

      {!answersOnly && usable.length > 0 && (
        <div>
          <div className="text-[12px] font-semibold mb-2" style={{ ...body, color: T.ash }}>Add-ons</div>
          <div className="flex flex-col gap-2">
            {usable.map((item) => {
              const allowed = addonAllowed(item, roleKeys);
              const qty = addons[item.id] || 0;
              const left = addonLeft(item);
              const cap = Math.min(maxPerPerson(item), left == null ? Infinity : qty + left);
              const priceText = isFreeAddon(item) ? "Free" : fmt(item.priceCents);
              return (
                <div key={item.id} className="p-2 flex items-center gap-3" style={{ background: qty > 0 ? T.tintGood : T.panelAlt, borderRadius: 6, opacity: allowed ? 1 : 0.55 }}>
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>{item.name} · {priceText}</div>
                    {!allowed ? (
                      <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>{roleLabel ? `Not available for ${roleLabel}` : "Pick a role first"}</div>
                    ) : left === 0 && qty === 0 ? (
                      <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>Sold out</div>
                    ) : item.includes ? (
                      <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>{item.includes}</div>
                    ) : null}
                  </div>
                  {allowed && (maxPerPerson(item) === 1 ? (
                    <button disabled={disabled || (qty === 0 && cap < 1)} onClick={() => onAddonQty(item.id, qty ? 0 : 1)} aria-label={`Add ${item.name}`}>
                      <Tick on={qty > 0} T={T} />
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button disabled={disabled || qty === 0} onClick={() => onAddonQty(item.id, qty - 1)} className="w-7 h-7 text-[15px] font-semibold" style={{ ...body, color: T.ash, background: T.panel, borderRadius: 999 }}>−</button>
                      <span className="text-[13px] w-4 text-center" style={{ ...mono, color: T.ash }}>{qty}</span>
                      <button disabled={disabled || qty >= cap} onClick={() => onAddonQty(item.id, qty + 1)} className="w-7 h-7 text-[15px] font-semibold" style={{ ...body, color: T.ash, background: T.panel, borderRadius: 999, opacity: qty >= cap ? 0.45 : 1 }}>+</button>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!answersOnly && copy && (
        <button onClick={copy.onToggle} disabled={disabled} className="w-full flex items-start gap-3 p-2 text-left" style={{ background: copy.on ? T.tintGood : T.panelAlt, borderRadius: 6 }}>
          <Tick on={copy.on} T={T} />
          <div className="text-[12px]" style={{ ...body, color: T.ash }}>
            <div className="font-semibold flex items-center gap-1"><Copy size={12} /> Same answers as {copy.from}</div>
            <div style={{ color: T.ashDim }}>
              {copy.on ? `${copy.count} ${copy.count === 1 ? "answer" : "answers"} copied. Untick to change them here.` : "Copies their answers to the general questions. Role and add-on questions stay per ticket."}
            </div>
          </div>
        </button>
      )}

      {showing.map(({ question: q, sectionTitle }) => {
        const header = sectionTitle && sectionTitle !== lastSection ? sectionTitle : null;
        lastSection = sectionTitle;
        const isCopied = !!copiedIds && copiedIds.has(q.id);
        const isMissing = missing.some((m) => m.id === q.id);
        return (
          <React.Fragment key={q.id}>
            {header && <div className="text-[10px] font-semibold uppercase pt-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.08em" }}>{header}</div>}
            <div id={questionDomId(ticket.key, q.id)}>
              <div className="text-[13px] font-medium mb-1 whitespace-pre-line" style={{ ...body, color: isMissing ? T.accent : T.ash }}>
                {q.label}{q.required || q.type === "agree" ? "" : " (optional)"}
              </div>
              {q.help && <div className="text-[11px] mb-2 whitespace-pre-line" style={{ ...body, color: T.ashFaint }}>{q.help}</div>}
              {q.link?.url && /^https?:\/\//i.test(q.link.url) && (
                <a href={q.link.url} target="_blank" rel="noopener noreferrer" className="inline-block text-[12px] font-semibold mb-2 underline" style={{ ...body, color: T.accent }}>{q.link.label || "Open link"}</a>
              )}
              {isCopied
                ? <div className="text-[12px]" style={{ ...body, color: T.ashDim }}>{answers[q.id] === undefined ? "Answer this on Ticket 1" : `Copied from ${copy.from}`}</div>
                : <QuestionInput q={q} value={answers[q.id]} onChange={(v) => onAnswer(q.id, v)} disabled={disabled || locked(q.id)} />}
              {locked(q.id) && q.type !== "agree" && <div className="text-[11px] mt-1" style={{ ...body, color: T.ashFaint }}>Can't be changed after ticket sales close.</div>}
            </div>
          </React.Fragment>
        );
      })}

      {reg?.emergencyContact === true && (
        <div id={questionDomId(ticket.key, EMERGENCY_KEY)}>
          <div className="text-[13px] font-medium mb-1" style={{ ...body, color: missing.some((m) => m.id === EMERGENCY_KEY) ? T.accent : T.ash }}>Emergency contact</div>
          <div className="flex flex-col gap-2">
            {[["name", "Name"], ["phone", "Phone (10 digits)"], ["relationship", "Relationship"]].map(([k, ph]) => (
              <TextBox key={k} value={answers[EMERGENCY_KEY]?.[k]} placeholder={ph} type={k === "phone" ? "tel" : "text"} disabled={disabled || locked(EMERGENCY_KEY)}
                onChange={(v) => onAnswer(EMERGENCY_KEY, { ...(answers[EMERGENCY_KEY] || {}), [k]: v })} />
            ))}
          </div>
        </div>
      )}

      {reg?.teamAffiliation === true && (
        <div id={questionDomId(ticket.key, PAIRUP_KEY)}>
          <div className="text-[13px] font-medium mb-1" style={{ ...body, color: T.ash }}>Team or friends to be paired with (optional)</div>
          <TextBox value={answers[PAIRUP_KEY]} onChange={(v) => onAnswer(PAIRUP_KEY, v)} placeholder="e.g. WhiteHorse" disabled={disabled || locked(PAIRUP_KEY)} />
        </div>
      )}

      {neededCount > 0 && (
        <div className="p-3" style={{ background: T.panelAlt, borderRadius: 6 }}>
          <div className="text-[12px] font-semibold mb-1" style={{ ...body, color: T.accent }}>Still needed on this ticket</div>
          <ul className="flex flex-col gap-1">
            {missingGroups.map((g) => (
              <li key={g.id}><button onClick={() => jump(`g_${g.id}`)} className="text-[12px] text-left underline" style={{ ...body, color: T.ashDim }}>{groupTitle(g)}</button></li>
            ))}
            {missing.map((m) => (
              <li key={m.id}>
                <button onClick={() => jump(m.id)} className="text-[12px] text-left underline" style={{ ...body, color: T.ashDim }}>
                  {m.sectionTitle ? `${m.sectionTitle}: ` : ""}{m.label.length > 80 ? `${m.label.slice(0, 80)}…` : m.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
