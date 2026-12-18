// Guest checkout page (Phase C, 2026-12-10). Plan:
// claude/atlas-phase-c-guest-checkout-plan.md; design review 2026-12-08
// (canvas 9QJaT7xdBuASZ5gBvpMhUu). Buy a verified organizer's Major without
// the app: up to 5 tickets, each with its own team, role, add-ons and
// answers (the app's TicketCard), one payment. The server
// (createGuestCheckout) checks everything again; nothing is booked until
// Stripe confirms the payment.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, Plus, ExternalLink } from "lucide-react";
import { collection, doc, getDoc, getDocs } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "../lib/firebase";
import { useTheme } from "../hooks/useTheme";
import { TicketCard, questionDomId } from "../TicketCheckout";
import { prunePicks, roleKeysFor, missingGroupsFor, ticketEntryCents, picksLabel, pruneAddons, addonsCents, playerFeeCents,
  copyableQuestionIds, effectiveAnswers, ticketQuestionState, pickedChoice, activeGroupsFor, applyDiscount } from "../lib/ticketCheckout";
import { readYouthRules, childYouthStatus } from "../lib/youthRules";
import { currentPriceText } from "../lib/eventClose";
import { eventLinkList } from "../lib/eventLinks";
import { hasVenueWaiver } from "../lib/venueWaiver";
import { GUARDIAN_NOTICE_TEXT, guardianAbsentNoticeText } from "../lib/waiverText";
import { CURRENT_TERMS_VERSION, TERMS_OF_USE, PRIVACY_POLICY } from "../legalText";

const MAX_TICKETS = 5;
const fmt = (c) => (c % 100 === 0 ? `$${c / 100}` : `$${(c / 100).toFixed(2)}`);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phoneOk = (p) => { let d = String(p || "").replace(/\D/g, ""); if (d.length === 11 && d[0] === "1") d = d.slice(1); return d.length === 10 && d[0] !== "0" && d[0] !== "1"; };
function ageOn(dob, onDate) {
  const a = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob || ""); const b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(onDate || "");
  if (!a || !b) return null;
  let age = +b[1] - +a[1];
  if (+b[2] < +a[2] || (+b[2] === +a[2] && +b[3] < +a[3])) age -= 1;
  return age >= 0 && +a[1] > 1900 ? age : null;
}
function formatDates(d, e) {
  if (!d) return "";
  const o = { weekday: "short", month: "short", day: "numeric" };
  const s = new Date(`${d}T00:00:00`).toLocaleDateString("en-US", o);
  return e && e !== d ? `${s} – ${new Date(`${e}T00:00:00`).toLocaleDateString("en-US", { ...o, year: "numeric" })}` : s;
}
const newTicket = (n, kind = "adult") => ({ key: `t${n}`, kind, isBuyer: false, firstName: "", lastName: "", email: "", phone: "", dob: "", parentKey: "buyer", picks: {}, addons: {}, answers: {}, copy: false });

function useWide(px) {
  const [w, setW] = useState(() => typeof window !== "undefined" && window.innerWidth >= px);
  useEffect(() => {
    const f = () => setW(window.innerWidth >= px);
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, [px]);
  return w;
}

function Field({ label, value, onChange, type = "text", placeholder, invalid, id, inputMode, autoComplete, hint }) {
  const { T, body } = useTheme();
  return (
    <label className="block" id={id}>
      <span className="text-[12px] font-medium" style={{ ...body, color: invalid ? T.accent : T.ashDim }}>{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} type={type} placeholder={placeholder} inputMode={inputMode} autoComplete={autoComplete}
        className="w-full mt-1 px-3 py-2 text-[14px] outline-none"
        style={{ ...body, color: T.ash, background: T.panelAlt, border: `1px solid ${invalid ? T.accent : T.line}`, borderRadius: 6 }} />
      {hint && <span className="block text-[12px] mt-1" style={{ ...body, color: T.accent }}>{hint}</span>}
    </label>
  );
}

function Seg({ options, value, onChange }) {
  const { T, body } = useTheme();
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)} className="px-3 py-2 text-[13px] font-semibold"
          style={{ ...body, color: value === o.value ? T.inverse : T.ashDim, background: value === o.value ? T.cta : T.panelAlt, borderRadius: 999 }}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Tick({ on, onClick, children, id }) {
  const { T, body } = useTheme();
  return (
    <button id={id} onClick={onClick} className="w-full flex items-start gap-3 p-3 text-left" style={{ background: on ? T.tintGood : T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
      <div className="w-5 h-5 mt-0.5 flex items-center justify-center flex-shrink-0" style={{ borderRadius: 5, border: `1.5px solid ${on ? T.good : T.line}`, background: on ? T.good : "transparent" }}>
        {on && <Check size={13} color={T.inverse} strokeWidth={3} />}
      </div>
      <div className="text-[13px]" style={{ ...body, color: T.ash }}>{children}</div>
    </button>
  );
}

// Waivers on the guest page (2026-12-18, Michael; plan:
// claude/atlas-guest-checkout-waivers-plan.md). The buyer signs each waiver
// (venue first, then event) for everyone on the order: scroll to the end,
// tick, type their full name. The server re-checks name and version; the
// webhook writes the signatures once payment clears.
const nameKey = (s) => String(s || "").normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
function WaiverStep({ id, title, text, open, onOpen, signedBy, onSign, onUndo, buyerName, coveredNames, hasKids, disabled }) {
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
        <p className="text-[12px] mt-1" style={{ ...body, color: T.ashDim }}>Signed by {signedBy} for everyone on this order. <button onClick={onUndo} disabled={disabled} className="underline" style={{ color: T.accent }}>Sign again</button></p>
      )}
      {open && !signedBy && (
        <div className="flex flex-col gap-3 mt-3">
          <div ref={boxRef} onScroll={(e) => { const el = e.target; if (el.scrollHeight - el.scrollTop - el.clientHeight < 20) setRead(true); }}
            className="text-[13px] px-3 py-2 overflow-y-auto" style={{ ...body, color: T.ashDim, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 6, maxHeight: 300, whiteSpace: "pre-wrap" }}>
            {text}
          </div>
          {!read && <p className="text-[12px]" style={{ color: T.accent }}>Scroll to the end of the waiver to continue.</p>}
          <div className="text-[12px]" style={{ ...body, color: T.ash }}>
            <div className="font-semibold mb-1">You're signing for everyone on this order:</div>
            <ul className="pl-5" style={{ listStyle: "disc", color: T.ashDim }}>{coveredNames.map((n, i) => <li key={i}>{n}</li>)}</ul>
          </div>
          {hasKids && <p className="text-[12px]" style={{ ...body, color: T.ashDim }}>{GUARDIAN_NOTICE_TEXT}</p>}
          <button onClick={() => read && setAgreed((x) => !x)} disabled={!read} className="w-full flex items-start gap-3 text-left" style={{ opacity: read ? 1 : 0.5 }}>
            <div className="w-5 h-5 mt-0.5 flex items-center justify-center flex-shrink-0" style={{ borderRadius: 5, border: `1.5px solid ${agreed ? T.good : T.line}`, background: agreed ? T.good : "transparent" }}>
              {agreed && <Check size={13} color={T.inverse} strokeWidth={3} />}
            </div>
            <div className="text-[13px]" style={{ ...body, color: T.ash }}>I have read this waiver and agree to it for myself and on behalf of everyone listed above.</div>
          </button>
          <div>
            <label className="text-[12px] font-medium block mb-1" style={{ color: T.ashDim }}>Type your full name to sign{buyerName.trim() ? ` (${buyerName.trim()})` : ""}</label>
            <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="name" placeholder={buyerName.trim() || "Your full name"}
              className="w-full px-3 py-2.5 text-[14px] outline-none" style={{ ...body, color: T.ash, background: T.panelAlt, border: `1px solid ${typed && !nameOk ? T.alert : T.line}`, borderRadius: 6 }} />
            {!buyerName.trim() && <p className="text-[12px] mt-1" style={{ color: T.accent }}>Fill in your name under Your details first.</p>}
            {buyerName.trim() && typed && !nameOk && <p className="text-[12px] mt-1" style={{ color: T.alert }}>Type your name as it appears under Your details: {buyerName.trim()}.</p>}
          </div>
          <button onClick={() => onSign(typed.trim())} disabled={!canSign} className="px-5 py-2.5 text-[14px] font-semibold self-start" style={{ ...display, color: T.inverse, background: T.cta, borderRadius: 999, opacity: canSign ? 1 : 0.5 }}>Sign</button>
        </div>
      )}
    </div>
  );
}

