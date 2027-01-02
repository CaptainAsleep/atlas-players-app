import test from "node:test";
import assert from "node:assert/strict";
import {
  followId, followKey, parseFollowId, hostOfEvent, isListed, becameListed, queueDue, stillListed,
  hostCanAlert, hostName, planRecipients, emailFor, notificationDoc, renderFollowAlertEmail,
  readOffParams, offLinkUrl, renderOffPage, QUIET_MS,
} from "./followAlerts.js";

const TODAY = "2027-01-10";
const live = { title: "Op Night", date: "2027-02-01", fieldId: "the-compound" };

test("follow ids and keys", () => {
  assert.equal(followId("field", "the-compound"), "field-the-compound");
  assert.equal(followId("major", "abcDEF123"), "major-abcDEF123");
  assert.equal(followKey("field", "x1"), "field:x1");
  assert.equal(followId("team", "x"), null);
  assert.equal(followId("field", "a/b"), null);
  assert.equal(followId("field", ""), null);
  assert.deepEqual(parseFollowId("field-the-compound"), { type: "field", refId: "the-compound" });
  assert.equal(parseFollowId("event-x"), null);
  assert.equal(parseFollowId(""), null);
});

test("host of an event: Majors by organizer, others by field", () => {
  assert.deepEqual(hostOfEvent(live), { type: "field", refId: "the-compound" });
  assert.deepEqual(hostOfEvent({ isMajor: true, hostOwnerId: "uid123", fieldId: null, venueFieldId: "the-compound" }), { type: "major", refId: "uid123" });
  assert.equal(hostOfEvent({ title: "x" }), null);
  assert.equal(hostOfEvent(null), null);
});

test("listed means published, live, real and not over", () => {
  assert.equal(isListed(live, TODAY), true);
  assert.equal(isListed({ ...live, draft: true }, TODAY), false);
  assert.equal(isListed({ ...live, deleted: true }, TODAY), false);
  assert.equal(isListed({ ...live, canceled: true }, TODAY), false);
  assert.equal(isListed({ ...live, testEvent: true }, TODAY), false);
  assert.equal(isListed({ ...live, date: "" }, TODAY), false);
  assert.equal(isListed({ ...live, date: "2027-01-01" }, TODAY), false);
  assert.equal(isListed({ ...live, date: "2027-01-08", endDate: "2027-01-10" }, TODAY), true);
  assert.equal(isListed({ ...live, date: TODAY }, TODAY), true);
});

test("only the write that lists an event alerts", () => {
  assert.equal(becameListed(null, live, TODAY), true); // created published
  assert.equal(becameListed({ ...live, draft: true }, live, TODAY), true); // draft published
  assert.equal(becameListed(null, { ...live, draft: true }, TODAY), false); // saved as draft
  assert.equal(becameListed(live, { ...live, title: "Renamed" }, TODAY), false); // edit
  assert.equal(becameListed(live, { ...live, canceled: true }, TODAY), false);
  assert.equal(becameListed(live, null, TODAY), false);
  // Major waiting on venue approval stays a draft
  assert.equal(becameListed({ ...live, draft: true }, { ...live, draft: true, venueRequest: { status: "pending" } }, TODAY), false);
});

test("queue waits for the quiet window", () => {
  const now = 1_000_000_000;
  assert.equal(queueDue({ lastAt: new Date(now - QUIET_MS) }, now), true);
  assert.equal(queueDue({ lastAt: new Date(now - QUIET_MS + 1) }, now), false);
  assert.equal(queueDue({ lastAt: { toMillis: () => now - QUIET_MS - 5 } }, now), true);
  assert.equal(queueDue({}, now), false);
});

test("still listed at send time, soonest first", () => {
  const a = { id: "a", ...live, date: "2027-03-01" };
  const b = { id: "b", ...live, date: "2027-02-01" };
  const c = { id: "c", ...live, date: "2027-02-15", canceled: true };
  assert.deepEqual(stillListed([a, null, b, c], TODAY).map((e) => e.id), ["b", "a"]);
});

test("hosts that shouldn't alert", () => {
  assert.equal(hostCanAlert("field", { name: "X" }), true);
  assert.equal(hostCanAlert("field", { name: "X", status: "delisted" }), false);
  assert.equal(hostCanAlert("field", { name: "X", status: "closed" }), false);
  assert.equal(hostCanAlert("field", null), false);
  assert.equal(hostCanAlert("major", { organizerName: "Y" }), true);
  assert.equal(hostCanAlert("major", { deactivatedAt: new Date() }), false);
  assert.equal(hostCanAlert("major", { testAccount: true }), false);
});

