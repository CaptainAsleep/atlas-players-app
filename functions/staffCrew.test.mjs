import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanPermissions, samePermissions, jobsLabel, crewCollectionPath, eventOwnCrewScope, staffWindowFor, staffDayOpen, staffAccess, computeStaffSummary, assignmentChange } from "./staff.js";

const at = (iso) => Date.parse(iso);
const NY = "America/New_York";

test("permissions default all on and clean junk", () => {
  assert.deepEqual(cleanPermissions(undefined), { checkIn: true, packCheck: true, chrono: true });
  assert.deepEqual(cleanPermissions({ checkIn: false, x: true }), { checkIn: false, packCheck: true, chrono: true });
  assert.deepEqual(cleanPermissions({ checkIn: "yes" }, false), { checkIn: false, packCheck: false, chrono: false });
  assert.ok(samePermissions({ checkIn: true }, { checkIn: true, packCheck: false, chrono: false }));
});

test("jobs label hides chrono", () => {
  assert.equal(jobsLabel({ checkIn: true, packCheck: true, chrono: true }), "Check-in, Pack List");
  assert.equal(jobsLabel({ chrono: true }), "No jobs yet");
});

test("crew paths and event crew", () => {
  assert.deepEqual(crewCollectionPath({ kind: "field", id: "f1" }), ["fields", "f1"]);
  assert.deepEqual(crewCollectionPath({ kind: "organizer", id: "o1" }), ["owners", "o1"]);
  assert.equal(crewCollectionPath({ kind: "x", id: "a" }), null);
  assert.deepEqual(eventOwnCrewScope({ hostOwnerId: "o1", isMajor: true }), { kind: "organizer", id: "o1" });
  assert.deepEqual(eventOwnCrewScope({ fieldId: "f1" }), { kind: "field", id: "f1" });
});

test("window is local midnight to midnight, multi-day, DST", () => {
  const w = staffWindowFor("2026-12-05", null, NY);
  assert.equal(w.startMs, at("2026-12-05T05:00:00Z"));
  assert.equal(w.endMs, at("2026-12-06T05:00:00Z"));
  const m = staffWindowFor("2026-11-07", "2026-11-08", NY); // DST ends Nov 1 2026; plain EST
  assert.equal(m.endMs, at("2026-11-09T05:00:00Z"));
  const dst = staffWindowFor("2026-10-31", "2026-11-01", NY); // EDT start, EST end
  assert.equal(dst.startMs, at("2026-10-31T04:00:00Z"));
  assert.equal(dst.endMs, at("2026-11-02T05:00:00Z"));
  assert.equal(staffWindowFor("bad", null, NY), null);
  assert.deepEqual(staffWindowFor("2026-12-05", "2026-12-01", NY), w); // endDate before date ignored
});

test("day open uses stored window, else legacy UTC window", () => {
  const ev = { date: "2026-12-05", staffWindow: { startAt: at("2026-12-05T05:00:00Z"), endAt: at("2026-12-06T05:00:00Z") } };
  assert.equal(staffDayOpen(ev, at("2026-12-05T04:59:00Z")), false);
  assert.equal(staffDayOpen(ev, at("2026-12-05T05:00:00Z")), true);
  assert.equal(staffDayOpen(ev, at("2026-12-06T05:00:00Z")), false);
  assert.equal(staffDayOpen({ date: "2026-12-05" }, at("2026-12-05T01:00:00Z")), true); // legacy
});

const win = { startAt: at("2026-12-05T05:00:00Z"), endAt: at("2026-12-06T05:00:00Z") };
const now = at("2026-12-05T15:00:00Z");
const crew = { agreementVersion: "v1" };