export default function GuestCheckout({ appCheckReady }) {
  const { T, display, body, mono } = useTheme();
  const params = new URLSearchParams(window.location.search);
  const eventId = params.get("e") || "";
  const paidId = params.get("paid");
  // Back from Stripe's "back" link (cancel_url): nothing was charged.
  const cancelled = params.get("cancelled") === "1";
  const wide = useWide(1024);

  const [ev, setEv] = useState(null);
  const [info, setInfo] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [bookings, setBookings] = useState([]);
  useEffect(() => {
    if (!eventId) { setLoadError("missing"); return; }
    (async () => {
      try {
        const [snap, res] = await Promise.all([getDoc(doc(db, "events", eventId)), httpsCallable(functions, "getGuestCheckoutInfo")({ eventId })]);
        if (!snap.exists()) { setLoadError("missing"); return; }
        setEv({ id: snap.id, ...snap.data() });
        setInfo(res.data || {});
        getDocs(collection(db, "events", eventId, "bookings")).then((s) => setBookings(s.docs.map((d) => d.data()))).catch(() => {});
      } catch (err) {
        console.error("guest page load:", err);
        setLoadError("failed");
      }
    })();
  }, [eventId]);

  const [buyer, setBuyer] = useState({ firstName: "", lastName: "", email: "", phone: "" });
  const [tickets, setTickets] = useState([{ ...newTicket(1), isBuyer: true }]);
  const [openKey, setOpenKey] = useState("t1");
  const [guardianOnSite, setGuardianOnSite] = useState(false);
  const [fullFaceAck, setFullFaceAck] = useState(false);
  const [rulesAgreed, setRulesAgreed] = useState(false);
  const [showRules, setShowRules] = useState(false);
  // Legal review 2026-12-13: guest buyers agree to the Terms and Privacy
  // Policy (including no refunds) the same way app users do. The server
  // refuses an order without it and keeps the version they agreed to.
  const [termsAgreed, setTermsAgreed] = useState(false);
  const [showLegal, setShowLegal] = useState(null); // null | "terms" | "privacy"
  const [codeInput, setCodeInput] = useState("");
  const [code, setCode] = useState(null);
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeError, setCodeError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [checkoutUrl, setCheckoutUrl] = useState(null);
  // Waivers signed on this page: { venue|event: { signedName, version, rosterKey } }.
  const [signed, setSigned] = useState({});
  const [openWaiver, setOpenWaiver] = useState(null);
  const [absentAck, setAbsentAck] = useState(false);

  const groups = useMemo(() => (Array.isArray(ev?.selectionGroups) ? ev.selectionGroups : []).filter((g) => g && g.id && Array.isArray(g.choices) && g.choices.length), [ev]);
  const catalog = Array.isArray(ev?.rentals) ? ev.rentals : [];
  const reg = ev?.registration && typeof ev.registration === "object" ? ev.registration : null;
  const copyIds = useMemo(() => copyableQuestionIds(reg), [reg]);
  const youth = readYouthRules(ev || {});
  const rules = Array.isArray(ev?.rules) ? ev.rules.filter(Boolean) : [];
  const basePriceCents = ev ? Math.round(parseFloat(String(currentPriceText(ev, ev.venueState) || "").replace(/[^0-9.]/g, "")) * 100) || 0 : 0;
  const groupTitle = (g) => {
    if (g.kind === "team") return "Team";
    if (g.kind === "role") { const tg = groups.find((x) => x.id === g.showIf?.groupId); const team = tg?.choices.find((c) => c.id === g.showIf?.choiceId); return team ? `Role · ${team.label}` : "Role"; }
    return g.label;
  };

  // Seats taken per choice (public bookings; the server re-checks).
  const taken = useMemo(() => {
    const out = {};
    bookings.forEach((b) => {
      if (Array.isArray(b.attendeePicks) && b.attendeePicks.length) b.attendeePicks.forEach((p) => (p.selections || []).forEach((x) => { const k = `${x.groupId}:${x.choiceId}`; out[k] = (out[k] || 0) + 1; }));
      else (b.selections || []).forEach((x) => { const k = `${x.groupId}:${x.choiceId}`; out[k] = (out[k] || 0) + Math.max(1, Number(b.attendeeCount) || 1); });
    });
    return out;
  }, [bookings]);
  const addonBooked = useMemo(() => {
    const out = {};
    bookings.forEach((b) => (b.selectedRentals || []).forEach((r) => { if (r?.id) out[r.id] = (out[r.id] || 0) + (Number.isInteger(r.qty) && r.qty > 0 ? r.qty : 1); }));
    return out;
  }, [bookings]);

  const upd = (key, fn) => setTickets((prev) => prev.map((t) => (t.key === key ? fn(t) : t)));
  const adultsForParent = tickets.filter((t) => t.kind === "adult" && !t.isBuyer);
  const nameOf = (t) => (t.isBuyer ? (buyer.firstName ? `${buyer.firstName} (you)` : "You") : t.firstName || (t.kind === "child" ? "Child" : "Adult"));

  const views = tickets.map((t, i) => {
    const p0 = { ...t.picks };
    groups.forEach((g) => { if (g.kind === "team" && g.required && g.choices.length === 1 && !p0[g.id]) p0[g.id] = g.choices[0].id; });
    const picks = prunePicks(groups, p0);
    const roleKeys = roleKeysFor(groups, picks);
    const addons = pruneAddons(catalog, roleKeys, t.addons);
    const copying = i > 0 && t.copy && copyIds.size > 0;
    const answers = copying ? effectiveAnswers(reg, t.answers, tickets[0].answers, true) : t.answers;
    // Guest checkout also asks "guest only" questions (the app skips them).
    const qs = ticketQuestionState(reg, { roleKeys, addonIds: Object.keys(addons), answers }, { app: false });
    const roleGroup = activeGroupsFor(groups, picks).find((g) => g.kind === "role");
    // Who-is-this-for details still needed.
    const det = [];
    const dom = (f) => questionDomId(t.key, `p_${f}`);
    if (!t.isBuyer) {
      if (!t.firstName.trim()) det.push({ id: dom("first"), label: "First name" });
      if (!t.lastName.trim()) det.push({ id: dom("last"), label: "Last name" });
      if (t.kind === "adult" && !EMAIL_RE.test(t.email.trim())) det.push({ id: dom("email"), label: "Email" });
      if (t.kind === "adult" && !phoneOk(t.phone)) det.push({ id: dom("phone"), label: "Phone" });
    }
    const age = ageOn(t.dob, ev?.date);
    if (age === null) det.push({ id: dom("dob"), label: "Date of birth" });
    else if (t.kind === "adult" && age < 18) det.push({ id: dom("dob"), label: "Under 18 on the event date: make this a child ticket" });
    else if (t.kind === "child" && age >= 18) det.push({ id: dom("dob"), label: "18+ on the event date: make this an adult ticket" });
    else if (t.kind === "child" && childYouthStatus(age, youth).blocked) det.push({ id: dom("dob"), label: `Under this event's minimum age` });
    const st = t.kind === "child" && age !== null ? childYouthStatus(age, youth) : {};
    return {
      ...t, index: i, picks, roleKeys, addons, answers, copying, ...qs, det, age,
      needsGuardian: !!st.needsGuardian, fullFace: !!st.needsFullFace,
      missingGroups: missingGroupsFor(groups, picks),
      entryCents: ticketEntryCents(basePriceCents, groups, picks),
      addonCents: addonsCents(catalog, addons),
      summary: picksLabel(groups, picks),
      roleLabel: roleGroup ? pickedChoice(roleGroup, picks)?.label || "" : "",
      name: nameOf(t),
      tag: t.kind === "child" ? "Child" : "Adult",
    };
  });

  // Duplicate adult emails (each adult needs their own).
  const adultEmails = [buyer.email.trim().toLowerCase(), ...views.filter((v) => v.kind === "adult" && !v.isBuyer).map((v) => v.email.trim().toLowerCase())].filter(Boolean);
  const dupEmail = new Set(adultEmails).size !== adultEmails.length;
  // Which emails are repeated, so both fields can say so.
  const emailCounts = adultEmails.reduce((m, e) => m.set(e, (m.get(e) || 0) + 1), new Map());
  const isDupEmail = (e) => (emailCounts.get(String(e || "").trim().toLowerCase()) || 0) > 1;
  const DUP_EMAIL_HINT = "Each adult needs their own email. If this ticket is yours, choose \"Me\" instead.";
  const buyerPlaying = views.some((v) => v.isBuyer);
  const guardianNeeded = views.some((v) => v.kind === "child" && v.needsGuardian && (v.parentKey === "buyer" ? !buyerPlaying : false));
  const fullFaceNeeded = views.some((v) => v.fullFace);

  // Waivers (venue first, then the event's). A signature covers the order as
  // it stood when signed: changing who's on it asks for a new signature.
  const buyerFullName = `${buyer.firstName.trim()} ${buyer.lastName.trim()}`.trim();
  const waiverSteps = [
    ...(ev && hasVenueWaiver(ev) ? [{ kind: "venue", title: `Venue Waiver${ev.venueWaiver.venueName ? ` · ${ev.venueWaiver.venueName}` : ""}`, w: ev.venueWaiver }] : []),
    ...(ev?.waiver ? [{ kind: "event", title: "Event Waiver", w: ev.waiver }] : []),
  ];
  const rosterKey = JSON.stringify([nameKey(buyerFullName), views.map((v) => [v.kind, v.isBuyer, nameKey(v.firstName), nameKey(v.lastName), v.parentKey || null])]);
  const signedOk = (s) => { const x = signed[s.kind]; return !!x && x.rosterKey === rosterKey && x.version === (s.w.version ?? null) && nameKey(x.signedName) === nameKey(buyerFullName); };
  const coveredNames = views.map((v) => (v.isBuyer ? `${buyerFullName || "You"} (you)` : `${`${v.firstName.trim()} ${v.lastName.trim()}`.trim() || (v.kind === "child" ? "Child" : "Adult")}${v.kind === "child" ? " (child)" : ""}`));
  if (!buyerPlaying && views.some((v) => v.kind === "child" && v.parentKey === "buyer") && buyerFullName) coveredNames.unshift(`${buyerFullName} (you, parent, not playing)`);
  const hasKids = views.some((v) => v.kind === "child");
  const absentNeeded = !buyerPlaying && views.some((v) => v.kind === "child" && v.parentKey === "buyer");

  // Money (same math as the server: ticketFees / applyDiscount).
  const combined = (() => {
    const m = new Map();
    views.forEach((v) => Object.entries(v.addons).forEach(([id, qty]) => {
      const item = catalog.find((r) => r.id === id); if (!item) return;
      const cur = m.get(id) || { id, name: item.name, priceCents: item.priceCents > 0 ? item.priceCents : 0, qty: 0 };
      cur.qty += qty; m.set(id, cur);
    }));
    return [...m.values()];
  })();
  const disc = code ? applyDiscount({ entries: views.map((v) => v.entryCents), addons: combined, code }) : null;
  const entries = disc ? disc.entries : views.map((v) => v.entryCents);
  const ticketsCents = entries.reduce((s, e) => s + e, 0);
  const addonTotal = disc ? disc.addons.reduce((s, a) => s + a.priceCents * a.qty, 0) : combined.reduce((s, a) => s + a.priceCents * a.qty, 0);
  const feeCents = playerFeeCents({ feeModel: ev?.feeModel, entries, rentalsCents: addonTotal });
  const totalCents = ticketsCents + addonTotal + feeCents;

  // Everything still needed, in order.
  const buyerNeeds = [
    ...(!buyer.firstName.trim() ? [{ ticketKey: null, domId: "g-buyer-first", label: "Your first name" }] : []),
    ...(!buyer.lastName.trim() ? [{ ticketKey: null, domId: "g-buyer-last", label: "Your last name" }] : []),
    ...(!EMAIL_RE.test(buyer.email.trim()) ? [{ ticketKey: null, domId: "g-buyer-email", label: "Your email" }] : []),
    ...(!phoneOk(buyer.phone) ? [{ ticketKey: null, domId: "g-buyer-phone", label: "Your phone" }] : []),
  ];
  const needs = [
    ...buyerNeeds,
    ...views.flatMap((v) => [
      ...v.det.map((d) => ({ ticketKey: v.key, domId: d.id, label: d.label })),
      ...v.missingGroups.map((g) => ({ ticketKey: v.key, domId: questionDomId(v.key, `g_${g.id}`), label: groupTitle(g) })),
      ...v.missing.map((m) => ({ ticketKey: v.key, domId: questionDomId(v.key, m.id), label: m.label })),
    ]),
    ...(dupEmail ? [{ ticketKey: null, domId: "g-buyer-email", label: "Each adult needs their own email" }] : []),
    ...(guardianNeeded && !guardianOnSite ? [{ ticketKey: null, domId: "g-guardian", label: "Guardian on site" }] : []),
    ...(fullFaceNeeded && !fullFaceAck ? [{ ticketKey: null, domId: "g-fullface", label: "Full face protection" }] : []),
    ...waiverSteps.filter((s) => !signedOk(s)).map((s) => ({ ticketKey: null, domId: `g-waiver-${s.kind}`, label: `Sign the ${s.kind === "venue" ? "venue" : "event"} waiver` })),
    ...(absentNeeded && !absentAck ? [{ ticketKey: null, domId: "g-absent", label: "Confirm you're not playing" }] : []),
    ...(rules.length && !rulesAgreed ? [{ ticketKey: null, domId: "g-rules", label: "Agree to the event rules" }] : []),
    ...(!termsAgreed ? [{ ticketKey: null, domId: "g-terms", label: "Agree to the Terms of Use" }] : []),
  ];
  const goTo = (n) => {
    if (n.ticketKey) setOpenKey(n.ticketKey);
    setTimeout(() => document.getElementById(n.domId)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
  };

  const choiceLeftFor = (key) => (g, c) => {
    if (typeof c.capacity !== "number") return Infinity;
    return c.capacity - (taken[`${g.id}:${c.id}`] || 0) - views.filter((v) => v.key !== key && v.picks[g.id] === c.id).length;
  };
  const addonLeftFor = (key) => (item) => {
    const stock = Number.isInteger(item.quantity) && item.quantity >= 0 ? item.quantity : null;
    if (stock == null) return null;
    return Math.max(0, stock - (addonBooked[item.id] || 0) - views.reduce((s, v) => s + (v.key !== key ? v.addons[item.id] || 0 : 0), 0));
  };

  const addTicket = (kind) => {
    if (tickets.length >= MAX_TICKETS) return;
    const n = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((i) => !tickets.some((t) => t.key === `t${i}`));
    const t = newTicket(n, kind);
    setTickets((prev) => [...prev, t]);
    setOpenKey(t.key);
  };
  const removeTicket = (key) => {
    setTickets((prev) => prev.filter((t) => t.key !== key).map((t) => (t.parentKey === key ? { ...t, parentKey: "buyer" } : t)));
    if (openKey === key) setOpenKey(null);
  };

  const applyCode = async () => {
    if (!codeInput.trim()) return;
    setCodeBusy(true); setCodeError("");
    try {
      const res = await httpsCallable(functions, "previewGuestDiscountCode")({ eventId, code: codeInput.trim(), email: buyer.email.trim() });
      if (res.data?.ok) { setCode(res.data); setCodeInput(""); } else setCodeError(res.data?.reason || "That code isn't recognized.");
    } catch (err) {
      setCodeError(err.message || "Couldn't check that code.");
    } finally { setCodeBusy(false); }
  };

  const pay = async () => {
    if (needs.length) { goTo(needs[0]); return; }
    setBusy(true); setError("");
    try {
      const res = await httpsCallable(functions, "createGuestCheckout")({
        eventId,
        buyer: { firstName: buyer.firstName.trim(), lastName: buyer.lastName.trim(), email: buyer.email.trim(), phone: buyer.phone },
        tickets: views.map((v) => ({
          key: v.key, kind: v.kind, isBuyer: v.isBuyer,
          firstName: v.firstName.trim(), lastName: v.lastName.trim(), email: v.email.trim(), phone: v.phone, dob: v.dob,
          parentKey: v.kind === "child" ? v.parentKey : null,
          selections: v.picks,
          addons: Object.entries(v.addons).map(([id, qty]) => ({ id, qty })),
          answers: v.answers,
        })),
        guardianOnSite, fullFaceAck, rulesAgreed,
        termsAgreed, termsVersion: CURRENT_TERMS_VERSION,
        discountCode: disc?.discountCents > 0 ? code.key : null,
        waiversOnPage: true,
        signatures: {
          ...Object.fromEntries(waiverSteps.map((s) => [s.kind, { signedName: signed[s.kind]?.signedName || "", version: s.w.version ?? null }])),
          absentAck: absentNeeded && absentAck,
        },
      });
      setCheckoutUrl(res.data.url);
    } catch (err) {
      const msg = String(err.message || "");
      setError(msg && !/^internal$/i.test(msg) ? msg : "Couldn't start checkout. Try again.");
      if (code && /code/i.test(msg)) setCode(null);
    } finally { setBusy(false); }
  };

  // ---------- states ----------
  const shell = (children) => (
    // The app's stylesheet locks html/body/#root (fixed, no scroll) for the
    // app shell, so this page scrolls inside its own full-height container.
    <div style={{ height: "100%", overflowY: "auto", WebkitOverflowScrolling: "touch", background: wide ? "#EDF0F2" : T.void, ...body }}>
      <div style={{ maxWidth: wide ? 1080 : 640, margin: "0 auto", padding: wide ? "24px 24px 120px" : "0 0 140px" }}>{children}</div>
    </div>
  );
  if (loadError || (ev && info && !info.available)) {
    return shell(
      <div className="p-6 m-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
        <div className="text-[18px] font-semibold mb-2" style={{ ...display, color: T.ash }}>{ev?.title || "Event tickets"}</div>
        <p className="text-[14px]" style={{ color: T.ashDim }}>
          {info?.salesClosed ? "Ticket sales for this event have closed." : `Tickets for this event are available in the Atlas app. Open Atlas and search for ${ev?.title || "the event"}.`}
        </p>
      </div>
    );
  }
  if (!ev || !info) return shell(<div className="p-10 text-center text-[14px]" style={{ color: T.ashFaint }}>Loading…</div>);

  if (paidId) {
    return shell(
      <div className="p-6 m-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
        <div className="flex items-center gap-2 mb-3"><Check size={22} color={T.good} /><div className="text-[20px] font-semibold" style={{ ...display, color: T.ash }}>You're in</div></div>
        <p className="text-[14px] mb-3" style={{ color: T.ashDim }}>Thanks for buying tickets to <strong>{ev.title}</strong>. Your confirmation email is on its way (one to each adult on the order). It can take a minute.</p>
        <div className="text-[13px] font-semibold mb-1" style={{ color: T.ash }}>What to do next</div>
        <ol className="text-[13px] pl-5 mb-2" style={{ color: T.ashDim, listStyle: "decimal" }}>
          <li className="mb-1">Open the email and set your Atlas password (or use Continue with Google).</li>
          <li className="mb-1">Add Atlas to your home screen: on iPhone open playerapp.airsoftatlas.app in Safari, tap Share, then Add to Home Screen. On Android, open it in Chrome and tap Install app.</li>
          <li className="mb-1">Open Atlas from your home screen and sign in. Your check-in QR and packing list are there.</li>
        </ol>
      </div>
    );
  }

  const header = (
    <div style={{ background: "#002C48", borderRadius: wide ? T.rCard : 0, overflow: "hidden" }}>
      <div className="flex items-center gap-3 px-4 py-3">
        {info.logoUrl && <img src={info.logoUrl} alt="" style={{ width: 40, height: 40, objectFit: "contain" }} />}
        <div className="flex-1 min-w-0">
          <div className="text-[15px] font-semibold truncate" style={{ color: "#FFFFFF" }}>{info.organizerName || ev.hostName}</div>
          <div className="text-[11px]" style={{ color: "rgba(255,255,255,0.75)" }}>Tickets by Atlas</div>
        </div>
      </div>
      {ev.imageUrl && <img src={ev.imageUrl} alt="" style={{ width: "100%", maxHeight: 240, objectFit: "cover", display: "block" }} />}
      <div className="px-4 py-4" style={{ background: T.panel }}>
        <div className="text-[22px] font-semibold leading-tight" style={{ ...display, color: T.ash }}>{ev.title}</div>
        <div className="text-[13px] mt-1" style={{ ...mono, color: T.accent }}>{formatDates(ev.date, ev.endDate)}</div>
        <div className="text-[13px]" style={{ color: T.ashDim }}>{[ev.venueName || ev.fieldName, [ev.venueCity, ev.venueState].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</div>
        <EventLinks ev={ev} />
        <EventAbout text={ev.description} />
      </div>
    </div>
  );

  const buyerCard = (
    <div className="p-4 flex flex-col gap-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
      {cancelled && (
        <div className="p-3 text-[13px]" style={{ ...body, color: T.ash, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 6 }}>
          Payment cancelled. You weren't charged and no tickets were booked. If your order is still open in another tab, you can finish it there.
        </div>
      )}
      <div className="text-[15px] font-semibold" style={{ ...display, color: T.ash }}>Your details</div>
      <p className="text-[12px] -mt-2" style={{ color: T.ashFaint }}>You pay for this order. Your confirmation goes to this email.</p>
      <div className="grid grid-cols-2 gap-2">
        <Field id="g-buyer-first" label="First name" value={buyer.firstName} onChange={(v) => setBuyer((b) => ({ ...b, firstName: v }))} autoComplete="given-name" />
        <Field id="g-buyer-last" label="Last name" value={buyer.lastName} onChange={(v) => setBuyer((b) => ({ ...b, lastName: v }))} autoComplete="family-name" />
      </div>
      <Field id="g-buyer-email" label="Email" type="email" inputMode="email" autoComplete="email" value={buyer.email} onChange={(v) => setBuyer((b) => ({ ...b, email: v }))} invalid={isDupEmail(buyer.email)} hint={isDupEmail(buyer.email) ? "Another ticket on this order uses this email. Each adult needs their own." : null} />
      <Field id="g-buyer-phone" label="Phone" type="tel" inputMode="tel" autoComplete="tel" value={buyer.phone} onChange={(v) => setBuyer((b) => ({ ...b, phone: v }))} placeholder="10-digit number" />
    </div>
  );

  const personBlock = (v) => {
    const dom = (f) => questionDomId(v.key, `p_${f}`);
    const first = v.index === 0;
    return (
      <div className="flex flex-col gap-3 mb-1">
        <div>
          <div className="text-[12px] font-semibold mb-2" style={{ color: T.ash }}>Who is this ticket for?</div>
          <Seg
            value={v.isBuyer ? "me" : v.kind}
            onChange={(val) => upd(v.key, (t) => (val === "me" ? { ...t, isBuyer: true, kind: "adult" } : { ...t, isBuyer: false, kind: val }))}
            options={[...(first || v.isBuyer || !views.some((x) => x.isBuyer) ? [{ value: "me", label: "Me (18+)" }] : []), { value: "adult", label: first ? "Another adult" : "Adult (18+)" }, { value: "child", label: first ? "My child (under 18)" : "Child (under 18)" }]}
          />
        </div>
        {!v.isBuyer && (
          <div className="grid grid-cols-2 gap-2">
            <Field id={dom("first")} label="First name" value={v.firstName} onChange={(x) => upd(v.key, (t) => ({ ...t, firstName: x }))} />
            <Field id={dom("last")} label="Last name" value={v.lastName} onChange={(x) => upd(v.key, (t) => ({ ...t, lastName: x }))} />
          </div>
        )}
        {!v.isBuyer && v.kind === "adult" && (
          <>
            <Field id={dom("email")} label="Their email (their ticket goes on their own Atlas account)" type="email" inputMode="email" value={v.email} onChange={(x) => upd(v.key, (t) => ({ ...t, email: x }))} invalid={isDupEmail(v.email)} hint={isDupEmail(v.email) ? DUP_EMAIL_HINT : null} />
            <Field id={dom("phone")} label="Their phone" type="tel" inputMode="tel" value={v.phone} onChange={(x) => upd(v.key, (t) => ({ ...t, phone: x }))} placeholder="10-digit number" />
          </>
        )}
        <Field id={dom("dob")} label="Date of birth" type="date" value={v.dob} onChange={(x) => upd(v.key, (t) => ({ ...t, dob: x }))} invalid={v.det.some((d) => d.id === dom("dob")) && !!v.dob} />
        {v.kind === "child" && adultsForParent.length > 0 && (
          <div>
            <div className="text-[12px] font-medium mb-1" style={{ color: T.ashDim }}>Coming with</div>
            <Seg value={v.parentKey} onChange={(x) => upd(v.key, (t) => ({ ...t, parentKey: x }))}
              options={[{ value: "buyer", label: buyerPlaying ? "You" : "You (not playing)" }, ...adultsForParent.map((a) => ({ value: a.key, label: a.firstName || "Adult" }))]} />
          </div>
        )}
        {v.kind === "child" && v.parentKey === "buyer" && !buyerPlaying && (
          <p className="text-[12px]" style={{ color: T.ashFaint }}>You're buying for your child without a ticket for yourself. The child goes on your Atlas account.</p>
        )}
        {v.det.length > 0 && v.det.map((d) => d.label.includes("make this") || d.label.includes("minimum")).some(Boolean) && (
          <p className="text-[12px]" style={{ color: T.accent }}>{v.det.find((d) => d.label.includes("make this") || d.label.includes("minimum")).label}</p>
        )}
      </div>
    );
  };

  const ticketCards = views.map((v) => (
    <div key={v.key}>
      <TicketCard
        topSlot={personBlock(v)}
        onRemove={tickets.length > 1 ? () => removeTicket(v.key) : null}
        index={v.index}
        ticket={v}
        open={openKey === v.key}
        onOpen={() => setOpenKey(v.key)}
        onClose={() => setOpenKey(null)}
        groups={activeGroupsFor(groups, v.picks)}
        groupTitle={groupTitle}
        picks={v.picks}
        onPick={(g, choiceId) => upd(v.key, (t) => { const next = { ...t.picks, ...v.picks }; if (choiceId) next[g.id] = choiceId; else delete next[g.id]; return { ...t, picks: prunePicks(groups, next) }; })}
        choiceLeft={choiceLeftFor(v.key)}
        catalog={catalog}
        addons={v.addons}
        onAddonQty={(id, qty) => upd(v.key, (t) => { const next = { ...t.addons }; if (qty > 0) next[id] = qty; else delete next[id]; return { ...t, addons: next }; })}
        addonLeft={addonLeftFor(v.key)}
        roleKeys={v.roleKeys}
        roleLabel={v.roleLabel}
        reg={reg}
        showing={v.showing}
        answers={v.answers}
        onAnswer={(id, value) => upd(v.key, (t) => { const next = { ...t.answers }; if (value === undefined) delete next[id]; else next[id] = value; return { ...t, answers: next }; })}
        copy={v.index > 0 && reg && copyIds.size > 0 ? {
          on: v.copying, from: views[0].name, ids: copyIds,
          count: v.showing.filter((s) => copyIds.has(s.question.id)).length,
          onToggle: () => upd(v.key, (t) => (t.copy ? { ...t, copy: false, answers: { ...v.answers } } : { ...t, copy: true })),
        } : null}
        missingGroups={v.missingGroups}
        missing={[...v.det.map((d) => ({ id: d.id.replace(`tq-${v.key}-`, ""), label: d.label, sectionTitle: "Ticket details" })), ...v.missing]}
        entryCents={v.entryCents}
        summary={v.summary}
        disabled={busy}
      />
    </div>
  ));

  const summary = (
    <div className="p-4 flex flex-col gap-2" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
      <div className="text-[15px] font-semibold mb-1" style={{ ...display, color: T.ash }}>Order summary</div>
      {views.map((v, i) => (
        <div key={v.key} className="flex justify-between gap-3 text-[13px]" style={{ color: T.ash }}>
          <span className="min-w-0 truncate">{v.name}{v.summary ? ` · ${v.summary}` : ""}</span>
          <span style={mono}>{fmt(views[i].entryCents)}</span>
        </div>
      ))}
      {combined.filter((a) => a.qty > 0).map((a) => (
        <div key={a.id} className="flex justify-between gap-3 text-[13px]" style={{ color: T.ashDim }}>
          <span>{a.qty > 1 ? `${a.qty}× ` : ""}{a.name}</span><span style={mono}>{a.priceCents > 0 ? fmt(a.priceCents * a.qty) : "Free"}</span>
        </div>
      ))}
      {disc?.discountCents > 0 && (
        <div className="flex justify-between text-[13px]" style={{ color: T.good }}><span>{code.code}</span><span style={mono}>−{fmt(disc.discountCents)}</span></div>
      )}
      {feeCents > 0 && <div className="flex justify-between text-[13px]" style={{ color: T.ashDim }}><span>Atlas Fee</span><span style={mono}>{fmt(feeCents)}</span></div>}
      <div className="flex justify-between text-[15px] font-semibold pt-2 mt-1" style={{ color: T.ash, borderTop: `1px solid ${T.line}` }}><span>Total</span><span style={mono}>{fmt(totalCents)}</span></div>
    </div>
  );

  const codeBox = (
    <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
      <div className="text-[13px] font-semibold mb-2" style={{ color: T.ash }}>Discount code</div>
      {code ? (
        <div className="flex items-center gap-2">
          <Check size={15} color={T.good} />
          <div className="flex-1 text-[13px]" style={{ color: T.ash }}>{code.code} · {code.label}{disc?.clamped ? " (orders can't go below $1.50)" : ""}</div>
          <button onClick={() => setCode(null)} className="text-[12px] font-semibold" style={{ color: T.accent }}>Remove</button>
        </div>
      ) : (
        <>
          <div className="flex gap-2">
            <input value={codeInput} onChange={(e) => { setCodeInput(e.target.value.toUpperCase()); setCodeError(""); }} onKeyDown={(e) => { if (e.key === "Enter") applyCode(); }}
              placeholder="Enter code" maxLength={30} autoCapitalize="characters" autoCorrect="off" spellCheck={false}
              className="flex-1 min-w-0 px-3 py-2 text-[14px] outline-none" style={{ ...body, color: T.ash, background: T.panelAlt, border: `1px solid ${codeError ? T.alert : T.line}`, borderRadius: 6 }} />
            <button onClick={applyCode} disabled={codeBusy || !codeInput.trim()} className="px-4 text-[13px] font-semibold" style={{ color: T.inverse, background: T.cta, borderRadius: 999, opacity: codeBusy || !codeInput.trim() ? 0.5 : 1 }}>{codeBusy ? "…" : "Apply"}</button>
          </div>
          {codeError && <p className="text-[12px] mt-2" style={{ color: T.alert }}>{codeError}</p>}
        </>
      )}
    </div>
  );

  const acks = (
    <>
      {guardianNeeded && (
        <Tick id="g-guardian" on={guardianOnSite} onClick={() => setGuardianOnSite((x) => !x)}>
          I'll be on site for the whole event. Ages {youth.minAgeWithGuardian}–{youth.minAge - 1} need their legal guardian on site.
        </Tick>
      )}
      {fullFaceNeeded && (
        <Tick id="g-fullface" on={fullFaceAck} onClick={() => setFullFaceAck((x) => !x)}>
          I understand players under {youth.fullFaceUnderAge} must wear full face protection.
        </Tick>
      )}
      {rules.length > 0 && (
        <div className="flex flex-col gap-2">
          <Tick id="g-rules" on={rulesAgreed} onClick={() => setRulesAgreed((x) => !x)}>
            I have read and agree to the event rules{views.length > 1 ? " for everyone on this order" : ""}.
          </Tick>
          <button onClick={() => setShowRules((x) => !x)} className="text-[12px] font-semibold text-left px-1" style={{ color: T.accent }}>{showRules ? "Hide the rules" : "Read the rules"}</button>
          {showRules && (
            <ul className="text-[12px] pl-5 px-3 py-2" style={{ color: T.ashDim, listStyle: "disc", background: T.panel, borderRadius: T.rCard }}>
              {rules.map((r, i) => <li key={i} className="mb-1">{r}</li>)}
            </ul>
          )}
        </div>
      )}
      <div className="flex flex-col gap-2">
        <Tick id="g-terms" on={termsAgreed} onClick={() => setTermsAgreed((x) => !x)}>
          I agree to the Atlas Terms of Use and Privacy Policy{views.length > 1 ? " for everyone on this order" : ""}. All sales are final: Atlas doesn't give refunds. If the host cancels the event, any refund comes from the host.
        </Tick>
        <div className="flex gap-4 px-1">
          <button onClick={() => setShowLegal((x) => (x === "terms" ? null : "terms"))} className="text-[12px] font-semibold text-left" style={{ color: T.accent }}>{showLegal === "terms" ? "Hide the Terms" : "Read the Terms"}</button>
          <button onClick={() => setShowLegal((x) => (x === "privacy" ? null : "privacy"))} className="text-[12px] font-semibold text-left" style={{ color: T.accent }}>{showLegal === "privacy" ? "Hide the Privacy Policy" : "Read the Privacy Policy"}</button>
        </div>
        {showLegal && (
          <div className="text-[12px] px-3 py-2 overflow-y-auto" style={{ color: T.ashDim, background: T.panel, borderRadius: T.rCard, maxHeight: 320, whiteSpace: "pre-wrap" }}>
            {showLegal === "terms" ? TERMS_OF_USE : PRIVACY_POLICY}
          </div>
        )}
      </div>
    </>
  );

  const payButton = checkoutUrl ? (
    <a href={checkoutUrl} target="_blank" rel="noopener noreferrer" className="px-6 py-3 text-[14px] font-semibold flex items-center gap-2 justify-center"
      style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill }}>
      Continue to payment <ExternalLink size={14} />
    </a>
  ) : (
    <button onClick={pay} disabled={busy || !appCheckReady} className="px-6 py-3 text-[14px] font-semibold" style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, opacity: busy ? 0.6 : 1 }}>
      {busy ? "…" : needs.length ? "Finish answers" : `Pay ${fmt(totalCents)}`}
    </button>
  );

  const leftCol = (
    <div className="flex flex-col gap-4">
      {buyerCard}
      {ticketCards}
      {tickets.length < MAX_TICKETS && (
        <div className="flex gap-2">
          <button onClick={() => addTicket("adult")} className="flex-1 py-3 text-[13px] font-semibold flex items-center justify-center gap-1" style={{ color: T.accent, border: `1.5px dashed ${T.line}`, borderRadius: T.rCard }}><Plus size={14} /> Adult ticket</button>
          <button onClick={() => addTicket("child")} className="flex-1 py-3 text-[13px] font-semibold flex items-center justify-center gap-1" style={{ color: T.accent, border: `1.5px dashed ${T.line}`, borderRadius: T.rCard }}><Plus size={14} /> Child ticket</button>
        </div>
      )}
      {(waiverSteps.length > 0 || absentNeeded) && (
        <div className="flex flex-col gap-3">
          <div className="px-1">
            <div className="text-[15px] font-semibold" style={{ ...display, color: T.ash }}>Waivers</div>
            <p className="text-[12px]" style={{ color: T.ashFaint }}>Required before you pay. You sign once for everyone on this order.</p>
          </div>
          {absentNeeded && (
            <Tick id="g-absent" on={absentAck} onClick={() => setAbsentAck((x) => !x)}>
              {guardianAbsentNoticeText(ev.venueName || ev.fieldName)}
            </Tick>
          )}
          {waiverSteps.map((s, i) => (
            <WaiverStep key={s.kind} id={`g-waiver-${s.kind}`} title={s.title} text={s.w.text}
              open={openWaiver === s.kind} onOpen={() => setOpenWaiver(s.kind)}
              signedBy={signedOk(s) ? signed[s.kind].signedName : null}
              onSign={(name) => {
                setSigned((prev) => ({ ...prev, [s.kind]: { signedName: name, version: s.w.version ?? null, rosterKey } }));
                const next = waiverSteps.slice(i + 1).find((x) => !signedOk(x));
                setOpenWaiver(next ? next.kind : null);
                if (next) setTimeout(() => document.getElementById(`g-waiver-${next.kind}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
              }}
              onUndo={() => { setSigned((prev) => { const n = { ...prev }; delete n[s.kind]; return n; }); setOpenWaiver(s.kind); }}
              buyerName={buyerFullName} coveredNames={coveredNames} hasKids={hasKids} disabled={busy || !!checkoutUrl} />
          ))}
        </div>
      )}
    </div>
  );
  const rightCol = (
    <div className="flex flex-col gap-4">
      {codeBox}
      {summary}
      {acks}
      {wide && (
        <div className="flex flex-col gap-2">
          {payButton}
          {needs.length > 0 && !checkoutUrl && (
            <p className="text-[12px]" style={{ color: T.ashDim }}>Still needed: <button onClick={() => goTo(needs[0])} className="underline" style={{ color: T.accent }}>{needs[0].label}</button>{needs.length > 1 ? ` and ${needs.length - 1} more` : ""}</p>
          )}
        </div>
      )}
      {checkoutUrl && <p className="text-[12px]" style={{ color: T.ashDim }}>Payment opens in a new tab. Come back here after you pay. <button onClick={() => setCheckoutUrl(null)} className="underline" style={{ color: T.accent }}>Change something</button></p>}
      {error && <p className="text-[13px] p-3" style={{ color: T.alert, background: T.panel, borderRadius: T.rCard, border: `1px solid ${T.alert}` }}>{error}</p>}
      {!appCheckReady && <p className="text-[12px]" style={{ color: T.alert }}>Checkout isn't set up on this page yet.</p>}
    </div>
  );

  return shell(
    <>
      {wide ? (
        <>
          {header}
          <div className="grid gap-6 mt-6" style={{ gridTemplateColumns: "minmax(0,1fr) 360px" }}>
            {leftCol}
            <div><div style={{ position: "sticky", top: 24 }}>{rightCol}</div></div>
          </div>
        </>
      ) : (
        <>
          {header}
          <div className="flex flex-col gap-4 p-3">{leftCol}{rightCol}</div>
          <div className="fixed bottom-0 left-0 right-0 px-4 py-3 flex items-center gap-3" style={{ background: T.panel, boxShadow: "0 -4px 16px rgba(0,0,0,0.12)", zIndex: 50, paddingBottom: "calc(12px + env(safe-area-inset-bottom, 0px))" }}>
            <div className="flex-1 min-w-0">
              <div className="text-[17px] font-semibold" style={{ ...mono, color: T.ash }}>{fmt(totalCents)}</div>
              <div className="text-[11px]" style={{ color: T.ashFaint }}>
                {views.length} {views.length === 1 ? "ticket" : "tickets"}{feeCents > 0 ? " · fees included" : ""}
              </div>
              {needs.length > 0 && <div className="text-[11px]" style={{ color: T.accent }}>{needs.length} {needs.length === 1 ? "answer" : "answers"} left</div>}
            </div>
            {payButton}
          </div>
        </>
      )}
    </>
  );
}

// The organizer's event description (2026-12-12): clamped to 4 lines with
// "Read more", since buyers from a QR flyer may not have seen the event page.
function EventAbout({ text }) {
  const { T, body } = useTheme();
  const [open, setOpen] = useState(false);
  const t = typeof text === "string" ? text.trim() : "";
  if (!t) return null;
  // Collapsed: the first paragraph only, clamped to 4 lines.
  const first = t.split(/\n\s*\n/)[0].trim();
  const long = first !== t || first.length > 280 || first.split("\n").length > 4;
  const shown = long && !open ? first : t;
  return (
    <div className="mt-3">
      <p className="text-[13px] leading-relaxed" style={{ ...body, color: T.ashDim, whiteSpace: "pre-wrap", ...(long && !open ? { display: "-webkit-box", WebkitLineClamp: 4, WebkitBoxOrient: "vertical", overflow: "hidden" } : {}) }}>{shown}</p>
      {long && (
        <button onClick={() => setOpen((v) => !v)} className="text-[12px] font-semibold mt-1" style={{ ...body, color: T.accent }}>{open ? "Show less" : "Read more"}</button>
      )}
    </div>
  );
}

function EventLinks({ ev }) {
  const { T, body } = useTheme();
  const out = eventLinkList(ev);
  if (!out.length) return null;
  return (
    <div className="flex flex-wrap gap-2 mt-3">
      {out.map((l) => (
        <a key={l.url} href={l.url} target="_blank" rel="noreferrer noopener" className="px-3 py-1.5 text-[12px] font-semibold" style={{ ...body, border: `1px solid ${T.line}`, color: T.accent, borderRadius: T.rPill }}>{l.label}</a>
      ))}
    </div>
  );
}