test("host names", () => {
  assert.equal(hostName("field", { name: " The Compound " }), "The Compound");
  assert.equal(hostName("major", { organizerName: "Org" }, [{ hostName: "RealSim" }]), "RealSim");
  assert.equal(hostName("major", { organizerName: "Org" }, [{}]), "Org");
  assert.equal(hostName("major", null, []), "An organizer you follow");
});

test("recipients skip gone and deactivated accounts; email can be off", () => {
  const follows = [
    { uid: "u1" },
    { uid: "u2", email: false },
    { uid: "u3" },
    { uid: "u4" },
    { uid: "u1" },
  ];
  const users = { u1: {}, u2: {}, u3: { deactivatedAt: new Date() } };
  assert.deepEqual(planRecipients(follows, users), { inApp: ["u1", "u2"], email: ["u1"] });
});

test("email only to verified, enabled sign-ins", () => {
  assert.equal(emailFor({ email: "a@b.co", emailVerified: true }), "a@b.co");
  assert.equal(emailFor({ email: "a@b.co", emailVerified: false }), null);
  assert.equal(emailFor({ email: "a@b.co", emailVerified: true, disabled: true }), null);
  assert.equal(emailFor({ emailVerified: true }), null);
  assert.equal(emailFor(null), null);
});

test("notification doc", () => {
  const at = new Date(0);
  const n = notificationDoc({ type: "field", refId: "the-compound", name: "The Compound", events: [{ id: "e1", title: "Op", date: "2027-02-01" }], createdAt: at });
  assert.deepEqual(n, {
    kind: "newEvents", type: "field", refId: "the-compound", followId: "field-the-compound", name: "The Compound",
    count: 1, events: [{ id: "e1", title: "Op", date: "2027-02-01", endDate: null }], createdAt: at, read: false,
  });
  const many = Array.from({ length: 25 }, (_, i) => ({ id: `e${i}`, title: "x", date: "2027-02-01" }));
  const m = notificationDoc({ type: "major", refId: "u", name: "Org", events: many, createdAt: at });
  assert.equal(m.count, 25);
  assert.equal(m.events.length, 20);
});

test("email: subject, escaping, links, more line, off link", () => {
  const events = Array.from({ length: 12 }, (_, i) => ({ id: `e${i}`, title: i === 0 ? "<b>Night</b> & Day" : `Game ${i}`, dateText: "Sat, Feb 1" }));
  const { subject, html, text } = renderFollowAlertEmail({
    type: "field", refId: "the-compound", name: "Tom's Field", events,
    appUrl: "https://playerapp.airsoftatlas.app/", offUrl: "https://fn.example/off?u=1&k=2&t=3",
  });
  assert.equal(subject, "Tom's Field has new events in the Atlas app");
  assert.ok(html.includes("Tom&#39;s Field"));
  assert.ok(html.includes("&lt;b&gt;Night&lt;/b&gt; &amp; Day"));
  assert.ok(!html.includes("<b>Night</b>"));
  assert.ok(html.includes("?event=e0"));
  assert.ok(html.includes("?field=the-compound"));
  assert.ok(html.includes("And 2 more in the app."));
  assert.ok(!html.includes("?event=e11"));
  assert.ok(html.includes("https://fn.example/off?u=1&amp;k=2&amp;t=3"));
  assert.ok(text.includes("Turn off these emails: https://fn.example/off?u=1&k=2&t=3"));
});

test("email for one Major event links to the event", () => {
  const { html } = renderFollowAlertEmail({ type: "major", refId: "org1", name: "RealSim", events: [{ id: "bm1", title: "Black Mire", dateText: "" }], appUrl: "https://playerapp.airsoftatlas.app/", offUrl: "https://x/off" });
  assert.ok(html.includes("just listed a new event"));
  assert.ok(html.includes("See the event"));
  assert.ok(!html.includes("?field="));
});

test("off-link params are checked", () => {
  const token = "a".repeat(36);
  assert.deepEqual(readOffParams({ u: "abcDEF1234567", k: "field-the-compound", t: token }), { uid: "abcDEF1234567", fid: "field-the-compound", token });
  assert.equal(readOffParams({ u: "abc", k: "field-x", t: token }), null);
  assert.equal(readOffParams({ u: "abcDEF1234567", k: "team-x", t: token }), null);
  assert.equal(readOffParams({ u: "abcDEF1234567", k: "field-x", t: "zz" }), null);
  assert.equal(readOffParams({}), null);
  assert.equal(offLinkUrl("https://x/off", "u1", "field-a", "t1"), "https://x/off?u=u1&k=field-a&t=t1");
});

test("off page escapes the name and carries the form", () => {
  const p = renderOffPage({ state: "confirm", name: "<x>", formAction: "https://x/off", fields: { u: "1", k: "field-a", t: "b" } });
  assert.ok(p.includes("&lt;x&gt;"));
  assert.ok(p.includes('method="post"'));
  assert.ok(p.includes('name="k" value="field-a"'));
});
