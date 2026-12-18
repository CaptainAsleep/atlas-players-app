import test from "node:test";
import assert from "node:assert/strict";
import { normalizePackingList, parsePackingText, packingCounts, packingProgress, packingAttendeeKeys, packingListLines, packingSignature, hasPackingList, packCheckOutcome, packCheckGreens } from "./packingList.js";

test("parsePackingText: sections, bullets, required markers", () => {
  const list = parsePackingText(`Clothing:
- Spare socks *
- Rain jacket (optional)
• Boots (required)

# Sleep
1. Sleeping bag*
2) Pillow
[ ] Earplugs`);
  assert.equal(list.sections.length, 2);
  assert.equal(list.sections[0].title, "Clothing");
  assert.deepEqual(list.sections[0].items.map((i) => [i.label, i.required]), [["Spare socks", true], ["Rain jacket", false], ["Boots", true]]);
  assert.equal(list.sections[1].title, "Sleep");
  assert.deepEqual(list.sections[1].items.map((i) => [i.label, i.required]), [["Sleeping bag", true], ["Pillow", false], ["Earplugs", false]]);
});

test("parsePackingText: no header makes one untitled section; empty is null", () => {
  const list = parsePackingText("Water\nSnacks*");
  assert.equal(list.sections.length, 1);
  assert.equal(list.sections[0].title, "");
  assert.equal(parsePackingText("  \n\n"), null);
});

test("normalizePackingList drops blanks, keeps valid ids, dedupes", () => {
  const n = normalizePackingList({ sections: [
    { id: "s1", title: " Kit ", items: [{ id: "a", label: " Mag  ", required: true, qty: " 6 ", note: "" }, { id: "a", label: "Dup id" }, { label: "  " }] },
    { id: "s2", title: "Empty", items: [] },
  ] });
  assert.equal(n.sections.length, 1);
  assert.equal(n.sections[0].title, "Kit");
  assert.deepEqual(n.sections[0].items[0], { id: "a", label: "Mag", required: true, qty: "6" });
  assert.notEqual(n.sections[0].items[1].id, "a");
  assert.equal(normalizePackingList({ sections: [] }), null);
});

test("counts, progress, keys, lines, signature", () => {
  const list = { sections: [{ id: "s", title: "T", items: [
    { id: "a", label: "A", required: true }, { id: "b", label: "B" }, { id: "c", label: "C", required: true },
  ] }] };
  assert.ok(hasPackingList({ packingList: list }));
  assert.ok(!hasPackingList({}));
  assert.deepEqual(packingCounts(list), { required: 2, optional: 1, total: 3 });
  assert.deepEqual(packingProgress(list, { a: true, b: true, zzz: true }), { reqDone: 1, reqTotal: 2, optDone: 1, optTotal: 1, missingRequired: ["c"] });
  assert.deepEqual(packingAttendeeKeys({ guardianPlaying: false }, ["k1"]), ["k1"]);
  assert.deepEqual(packingAttendeeKeys({}, ["k1"]), ["self", "k1"]);
  assert.deepEqual(packingListLines(list)[0].items.map((i) => i.label), ["A", "C", "B"]);
  const renamed = JSON.parse(JSON.stringify(list)); renamed.sections[0].items[0].id = "zz";
  assert.equal(packingSignature(list), packingSignature(renamed));
  renamed.sections[0].items[0].required = false;
  assert.notEqual(packingSignature(list), packingSignature(renamed));
});

test("pack check: greens decide pass/fail, required only", () => {
  const list = { sections: [{ id: "s", title: "T", items: [
    { id: "a", label: "A", required: true }, { id: "b", label: "B" }, { id: "c", label: "C", required: true },
  ] }] };
  assert.deepEqual(packCheckOutcome(list, ["a", "b", "zzz"]), { verified: ["a"], missing: ["c"], passed: false });
  assert.deepEqual(packCheckOutcome(list, ["c", "a"]), { verified: ["a", "c"], missing: [], passed: true });
  assert.deepEqual(packCheckOutcome(list, null).missing, ["a", "c"]);
  assert.deepEqual(packCheckGreens(list, { status: "missing", verified: ["c", "b"] }), ["c"]);
  assert.deepEqual(packCheckGreens(list, { status: "passed" }), ["a", "c"]);
  assert.deepEqual(packCheckGreens(list, { status: "missing", missing: ["a"] }), ["c"]);
  assert.deepEqual(packCheckGreens(list, null), []);
});
