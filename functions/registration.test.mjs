import test from "node:test";
import assert from "node:assert/strict";
import { visibleQuestions, checkTicketAnswers, registrationHasRequired, keepAgreements, RegistrationError, EMERGENCY_KEY, PAIRUP_KEY } from "./registration.js";

// A cut-down copy of Black Mire's form (scripts/seed-black-mire-registration.mjs).
const REG = {
  emergencyContact: false,
  teamAffiliation: true,
  sections: [
    { id: "u", title: "Event Understandings", questions: [
      { id: "obm_refunds", type: "agree", label: "No refunds", help: "", required: true, tickLabel: "I Understand", showIf: null },
    ] },
    { id: "s", title: "Surveys", questions: [
      { id: "obm_nods", type: "dropdown", label: "NODs", help: "", required: true, options: [{ id: "n1", label: "Own" }, { id: "n2", label: "Rent" }], showIf: null },
    ] },
    { id: "snot", title: "SNOT", questions: [
      { id: "snot_ghillie", type: "agree", label: "Handmade ghillie", help: "", required: true, tickLabel: "Yes", showIf: { kind: "role", roleKeys: ["snot_tl", "snot_sniper"] } },
      { id: "snot_rifle", type: "short", label: "Rifle", help: "", required: true, showIf: { kind: "role", roleKeys: ["snot_sniper"] } },
    ] },
    { id: "bf", title: "Blank Fire", questions: [
      { id: "bf_bfa", type: "dropdown", label: "BFA", help: "", required: true, options: [{ id: "b1", label: "USGI" }, { id: "b3", label: "Other" }], showIf: { kind: "addon", addonId: "blank_fire" } },
      { id: "bf_other", type: "short", label: "Explain", help: "", required: true, showIf: { kind: "answer", questionId: "bf_bfa", optionId: "b3" } },
      { id: "guest_email", type: "email", label: "Email", help: "", required: true, guestOnly: true, showIf: null },
    ] },
  ],
};
const ids = (list) => list.map((x) => x.question.id);

test("visibleQuestions: base, role, add-on and answer follow-ups; guestOnly skipped in app", () => {
  assert.deepEqual(ids(visibleQuestions(REG, { app: true })), ["obm_refunds", "obm_nods"]);
  assert.deepEqual(ids(visibleQuestions(REG, { app: false })), ["obm_refunds", "obm_nods", "guest_email"]);
  assert.deepEqual(ids(visibleQuestions(REG, { app: true, roleKeys: ["snot_sniper"] })), ["obm_refunds", "obm_nods", "snot_ghillie", "snot_rifle"]);
  assert.deepEqual(ids(visibleQuestions(REG, { app: true, roleKeys: ["snot_tl"] })), ["obm_refunds", "obm_nods", "snot_ghillie"]);
  assert.deepEqual(ids(visibleQuestions(REG, { app: true, addonIds: ["blank_fire"] })), ["obm_refunds", "obm_nods", "bf_bfa"]);
  assert.deepEqual(ids(visibleQuestions(REG, { app: true, addonIds: ["blank_fire"], answers: { bf_bfa: "b3" } })), ["obm_refunds", "obm_nods", "bf_bfa", "bf_other"]);
  // The answer follow-up's source isn't showing (no Blank Fire) -> hidden too.
  assert.deepEqual(ids(visibleQuestions(REG, { app: true, answers: { bf_bfa: "b3" } })), ["obm_refunds", "obm_nods"]);
});

test("checkTicketAnswers: missing required, clean values, drops hidden answers", () => {
  const r = checkTicketAnswers(REG, { app: true, answers: {} });
  assert.deepEqual(r.missing.map((m) => m.id), ["obm_refunds", "obm_nods"]);
  const ok = checkTicketAnswers(REG, { app: true, answers: { obm_refunds: true, obm_nods: "n2", snot_rifle: "VSR", [PAIRUP_KEY]: "  WhiteHorse  " } });
  assert.deepEqual(ok.missing, []);
  assert.deepEqual(ok.answers, { obm_refunds: true, obm_nods: "n2", [PAIRUP_KEY]: "WhiteHorse" });
  const bf = checkTicketAnswers(REG, { app: true, addonIds: ["blank_fire"], answers: { obm_refunds: true, obm_nods: "n1", bf_bfa: "b3" } });
  assert.deepEqual(bf.missing.map((m) => m.id), ["bf_other"]);
  const bf2 = checkTicketAnswers(REG, { app: true, addonIds: ["blank_fire"], answers: { obm_refunds: true, obm_nods: "n1", bf_bfa: "b3", bf_other: " Homemade " } });
  assert.deepEqual(bf2.missing, []);
  assert.equal(bf2.answers.bf_other, "Homemade");
  // Must-tick only counts as an explicit true.
  assert.deepEqual(checkTicketAnswers(REG, { app: true, answers: { obm_refunds: "yes", obm_nods: "n1" } }).missing.map((m) => m.id), ["obm_refunds"]);
});

test("checkTicketAnswers: invalid values throw", () => {
  assert.throws(() => checkTicketAnswers(REG, { app: true, answers: { obm_nods: "nope" } }), RegistrationError);
  assert.throws(() => checkTicketAnswers(REG, { app: false, answers: { guest_email: "not-an-email" } }), RegistrationError);
  assert.throws(() => checkTicketAnswers(REG, { app: true, roleKeys: ["snot_sniper"], answers: { snot_rifle: 5 } }), RegistrationError);
});

test("emergency contact required when switched on", () => {
  const reg = { emergencyContact: true, sections: [] };
  assert.deepEqual(checkTicketAnswers(reg, { answers: {} }).missing.map((m) => m.id), [EMERGENCY_KEY]);
  assert.throws(() => checkTicketAnswers(reg, { answers: { [EMERGENCY_KEY]: { name: "Pat", phone: "123", relationship: "Mom" } } }), RegistrationError);
  const ok = checkTicketAnswers(reg, { answers: { [EMERGENCY_KEY]: { name: "Pat Cole", phone: "(225) 555-0119", relationship: "Mom" } } });
  assert.deepEqual(ok.missing, []);
  assert.deepEqual(ok.answers[EMERGENCY_KEY], { name: "Pat Cole", phone: "2255550119", relationship: "Mom" });
});

test("registrationHasRequired and keepAgreements", () => {
  assert.equal(registrationHasRequired(null), false);
  assert.equal(registrationHasRequired({ sections: [{ id: "a", questions: [{ id: "q", type: "short", required: false }] }] }), false);
  assert.equal(registrationHasRequired(REG), true);
  assert.equal(registrationHasRequired({ emergencyContact: true, sections: [] }), true);
  assert.deepEqual(keepAgreements(REG, { obm_refunds: true }, { obm_refunds: false, obm_nods: "n1" }), { obm_refunds: true, obm_nods: "n1" });
});

test("works against the real Black Mire seed form", async () => {
  const { registration } = await import("../scripts/seed-black-mire-registration.mjs");
  const sniper = checkTicketAnswers(registration, { app: true, roleKeys: ["snot_sniper"], answers: {} });
  assert.ok(sniper.missing.some((m) => m.id === "snot_rifle"));
  assert.ok(sniper.missing.some((m) => m.id === "snot_briefing"));
  assert.ok(!sniper.missing.some((m) => m.id.startsWith("bf_")));
  const bf = checkTicketAnswers(registration, { app: true, roleKeys: ["rmxdksr0c4"], addonIds: ["blank_fire"], answers: {} });
  assert.ok(bf.missing.some((m) => m.id === "bf_age"));
  assert.ok(!bf.missing.some((m) => m.id === "bf_bfa_other"));
});
