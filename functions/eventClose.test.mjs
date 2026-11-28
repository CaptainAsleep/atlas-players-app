import test from "node:test";
import assert from "node:assert/strict";
import { parseFirstTime, stateFromCity, timeZoneForState, wallClockToUtcMs, eventCloseMs, isEventClosed, dayOfPriceStartMs, isDayOfPricing, currentPriceText } from "./eventClose.js";

const iso = (ms) => new Date(ms).toISOString();

test("parseFirstTime", () => {
  assert.equal(parseFirstTime("9:00 AM (gates), 11:00 AM start"), 540);
  assert.equal(parseFirstTime("5:00 PM"), 1020);
  assert.equal(parseFirstTime("15:00"), 900);
  assert.equal(parseFirstTime("10:00"), 600);
  assert.equal(parseFirstTime("12:00 PM"), 720);
  assert.equal(parseFirstTime("12:30 am"), 30);
  assert.equal(parseFirstTime("8 PM"), 1200);
  assert.equal(parseFirstTime("Noon"), 720);
  assert.equal(parseFirstTime("TBD"), null);
  assert.equal(parseFirstTime(null), null);
});

test("state + zone", () => {
  assert.equal(stateFromCity("Billings, MT"), "MT");
  assert.equal(stateFromCity("Saginaw, MI"), "MI");
  assert.equal(stateFromCity("Nowhere"), null);
  assert.equal(timeZoneForState("mi"), "America/Detroit");
  assert.equal(timeZoneForState(null), "America/Los_Angeles");
});

test("wall clock -> UTC across DST", () => {
  assert.equal(iso(wallClockToUtcMs("2026-10-24", 17 * 60, "America/Detroit")), "2026-10-24T21:00:00.000Z"); // EDT
  assert.equal(iso(wallClockToUtcMs("2026-12-05", 17 * 60, "America/Detroit")), "2026-12-05T22:00:00.000Z"); // EST
  assert.equal(iso(wallClockToUtcMs("2026-11-01", 3 * 60, "America/New_York")), "2026-11-01T08:00:00.000Z"); // after fall-back
  assert.equal(iso(wallClockToUtcMs("2026-10-24", 1440, "America/Chicago")), "2026-10-25T05:00:00.000Z");
});

test("The Compound today: no end time -> 9 AM + 8h = 5 PM Eastern", () => {
  const ev = { date: "2026-10-24", startTime: "9:00 AM (gates), 11:00 AM start" };
  assert.equal(iso(eventCloseMs(ev, "MI")), "2026-10-24T21:00:00.000Z");
  assert.equal(isEventClosed(ev, "MI", Date.parse("2026-10-24T20:59:00Z")), false);
  assert.equal(isEventClosed(ev, "MI", Date.parse("2026-10-24T21:00:00Z")), true);
});

test("end time, multi-day, overnight, no times, no date", () => {
  assert.equal(iso(eventCloseMs({ date: "2026-10-25", startTime: "10:00", endTime: "15:00" }, "MT")), "2026-10-25T21:00:00.000Z");
  assert.equal(iso(eventCloseMs({ date: "2026-10-03", endDate: "2026-10-04", startTime: "8:00 AM" }, "TX")), "2026-10-04T21:00:00.000Z");
  assert.equal(iso(eventCloseMs({ date: "2026-10-31", startTime: "8:00 PM", endTime: "2:00 AM" }, "MI")), "2026-11-01T07:00:00.000Z"); // 2 AM is EST: DST ends that night
  assert.equal(iso(eventCloseMs({ date: "2026-11-08" }, "MI")), "2026-11-09T05:00:00.000Z");
  assert.equal(eventCloseMs({}, "MI"), null);
  assert.equal(isEventClosed({}, "MI"), false);
});

test("prepay vs day-of pricing", () => {
  const ev = { date: "2026-11-14", price: "$20", dayOfPrice: "$25" };
  // Midnight Nov 14 in Detroit (EST after Nov 1) = 05:00 UTC.
  assert.equal(iso(dayOfPriceStartMs(ev, "MI")), "2026-11-14T05:00:00.000Z");
  const before = Date.parse("2026-11-14T04:59:59Z");
  const after = Date.parse("2026-11-14T05:00:00Z");
  assert.equal(isDayOfPricing(ev, "MI", before), false);
  assert.equal(currentPriceText(ev, "MI", before), "$20");
  assert.equal(isDayOfPricing(ev, "MI", after), true);
  assert.equal(currentPriceText(ev, "MI", after), "$25");
  // Multi-day: switches on the first day.
  assert.equal(iso(dayOfPriceStartMs({ ...ev, endDate: "2026-11-15" }, "MI")), "2026-11-14T05:00:00.000Z");
  // No day-of price (or no digits) = flat price, never switches.
  for (const d of [undefined, null, "", "$", "TBD"]) {
    const flat = { ...ev, dayOfPrice: d };
    assert.equal(dayOfPriceStartMs(flat, "MI"), null);
    assert.equal(currentPriceText(flat, "MI", after), "$20");
  }
  assert.equal(dayOfPriceStartMs({ price: "$20", dayOfPrice: "$25" }, "MI"), null);
});

test("ticket sales cutoff", async () => {
  const { salesCutoffMs, salesCloseMs, isSalesClosed } = await import("./eventClose.js");
  const ev = { date: "2026-12-19", startTime: "9:00 AM", endTime: "5:00 PM" };
  // No cutoff: sales run to the event's own close.
  assert.equal(salesCutoffMs(ev, "MI"), null);
  assert.equal(salesCloseMs(ev, "MI"), eventCloseMs(ev, "MI"));
  // Date only: 11:59 PM that day, Detroit (EST, UTC-5).
  const cut = { ...ev, salesCloseDate: "2026-12-15" };
  assert.equal(iso(salesCutoffMs(cut, "MI")), "2026-12-16T04:59:00.000Z");
  assert.equal(iso(salesCutoffMs({ ...cut, salesCloseTime: "18:00" }, "MI")), "2026-12-15T23:00:00.000Z");
  // Bad time text falls back to 11:59 PM.
  assert.equal(iso(salesCutoffMs({ ...cut, salesCloseTime: "whenever" }, "MI")), "2026-12-16T04:59:00.000Z");
  // Time zone follows the state.
  assert.equal(iso(salesCutoffMs(cut, "CA")), "2026-12-16T07:59:00.000Z");
  // At or after the event's own close it does nothing.
  assert.equal(salesCutoffMs({ ...ev, salesCloseDate: "2026-12-20" }, "MI"), null);
  assert.equal(salesCutoffMs({ ...ev, salesCloseDate: "2026-12-19", salesCloseTime: "17:00" }, "MI"), null);
  assert.notEqual(salesCutoffMs({ ...ev, salesCloseDate: "2026-12-19", salesCloseTime: "08:00" }, "MI"), null);
  // Malformed date = no cutoff.
  assert.equal(salesCutoffMs({ ...ev, salesCloseDate: "12/15/2026" }, "MI"), null);
  const c = salesCutoffMs(cut, "MI");
  assert.equal(isSalesClosed(cut, "MI", c - 1), false);
  assert.equal(isSalesClosed(cut, "MI", c), true);
  assert.equal(isSalesClosed(ev, "MI", c), false);
});
