import test from "node:test";
import assert from "node:assert/strict";
import { renderPackingBlock, insertPackingBlock, PACKING_MARKER, addDaysStr, localDateIn } from "./packingEmail.js";

const list = { sections: [{ id: "s", title: "Sleep <bag>", items: [{ id: "a", label: "Pillow" }, { id: "b", label: "Bag & roll", required: true, qty: "1" }] }] };

test("renderPackingBlock: escapes, required first, link", () => {
  const html = renderPackingBlock(list, "ev 1");
  assert.ok(html.includes("Sleep &lt;bag&gt;"));
  assert.ok(html.indexOf("Bag &amp; roll") < html.indexOf("Pillow"));
  assert.ok(html.includes("REQUIRED"));
  assert.ok(html.includes("?event=ev%201"));
  assert.equal(renderPackingBlock({ sections: [] }, "x"), "");
});

test("insertPackingBlock above the sign-off, fallback before </table>", () => {
  const out = insertPackingBlock(`<table>a ${PACKING_MARKER} b</table>`, "<tr>X</tr>");
  assert.ok(out.indexOf("<tr>X</tr>") < out.indexOf(PACKING_MARKER));
  assert.equal(insertPackingBlock("<table>a</table>", "<tr>X</tr>"), "<table>a<tr>X</tr></table>");
  assert.equal(insertPackingBlock("same", ""), "same");
});

test("date helpers", () => {
  assert.equal(addDaysStr("2026-12-30", 3), "2027-01-02");
  assert.equal(addDaysStr("bad", 3), null);
  // 2026-11-29 03:00 UTC is still Nov 28 in Detroit.
  assert.equal(localDateIn("America/Detroit", Date.UTC(2026, 10, 29, 3)), "2026-11-28");
});