test("access: field event needs that field's crew, job, agreement, day", () => {
  const ev = { fieldId: "f1", date: "2026-12-05", staffWindow: win };
  const a = { uid: "s", crewScope: { kind: "field", id: "f1" }, permissions: { checkIn: true, packCheck: false } };
  assert.equal(staffAccess({ ev, assignment: a, crew, job: "checkIn", nowMs: now }).ok, true);
  assert.equal(staffAccess({ ev, assignment: a, crew, job: "packCheck", nowMs: now }).reason, "no-job");
  assert.equal(staffAccess({ ev, assignment: a, crew: { agreementVersion: null }, job: "checkIn", nowMs: now }).reason, "not-crew");
  assert.equal(staffAccess({ ev, assignment: a, crew: null, job: "checkIn", nowMs: now }).reason, "not-crew");
  assert.equal(staffAccess({ ev, assignment: { ...a, removed: true }, crew, job: "checkIn", nowMs: now }).reason, "not-assigned");
  assert.equal(staffAccess({ ev, assignment: { ...a, declined: { note: "" } }, crew, job: "checkIn", nowMs: now }).reason, "not-assigned");
  assert.equal(staffAccess({ ev, assignment: { ...a, crewScope: { kind: "field", id: "f2" } }, crew, job: "checkIn", nowMs: now }).reason, "wrong-crew");
  assert.equal(staffAccess({ ev, assignment: a, crew, job: "checkIn", nowMs: at("2026-12-06T06:00:00Z") }).reason, "closed");
});

test("access: Majors — organizer crew vs venue crew", () => {
  const ev = { hostOwnerId: "o1", isMajor: true, venueFieldId: "f9", venueLinked: true, date: "2026-12-05", staffWindow: win };
  const org = { uid: "s", crewScope: { kind: "organizer", id: "o1" }, permissions: {} };
  const ven = { uid: "s", crewScope: { kind: "field", id: "f9" }, permissions: {} };
  const full = (a) => ({ ...a, permissions: { checkIn: true, packCheck: true } });
  assert.equal(staffAccess({ ev, assignment: full(org), crew, job: "checkIn", nowMs: now, organizerChecksIn: true }).ok, true);
  assert.equal(staffAccess({ ev, assignment: full(org), crew, job: "checkIn", nowMs: now, organizerChecksIn: false }).reason, "wrong-crew");
  assert.equal(staffAccess({ ev, assignment: full(org), crew, job: "packCheck", nowMs: now, organizerChecksIn: false }).ok, true);
  assert.equal(staffAccess({ ev, assignment: full(ven), crew, job: "checkIn", nowMs: now, venueChecksIn: true }).ok, true);
  assert.equal(staffAccess({ ev, assignment: full(ven), crew, job: "checkIn", nowMs: now, venueChecksIn: false }).reason, "wrong-crew");
  assert.equal(staffAccess({ ev: { ...ev, venueLinked: false }, assignment: full(ven), crew, job: "checkIn", nowMs: now, venueChecksIn: true }).reason, "wrong-crew");
});

test("summary counts active, not ready and declined", () => {
  const s = computeStaffSummary([
    { uid: "a", name: "Al", permissions: { checkIn: true, packCheck: true } },
    { uid: "b", name: "Bo", permissions: { checkIn: true } },
    { uid: "c", name: "Cy", removed: true, permissions: { checkIn: true } },
    { uid: "d", name: "Di", declined: { note: "sick" }, permissions: { checkIn: true } },
  ], { a: { agreementVersion: "v" }, b: { agreementVersion: null } });
  assert.equal(s.assigned, 2);
  assert.equal(s.checkIn, 2);
  assert.equal(s.packCheck, 1);
  assert.deepEqual(s.notReady, [{ uid: "b", name: "Bo" }]);
  assert.deepEqual(s.declined, [{ uid: "d", name: "Di", note: "sick" }]);
});

test("assignment change → email kind", () => {
  const base = { uid: "s", permissions: { checkIn: true }, updatedBy: "owner" };
  assert.equal(assignmentChange(null, base), "added");
  assert.equal(assignmentChange(null, { ...base, updatedBy: "system" }), null);
  assert.equal(assignmentChange({ ...base, removed: true }, base), "added");
  assert.equal(assignmentChange(base, { ...base, permissions: { checkIn: true, packCheck: true } }), "jobs");
  assert.equal(assignmentChange(base, { ...base, removed: true }), null);
  assert.equal(assignmentChange(base, { ...base, updatedBy: "s", declined: { note: "" } }), "declined");
  assert.equal(assignmentChange({ ...base, declined: { note: "" } }, { ...base, updatedBy: "s" }), null); // undo
  assert.equal(assignmentChange({ ...base, declined: { note: "" } }, base), "added"); // owner puts them back
});
