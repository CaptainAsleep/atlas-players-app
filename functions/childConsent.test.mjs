// The parent consent words live in src/ChildConsent.jsx (hashed in the
// app) and their hash in cards.CHILD_CONSENT. This fails if one changes
// without the other.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { CHILD_CONSENT, childConsentProblem, childConsentIsCurrent } from "./cards.js";

const src = readFileSync(new URL("../src/ChildConsent.jsx", import.meta.url), "utf8");

test("app's child consent words match the server's version and hash", () => {
  const version = /CHILD_CONSENT_VERSION = "([^"]+)"/.exec(src)[1];
  const arr = /CHILD_CONSENT_TERMS = (\[[\s\S]*?\n\]);/.exec(src)[1];
  const terms = JSON.parse(arr.replace(/,\s*\]$/, "]"));
  const hash = createHash("sha256").update(terms.join("\n")).digest("hex");
  assert.equal(version, CHILD_CONSENT.version);
  assert.equal(hash, CHILD_CONSENT.sha256);
  assert.equal(childConsentProblem({ version, termsHash: hash }), null);
  assert.equal(childConsentProblem({ version, termsHash: "x" }), "terms");
  assert.equal(childConsentIsCurrent({ choice: "in", version }), true);
  assert.equal(childConsentIsCurrent({ choice: "in", version: "old" }), false);
});
