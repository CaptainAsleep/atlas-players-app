import { onCall, onRequest, HttpsError } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue, Timestamp } from "firebase-admin/firestore";
import Stripe from "stripe";
import { onDocumentCreated, onDocumentDeleted, onDocumentUpdated, onDocumentWritten } from "firebase-functions/v2/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";
import * as feedback from "./feedback.js";
import * as emptyTeam from "./emptyTeam.js";
import * as cards from "./cards.js";
import * as cardPhotos from "./cardPhotos.js";
import * as presets from "./accountPresets.js";
import * as feed from "./feed.js";
import * as feedStore from "./feedStore.js";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { Resend } from "resend";
import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { getStorage } from "firebase-admin/storage";
import { SelectionError, resolveSelections, normalizeSelectionGroups, assertCapacity, assertCapacityForTickets, snapshotSelections, selectionPairs } from "./selections.js";
import { TicketError, readTicketRequest, attendeeShape, roleKeysOf, resolveTicketAddons, ticketFees, ticketLineItems } from "./tickets.js";
import { RegistrationError, checkTicketAnswers, registrationHasRequired } from "./registration.js";
import { renderGuestButtonEmail } from "./guestButton.js";
import { GuestError, readGuestRequest, splitGuestMoney, nextRateCount, placeholderCallsign, renderGuestConfirmationEmail, renderGuestReminderEmail, guestReminderDue, dayNumber, accountProfileWrites, BUYER_KEY, normEmail, formatPhone, guestEmailFrame, readGuestSignatures, guestSignatureDocs, waiverLinkUrl, isWaiverToken, waiverStepsFor, waiverLinkSigIds, waiverLinkDocs, readWaiverLinkSign } from "./guest.js";
import * as ownerAccounts from "./ownerAccounts.js";
import { DISCOUNT_FLOOR_CENTS, discountKey, discountLabel, checkCodeUsable, applyDiscount } from "./discounts.js";
import { ticketKeysForBooking, ticketContext, missingForTicket, mergeAnswerEdit, answersDeleteBefore, renderMissingAnswersEmail } from "./answers.js";
import { passedFeeCents as computePassedFeeCents } from "./fees.js";
import { SkinError, normalizeSkinRequest, resolveSkinPurchase, skinKeyPart, skinMetadata, parseSkinMetadata, readSkinGrantState, writeSkinGrant, eventPerkSkin, bookingEarnsPerk, grantPerkSkin } from "./skins.js";
import * as yir from "./yearInReview.js";
import { signedInRecently, purgeCutoff, purgeDue, UID_KEYED_COLLECTIONS, UID_FIELD_QUERIES } from "./accountClosure.js";
import { checkoutAction, paymentKindOf, paymentIssueId, paymentIssueDoc, renderPaymentIssueAlert } from "./paymentSafety.js";

initializeApp();

// Stored via `firebase functions:secrets:set RESEND_API_KEY` — the same
// Resend account/key already used for the field-owner welcome email in
// the separate atlas-email-sender CLI project.
const resendApiKey = defineSecret("RESEND_API_KEY");
// Full-access Resend key used ONLY to read unsubscribes before the Year in
// Review send (2026-12-16). RESEND_API_KEY is sending-only, and Resend
// returns 401 for contact reads with it, so it stays sending-only.
const resendContactsKey = defineSecret("RESEND_CONTACTS_API_KEY");

// Every Atlas email (player-facing and field-owner-facing) is signed as
// Michael personally, not "The Atlas team" — same sender identity used
// everywhere across this pipeline.
const ATLAS_EMAIL_FROM = "Airsoft Atlas <welcome@airsoftatlas.app>";

// Booking confirmations use their own address (per Michael, Sep 2026) —
// same "Airsoft Atlas" signature, same verified airsoftatlas.app
// domain (Resend verifies per-domain, so no separate DNS/Resend setup
// is needed for a new local part on an already-verified domain), just a
// distinct From so booking receipts are visually distinguishable from
// the welcome emails in a player's inbox.
const BOOKING_EMAIL_FROM = "Airsoft Atlas <bookingconfirmation@airsoftatlas.app>";

// Team-officer emails send from their own address (teams@, already covered
// by the verified airsoftatlas.app domain — no new Resend/DNS setup).
const TEAM_EMAIL_FROM = "Airsoft Atlas <teams@airsoftatlas.app>";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const templatesDir = path.join(__dirname, "templates");
const signupWelcomeTemplate = readFileSync(path.join(templatesDir, "signup-welcome.html"), "utf-8");
const verifyEmailSectionTemplate = readFileSync(path.join(templatesDir, "verify-email-section.html"), "utf-8");
const bookingConfirmationFirstTemplate = readFileSync(path.join(templatesDir, "booking-confirmation-first.html"), "utf-8");
const bookingConfirmationRepeatTemplate = readFileSync(path.join(templatesDir, "booking-confirmation-repeat.html"), "utf-8");
const teamOfficerWelcomeTemplate = readFileSync(path.join(templatesDir, "team-officer-welcome.html"), "utf-8");
const packingListTemplate = readFileSync(path.join(templatesDir, "packing-list.html"), "utf-8");
const venueRequestTemplate = readFileSync(path.join(templatesDir, "venue-request.html"), "utf-8");
const organizerWelcomeTemplate = readFileSync(path.join(templatesDir, "organizer-welcome.html"), "utf-8");
// Field-claim emails (2026-10-13): branded on the same shell as the other
// Atlas emails, replacing Firebase's default verification email and the
// old bare-bones inline-HTML claim code.
const ownerClaimVerifyTemplate = readFileSync(path.join(templatesDir, "owner-claim-verify.html"), "utf-8");
const fieldClaimCodeTemplate = readFileSync(path.join(templatesDir, "field-claim-code.html"), "utf-8");
const playerVerifyEmailTemplate = readFileSync(path.join(templatesDir, "player-verify-email.html"), "utf-8");
const passwordResetTemplate = readFileSync(path.join(templatesDir, "password-reset.html"), "utf-8");
// Field Staff Logins (2026-10-27).
const staffInviteTemplate = readFileSync(path.join(templatesDir, "staff-invite.html"), "utf-8");
const childGraduationTemplate = readFileSync(path.join(templatesDir, "child-graduation.html"), "utf-8");
const staffVerifyEmailTemplate = readFileSync(path.join(templatesDir, "staff-verify-email.html"), "utf-8");
// Staff controls (2026-11-29): assignment / permanent / can't-make-it notices.
const staffNoticeTemplate = readFileSync(path.join(templatesDir, "staff-notice.html"), "utf-8");
import { isPartyBooking, renderPartyBookingEmail } from "./bookingPartyEmail.js";
import { noPayoutsPriceTBA } from "./priceTba.js";
import { hasVenueWaiver, venueSigId } from "./venueWaiver.js";
import { attendeeWaiverPatch } from "./waiverBackfill.js";
import { hasPackingList, packingProgress, packingAttendeeKeys, packingItems, packCheckOutcome } from "./packingList.js";
import { termsOf, sameTerms, normalizeCounter, VenueRequestError, approvalNeeded, describeTerms, changedTermLabels, cleanNote, venueChecksIn, organizerChecksIn } from "./venueRequests.js";
import { renderPackingBlock, insertPackingBlock, addDaysStr, localDateIn } from "./packingEmail.js";
import { bookingEmailOf, docsForBooking, fitAttachments, docIdKey, renderOrganizerBlock, renderOrganizerParagraphs, renderOrdersEmailInner } from "./bookingDocs.js";
import { FULL_FACE_ACK_VERSION, readYouthRules, childYouthStatus, blockedMessage, encodeYouthFlags, decodeYouthFlags } from "./youthRules.js";
import { isEventClosed, stateFromCity, dayOfPriceStartMs, isDayOfPricing, eventCloseMs, timeZoneForState, salesCutoffMs, isSalesClosed } from "./eventClose.js";
import { MAX_TEAM_TICKETS, TeamTicketError, normalizeRecipient, normalizeTeamPurchase, teamTicketTotals, acceptDeadlineMs, teamDraftId, joinNames, fmtUsd } from "./teamTickets.js";
import { RENTAL_HOLD_MS, stockOf, maxPerPersonOf, qtyOf, normalizeRentalPicks, countBookedRentals, countHeldRentals, assertRentalStock, samePicks } from "./rentalInventory.js";
import { GIFT_MONTHLY_CAP, monthStartUtc, capResetLabel, parseExpiresAtMs, cleanGiftNote, callsignVariants, restoredFreeEntryExpiry } from "./voucherGift.js";
import { reserveBookingCode, writeBookingCode, normalizeBookingCode, bookingCodeDocId, bookingCodeIndexId, renderCheckInCodeBlock } from "./bookingCode.js";
import { movedBookingId, normalizeMoveEmail, planBookingMove, buildMovedBooking, buildMovedMirror, renderMovedToEmail, renderMovedFromEmail, maskMoveEmail, moveAccess, nextMoveCount } from "./moveBooking.js";
import { profileChanged, todayInDetroit, collectProfileCopyUpdates, applyProfileCopyUpdates } from "./profileSync.js";
import { STAFF_CAP, STAFF_INVITE_COOLDOWN_MS, STAFF_VERIFY_COOLDOWN_MS, normalizeStaffEmail, isValidEmail, cleanStaffName, cleanPermissions, jobsLabel, crewCollectionPath, eventOwnCrewScope, staffWindowFor, staffAccess, computeStaffSummary, sameSummary, assignmentChange } from "./staff.js";
import { normalizeArea, sameArea, summarizeAreas } from "./playerAreas.js";
import { summarizeSale, renderOrganizerSaleEmail } from "./saleAlert.js";
import * as follow from "./followAlerts.js";
import { statsDayKey, planView, planCheckoutStart, shouldSkipView, canReadEventStats, summarizeFunnel, normalizeFunnelRequest, isValidEventId } from "./eventStats.js";
import { GRADUATION_TTL_MS, GRADUATION_RESEND_COOLDOWN_MS, GRADUATION_MAX_WRITES, newGraduationToken, hashGraduationToken, isWellFormedToken, isValidDependentId, maskEmail, formatGraduationExpiry, mirrorHasChildren, planChildClaim } from "./childGraduation.js";

// Plain [token] -> value substitution, same style already proven in
// atlas-email-sender/send.mjs (html.split(token).join(value)) — no
// templating library needed for this.
// Team names and callsigns are user-typed, so anything that lands in an
// HTML email gets escaped first.
function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

function fillTemplate(html, replacements) {
  let out = html;
  for (const [token, value] of Object.entries(replacements)) {
    out = out.split(token).join(value ?? "");
  }
  return out;
}

// Mirrors formatDate()/formatTimeStr() in the player app's src/App.jsx —
// kept in sync manually since functions/ and src/ don't share a module
// here (same reasoning already documented next to distanceMilesServer
// above).
function formatEventDateForEmail(dateStr, endDateStr) {
  if (!dateStr) return "";
  const opts = { weekday: "short", month: "short", day: "numeric" };
  const start = new Date(dateStr + "T00:00:00");
  const startFmt = start.toLocaleDateString("en-US", opts);
  if (!endDateStr) return startFmt;
  const end = new Date(endDateStr + "T00:00:00");
  return `${startFmt} – ${end.toLocaleDateString("en-US", opts)}`;
}
function formatTimeStrForEmail(t) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t || "");
  if (!m) return t || "";
  let h = parseInt(m[1], 10);
  const suffix = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${m[2]} ${suffix}`;
}

// Stored via `firebase functions:secrets:set STRIPE_SECRET_KEY` and
// `firebase functions:secrets:set STRIPE_WEBHOOK_SECRET` — never hardcoded,
// never in this repo. See the setup steps for exactly how to set these.
const stripeSecretKey = defineSecret("STRIPE_SECRET_KEY");
const stripeWebhookSecret = defineSecret("STRIPE_WEBHOOK_SECRET");
// A second, separate signing secret — Connect requires its own webhook
// destination specifically scoped to "Events on connected accounts"
// (discovered this can't be toggled on an existing "Your account"
// destination after creation, only chosen at creation time), and each
// destination gets its own distinct secret from Stripe. Both destinations
// point at this same function, so this function now has to be able to
// verify either one.
const stripeConnectWebhookSecret = defineSecret("STRIPE_CONNECT_WEBHOOK_SECRET");

// Atlas Standard: $0/month subscription — Atlas's entire revenue on a
// local field is the per-ticket platform fee computed in
// computeStandardFee() below, applied inside createBookingCheckout.
// (The old per-tier Stripe subscription infra — TIER_PRICE_IDS,
// PRICE_ID_TO_TIER, FIELD_CAPS, BILLING_PORTAL_CONFIG_ID — was removed
// 2026-09 when the flat $50/$200/$350 tiers were eliminated; nobody was
// ever a real paying subscriber on them.)

// Called from the owner app to start (or resume) Stripe Connect onboarding
// — this is the "get paid for player bookings" flow, entirely separate
// from the subscription checkout above. Creates a real Standard connected
// account for this owner if they don't already have one (matching the
// account architecture decided early on: field owners manage their own
// real Stripe account directly, not something Atlas operates on their
// behalf), then returns a Stripe-hosted onboarding link where they enter
// their own bank details directly with Stripe — this app's code never
// sees that information, same principle as the subscription checkout.
// Stripe Connect onboarding return/refresh origins, one per app.
const OWNER_APP_ORIGIN = "https://ownerapp.airsoftatlas.app";
const MAJOR_APP_ORIGIN = "https://majorapp.airsoftatlas.app";

export const createConnectOnboardingLink = onCall(
  { secrets: [stripeSecretKey], invoker: "public" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Must be signed in.");
    }
    const uid = request.auth.uid;
    const stripe = new Stripe(stripeSecretKey.value());
    const db = getFirestore();
    const ownerRef = db.collection("owners").doc(uid);
    const ownerSnap = await ownerRef.get();
    const ownerData = ownerSnap.data() || {};

    // Reuse an existing connected account for this owner rather than
    // creating a fresh one every time they open this flow.
    let accountId = ownerData.stripeConnectAccountId;
    if (!accountId) {
      const account = await stripe.accounts.create({
        type: "standard",
        email: ownerData.email || request.auth.token?.email,
        metadata: { firebaseUid: uid },
      });
      accountId = account.id;
      await ownerRef.set({ stripeConnectAccountId: accountId }, { merge: true });
    }

    // Account Links expire quickly and are single-use by design — always
    // generate a fresh one rather than trying to cache or reuse one.
    // Which app sent the owner here decides where Stripe sends them back.
    // Only these two origins are ever used; a URL is never taken from the client.
    const appOrigin = request.data?.app === "major" ? MAJOR_APP_ORIGIN : OWNER_APP_ORIGIN;
    const accountLink = await stripe.accountLinks.create({
      account: accountId,
      refresh_url: `${appOrigin}/?connect=refresh`,
      return_url: `${appOrigin}/?connect=return`,
      type: "account_onboarding",
    });

    return { url: accountLink.url };
  }
);

// A direct, real-time check of an owner's actual Connect status — a
// pragmatic fallback after account.updated proved genuinely unreliable
// here (repeatedly not firing, or arriving as a newer-generation event
// this webhook doesn't verify against). Rather than keep chasing which
// exact webhook event Stripe will send, this just asks Stripe directly
// for the real, current answer and writes it straight to Firestore — no
// webhook involved at all, so nothing here depends on one arriving.
export const checkPayoutsStatus = onCall(
  { secrets: [stripeSecretKey], invoker: "public" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Must be signed in.");
    }
    const uid = request.auth.uid;
    const stripe = new Stripe(stripeSecretKey.value());
    const db = getFirestore();
    const ownerRef = db.collection("owners").doc(uid);
    const ownerSnap = await ownerRef.get();
    const accountId = ownerSnap.data()?.stripeConnectAccountId;
    if (!accountId) {
      return { payoutsEnabled: false };
    }

    // Balance pulled alongside the account status so the owner app can show
    // real pending/available totals (see the Payouts screen's "why haven't
    // I been paid" reassurance) without a second round trip. USD-only sum
    // — Atlas doesn't currently support other currencies anywhere else, so
    // there's nothing to gain from breaking this out per-currency yet.
    const [account, balance] = await Promise.all([
      stripe.accounts.retrieve(accountId),
      stripe.balance.retrieve({}, { stripeAccount: accountId }),
    ]);
    const sumUsdCents = (buckets) =>
      (buckets || []).filter((b) => b.currency === "usd").reduce((sum, b) => sum + b.amount, 0);
    const balanceAvailableCents = sumUsdCents(balance.available);
    const balancePendingCents = sumUsdCents(balance.pending);

    // account.settings.payouts.schedule comes back on a plain retrieve, no
    // expand needed — {interval: "daily"|"weekly"|"monthly"|"manual",
    // delay_days, weekly_anchor?, monthly_anchor?}. Cached on the owner doc
    // so the owner app can show a real payout-timing estimate (e.g. on the
    // post-event payout celebration) without a live Stripe call every time.
    await ownerRef.set(
      {
        payoutsEnabled: account.payouts_enabled,
        chargesEnabled: account.charges_enabled,
        connectOnboardingComplete: account.details_submitted,
        payoutSchedule: account.settings?.payouts?.schedule || null,
        balanceAvailableCents,
        balancePendingCents,
        balanceCheckedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    return { payoutsEnabled: account.payouts_enabled, balanceAvailableCents, balancePendingCents };
  }
);

// Player booking-fee checkout — the actual money-moving transaction, using
// a "destination charge": the player pays the full amount (entry cost +
// Atlas's booking fee) in one transaction, Stripe automatically routes the
// entry-cost portion to the field owner's own connected account, and
// Atlas's application fee is retained automatically. No manual transfer
// step. The booking record itself is NOT created here — only once the
// webhook below confirms payment actually succeeded, since a real booking
// should never exist for a payment that never went through.
// Shared by createBookingCheckout and bookFreeEvent below — resolves the
// real entry price (the event's flat price + whichever Price Options
// choice, if any, was picked) and validates that choice. The only place
// this logic lives, so the paid and free booking paths can never drift
// out of sync with each other on what a given selection actually costs.
//
// The logic itself lives in ./selections.js (pure + unit-tested). A legacy
// event (single `priceOptions` group — every field-owner event) resolves
// exactly as it always did; an organizer event with `selectionGroups`
// resolves one choice per group from `selections` ({ groupId: choiceId }).
// For grouped events `selectedChoice` is a compat object (labels joined,
// prices summed) so callers written for the single choice keep working.
//
// Prepay vs. day-of pricing (2026-10-30): when the event has a dayOfPrice
// and it's now game day in the field's time zone (see eventClose.js), that
// price replaces the base `price` before anything else is resolved — so all
// three booking paths charge whatever price is in effect at this moment.
// Add-on choices are unaffected. fieldData is only used for the field's
// state (time zone); pass it whenever it's known.
function resolveEntryPrice(eventData, selectedChoiceId, selections, fieldData) {
  const state = eventData.venueState || stateFromCity(fieldData?.city);
  const dayOf = isDayOfPricing(eventData, state, Date.now());
  const priced = dayOf ? { ...eventData, price: eventData.dayOfPrice } : eventData;
  const priceTier = dayOfPriceStartMs(eventData, state) == null ? null : dayOf ? "day_of" : "prepay";
  try {
    const r = resolveSelections(priced, { selectedChoiceId, selections });
    return { entryPriceCents: r.entryPriceCents, selectedChoice: r.selectedChoice, selections: r.selections, resolved: r, priceTier };
  } catch (err) {
    if (err instanceof SelectionError) throw new HttpsError(err.code, err.message);
    throw err;
  }
}

// Hard per-choice cap (organizer events). Counts the heads already on
// events/{id}/bookings that picked each capped choice — no counter field,
// so nothing extra to keep in sync on cancel. Only reads when a picked
// choice actually has a capacity. Pass `t` to read inside a transaction
// (bookFreeEvent / bookEventWithVoucher); the paid webhook never calls this
// — money has already been taken, so it can't reject.
async function assertSelectionCapacity(eventRef, eventData, resolved, attendeeCount, t) {
  if (!resolved?.grouped) return;
  const groups = normalizeSelectionGroups(eventData);
  const capped = resolved.selections.some((s) => typeof groups.find((g) => g.id === s.groupId)?.choices.find((c) => c.id === s.choiceId)?.capacity === "number");
  if (!capped) return;
  const col = eventRef.collection("bookings");
  const snap = await (t ? t.get(col) : col.get());
  try {
    assertCapacity(eventData, resolved, snap.docs.map((d) => d.data()), attendeeCount);
  } catch (err) {
    if (err instanceof SelectionError) throw new HttpsError(err.code, err.message);
    throw err;
  }
}

// Shared validation for a player's rental-item picks, same trust model as
// resolveEntryPrice above: the client sends only ids (which rentals it
// wants), never a price, and this looks up each one's authoritative
// priceCents straight from the field's own saved rental catalog
// (fieldData.rentals — already fetched by createBookingCheckout, no extra
// read). A rental with no priceCents (saved before this feature existed,
// or a blank/zero price) is treated as unavailable to select rather than
// ever trusting a client-supplied number. Only createBookingCheckout calls
// this — bookFreeEvent never reaches it, since a free event with a rental
// selected has a nonzero total and routes to checkout instead.
// 2026-10-24: picks carry a quantity ([{id, qty}], see rentalInventory.js);
// an older client's plain id list arrives as qty 1 each. Each item's qty is
// capped at its maxPerPerson x the booking's attendee count. Stock (the
// item's per-event `quantity`) is checked separately, in
// createBookingCheckout's hold transaction.
// Bookings close when the event's end passes (2026-10-24) — see eventClose.js
// for the rule. The same check runs in the player app; this is the real gate
// for all three booking paths. (The webhook never checks: payment already
// happened by then.)
function assertEventStillOpen(eventData, fieldData) {
  const state = eventData.venueState || stateFromCity(fieldData?.city);
  if (isEventClosed(eventData, state, Date.now())) {
    throw new HttpsError("failed-precondition", "This event has already ended — bookings are closed.");
  }
}

// Ticket sales cutoff (2026-11-28): every NEW purchase — paid checkout, free
// booking, voucher booking, team-ticket purchase — stops at the event's
// salesCloseDate/salesCloseTime. Claiming an already-bought team ticket,
// assigning one, check-in and cancelling keep using assertEventStillOpen.
function assertSalesOpen(eventData, fieldData) {
  assertEventStillOpen(eventData, fieldData);
  // priceTBD (2026-12-14): listed before the owner has set a price. No new
  // booking of any kind (free, paid, voucher, team, guest) until it's cleared
  // by the owner saving a price (or ticking Free) in the owner app.
  if (eventData.priceTBD === true) {
    throw new HttpsError("failed-precondition", "This event's price hasn't been set yet, so booking isn't open.");
  }
  if (isSalesClosed(eventData, eventData.venueState || stateFromCity(fieldData?.city), Date.now())) {
    throw new HttpsError("failed-precondition", "Ticket sales for this event have closed.");
  }
}

// A checkout opened near the sales cutoff expires at the cutoff, or 31 min
// out if that's later (Stripe's 30-minute floor), so one started in the last
// half hour can still finish a little past it (accepted; the webhook never
// re-checks). Never lengthens an expiry that's already shorter.
function clampExpiryToSalesCutoff(sessionParams, eventData, fieldData) {
  const cut = salesCutoffMs(eventData, eventData.venueState || stateFromCity(fieldData?.city));
  const nowMs = Date.now();
  if (cut == null || cut >= nowMs + 24 * 3600 * 1000) return;
  const exp = Math.floor(Math.max(cut, nowMs + 31 * 60 * 1000) / 1000);
  if (sessionParams.expires_at == null || sessionParams.expires_at > exp) sessionParams.expires_at = exp;
}

function resolveRentalsTotal(fieldData, picks, attendeeCount = 1) {
  if (!Array.isArray(picks) || picks.length === 0) return { rentalsCents: 0, selectedRentalDetails: [] };
  const catalog = Array.isArray(fieldData.rentals) ? fieldData.rentals : [];
  const selectedRentalDetails = picks.map(({ id, qty }) => {
    const rental = catalog.find((r) => r.id === id && typeof r.priceCents === "number" && r.priceCents > 0);
    if (!rental) {
      throw new HttpsError("invalid-argument", "One of the selected rental items isn't available for this field anymore.");
    }
    const cap = maxPerPersonOf(rental) * Math.max(1, attendeeCount);
    if (qty > cap) {
      throw new HttpsError("invalid-argument", `You can rent at most ${cap} ${rental.name} for this booking.`);
    }
    return { id: rental.id, name: rental.name, priceCents: rental.priceCents, qty };
  });
  const rentalsCents = selectedRentalDetails.reduce((sum, r) => sum + r.priceCents * r.qty, 0);
  return { rentalsCents, selectedRentalDetails };
}

// Atlas Standard's platform fee: 3.5% + $1.30, capped at $5.00 total.
// Whether the player pays this on top (feeModel "pass_to_player", the
// default) or it's deducted from the field's payout (feeModel "absorb")
// is decided by the caller — this only computes the fee amount itself,
// same number either way.
// Major events (organizer-hosted, see isMajorEvent below) use the same
// formula with the $5 cap removed, and the fee is always absorbed by the
// host — see createBookingCheckout.
function computeStandardFee(entryPriceCents, uncapped = false) {
  const fee = Math.round(entryPriceCents * 0.035) + 130;
  return uncapped ? fee : Math.min(fee, 500);
}

// A "Major" event is created by an organizer who owns no field: it carries
// isMajor + hostOwnerId, has no fieldId, and keeps its venue inline on the
// event doc (venueName/address/venueCity/venueState, optional lat/lng and
// minimumAge). Both flags are required, and isMajor is only ever read from
// the stored event doc — never from a request — and is locked after create
// by firestore.rules.
// Organizer (Major) events choose their fee model per event (2026-11-23):
// "pass_to_player" adds the fee at checkout; anything else, including no
// choice saved, absorbs it from the organizer's payout. Always read from
// the stored event doc, never from a request.
function majorPassesFee(eventData) {
  return eventData?.feeModel === "pass_to_player";
}

// 2026-11-24: Majors may also choose "split_processing" (organizer absorbs
// Atlas's platform part, player pays the card processing estimate; see
// fees.js). Anything unknown or unset absorbs, as before.
function majorFeeModel(eventData) {
  const m = eventData?.feeModel;
  return m === "pass_to_player" || m === "split_processing" ? m : "absorb";
}

function isMajorEvent(eventData) {
  return eventData?.isMajor === true && !!eventData?.hostOwnerId;
}

// One place that answers "who gets paid for / manages this event, and what
// field-like data applies to it". For an ordinary event that is the field
// doc and its owner, exactly as before. For a Major it is the host plus a
// field-shaped object built from the event's inline venue. Every function
// below that used to do fields.doc(eventData.fieldId) goes through this —
// doc(undefined) throws a generic Error on a field-less event.
async function resolveEventHost(db, eventData) {
  const isMajor = isMajorEvent(eventData);
  let fieldData = {};
  if (eventData.fieldId) {
    fieldData = (await db.collection("fields").doc(eventData.fieldId).get()).data() || {};
  } else if (isMajor) {
    fieldData = {
      name: eventData.venueName || eventData.fieldName || "",
      lat: typeof eventData.lat === "number" ? eventData.lat : undefined,
      lng: typeof eventData.lng === "number" ? eventData.lng : undefined,
      minimumAge: typeof eventData.minimumAge === "number" ? eventData.minimumAge : undefined,
      // Youth rules (2026-11-28): a Major keeps them on the event, a field
      // event on the field doc — both read through readYouthRules.
      minAgeWithGuardian: typeof eventData.minAgeWithGuardian === "number" ? eventData.minAgeWithGuardian : undefined,
      fullFaceUnderAge: typeof eventData.fullFaceUnderAge === "number" ? eventData.fullFaceUnderAge : undefined,
      // An organizer has no field to hold a rentals catalog, so their
      // add-ons live on the event itself, in the same shape as
      // field.rentals — resolveRentalsTotal and everything downstream of
      // it then work unchanged.
      rentals: Array.isArray(eventData.rentals) ? eventData.rentals : [],
    };
  }
  const ownerId = eventData.hostOwnerId || fieldData.ownerId || null;
  return { fieldData, ownerId, isMajor };
}

// --- Child profiles / multi-attendee bookings -----------------------------
// A booking is one guardian plus up to 4 child profiles (users/{uid}/
// dependents). Keep these two constants in sync by hand with
// MAX_ATTENDEES_PER_BOOKING / ADULT_AGE in the player app's
// src/hooks/useDependents.js — functions/ and src/ share no module.
const MAX_DEPENDENTS_PER_BOOKING = 4;
const ADULT_AGE = 18;
// Child-only bookings (2026-10-21): a parent may book only their child
// profile(s) without a ticket for themselves (drop-off, or watching without
// playing). Then the whole booking can be children, up to this many — the
// same 5-per-booking cap the player app enforces (MAX_ATTENDEES_PER_BOOKING).
const MAX_ATTENDEES_PER_BOOKING = 5;
// Booking docs written for a child-only booking carry guardianPlaying:false
// (absent = the parent is playing, which is every booking before this).

// Whole years old on a date, from plain YYYY-MM-DD strings (no Date
// objects, so no timezone drift on a birthday). Mirrors ageOnDate() in
// src/hooks/useDependents.js. null = malformed.
function ageOnDateServer(dob, onDate) {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob || "");
  const o = /^(\d{4})-(\d{2})-(\d{2})/.exec(onDate || "");
  if (!d || !o) return null;
  let age = Number(o[1]) - Number(d[1]);
  if (Number(o[2]) < Number(d[2]) || (Number(o[2]) === Number(d[2]) && Number(o[3]) < Number(d[3]))) age -= 1;
  return age;
}

// Fee for a booking of N tickets: every ticket carries its own
// computeStandardFee(entry), and rentals (which grow the fee base) count
// once, on the last ticket — so N=1 is byte-identical to the old single
// computeStandardFee(entry + rentals). A $0 entry (free event + paid
// rentals) adds no per-ticket fee for the extra people.
function computeBookingFeeCents(entryPriceCents, chargeableCents, attendeeCount, uncapped = false) {
  const perTicketFeeCents = entryPriceCents > 0 ? computeStandardFee(entryPriceCents, uncapped) : 0;
  return {
    perTicketFeeCents,
    bookingFeeCents: (attendeeCount - 1) * perTicketFeeCents + computeStandardFee(chargeableCents, uncapped),
  };
}

// A usable US phone number: exactly 10 digits (area code included), with an
// optional leading country-code 1. Mirrors normalizeUSPhone() in the player
// app's src/hooks/useDependents.js.
function hasValidPhone(raw) {
  let digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 11 && digits[0] === "1") digits = digits.slice(1);
  return digits.length === 10 && digits[0] !== "0" && digits[0] !== "1";
}

// Validates everything about who's coming, server-side, for all three
// booking paths (paid checkout, free, voucher): each child profile is the
// caller's own, still under 18 on the event's start date, old enough for
// the field's minimum age, has a signed waiver doc, and the guardian has a
// phone number on file. Returns the guardian + a snapshot of each child.
async function resolveAttendees(db, { uid, eventId, eventData, fieldData, profileData, dependentIds, guardianPlaying = true, guardianOnSite = false, fullFaceAck = false }) {
  const ids = Array.isArray(dependentIds) ? dependentIds : [];
  if (!guardianPlaying && ids.length === 0) {
    throw new HttpsError("invalid-argument", "Pick at least one person to book for.");
  }
  if (ids.length === 0) return { attendeeCount: 1, dependents: [], guardianPlaying: true };
  if (!ids.every((id) => typeof id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(id)) || new Set(ids).size !== ids.length) {
    throw new HttpsError("invalid-argument", "Invalid attendee list.");
  }
  if (guardianPlaying && ids.length > MAX_DEPENDENTS_PER_BOOKING) {
    throw new HttpsError("invalid-argument", `A booking can include you plus up to ${MAX_DEPENDENTS_PER_BOOKING} children.`);
  }
  if (!guardianPlaying && ids.length > MAX_ATTENDEES_PER_BOOKING) {
    throw new HttpsError("invalid-argument", `A booking can include up to ${MAX_ATTENDEES_PER_BOOKING} children.`);
  }
  const profile = profileData || (await db.collection("users").doc(uid).get()).data() || {};
  if (!hasValidPhone(profile.phone)) {
    throw new HttpsError("failed-precondition", "Add a 10-digit phone number (with area code) in My Account before booking with a child — the field needs a way to reach you.");
  }
  const youth = readYouthRules(fieldData);
  const depRefs = ids.map((id) => db.collection("users").doc(uid).collection("dependents").doc(id));
  const sigRefs = ids.map((id) => db.collection("waiverSignatures").doc(`${uid}_${eventId}_${id}`));
  // Child-only: the parent also acknowledged the "you are not playing"
  // section of the guardian notice — one immutable doc per child.
  // Required on every child-only booking, waiver or not (2026-11-28): it's
  // its own tick on the booking screen now, not part of the waiver.
  const absentRefs = ids.map((id) => db.collection("waiverSignatures").doc(`${uid}_${eventId}_${id}_absent`));
  // Venue waiver (Majors): one more immutable doc per child.
  const needVenue = hasVenueWaiver(eventData);
  const venueRefs = ids.map((id) => db.collection("waiverSignatures").doc(venueSigId(uid, eventId, id)));
  const [depSnaps, sigSnaps, absentSnaps, venueSnaps] = await Promise.all([
    Promise.all(depRefs.map((r) => r.get())),
    eventData.waiver ? Promise.all(sigRefs.map((r) => r.get())) : Promise.resolve(null),
    !guardianPlaying ? Promise.all(absentRefs.map((r) => r.get())) : Promise.resolve(null),
    needVenue ? Promise.all(venueRefs.map((r) => r.get())) : Promise.resolve(null),
  ]);
  const dependents = depSnaps.map((snap, i) => {
    if (!snap.exists) {
      throw new HttpsError("invalid-argument", "One of the selected child profiles no longer exists.");
    }
    const d = snap.data();
    // Handed over to the child's own account (claimChildProfile) — they
    // book themselves now.
    if (d.graduatedAt) {
      throw new HttpsError("failed-precondition", `${d.callsign || "A child"} has moved to their own Atlas account and books from there now.`);
    }
    const age = ageOnDateServer(d.dob, eventData.date);
    if (age === null) {
      throw new HttpsError("failed-precondition", `${d.callsign || "A child"}'s birthdate is missing or invalid.`);
    }
    if (age >= ADULT_AGE) {
      throw new HttpsError("failed-precondition", `${d.callsign || "A child"} turns 18 by this event and needs their own account.`);
    }
    const status = childYouthStatus(age, youth);
    if (status.blocked) {
      throw new HttpsError("failed-precondition", blockedMessage(d.callsign, youth));
    }
    let sig = null;
    if (sigSnaps) {
      if (!sigSnaps[i].exists) {
        throw new HttpsError("failed-precondition", "Waiver must be signed for every attendee before booking.");
      }
      sig = sigSnaps[i].data();
    }
    let absentAckId = null;
    if (absentSnaps) {
      if (!absentSnaps[i].exists || absentSnaps[i].data()?.guardianAbsent !== true) {
        throw new HttpsError("failed-precondition", "Tick \"I'm not playing\" to confirm you're booking for your child only.");
      }
      absentAckId = absentSnaps[i].id;
    }
    let venueSig = null;
    if (venueSnaps) {
      if (!venueSnaps[i].exists || venueSnaps[i].data()?.waiverKind !== "venue") {
        throw new HttpsError("failed-precondition", "The venue waiver must be signed for every attendee before booking.");
      }
      venueSig = venueSnaps[i].data();
    }
    return {
      id: ids[i],
      guardianAbsentAckId: absentAckId,
      fullName: d.fullName,
      callsign: d.callsign,
      dob: d.dob,
      avatar: d.avatar || null,
      avatarUrl: d.avatarUrl || null,
      waiverSignatureId: sig ? sigSnaps[i].id : null,
      waiverVersion: sig?.waiverVersion || null,
      guardianNoticeVersion: sig?.guardianNoticeVersion || null,
      venueWaiverSignatureId: venueSig ? venueSnaps[i].id : null,
      venueWaiverVersion: venueSig?.waiverVersion || null,
      needsGuardian: status.needsGuardian,
      fullFace: status.needsFullFace,
    };
  });
  // Youth rules (2026-11-28): a child in the guardian age band needs the
  // parent on site — playing, or the "I'll be on site" tick. A child under
  // the full-face age needs the parent's full-face acknowledgement.
  const guardianBand = dependents.filter((d) => d.needsGuardian);
  if (guardianBand.length && !guardianPlaying && !guardianOnSite) {
    throw new HttpsError("failed-precondition", `${guardianBand[0].callsign || "This child"} needs their legal guardian on site. Tick "I'll be on site for the whole event" to book.`);
  }
  if (dependents.some((d) => d.fullFace) && !fullFaceAck) {
    throw new HttpsError("failed-precondition", "Please confirm the full face protection requirement before booking.");
  }
  return { attendeeCount: (guardianPlaying ? 1 : 0) + dependents.length, dependents, guardianPlaying };
}

// The booker's own waiver docs, re-checked server-side on all three booking
// callables: the organizer's/field's waiver (uid_eventId) and, on a Major
// with one, the venue waiver (uid_eventId_venue, waiverKind "venue").
async function assertBookerWaivers(db, uid, eventId, eventData) {
  const needVenue = hasVenueWaiver(eventData);
  const [sigSnap, venueSnap] = await Promise.all([
    eventData.waiver ? db.collection("waiverSignatures").doc(`${uid}_${eventId}`).get() : Promise.resolve(null),
    needVenue ? db.collection("waiverSignatures").doc(venueSigId(uid, eventId)).get() : Promise.resolve(null),
  ]);
  if (needVenue && !(venueSnap.exists && venueSnap.data()?.waiverKind === "venue")) {
    throw new HttpsError("failed-precondition", "The venue waiver must be signed before booking.");
  }
  if (eventData.waiver && !sigSnap.exists) {
    throw new HttpsError("failed-precondition", "Waiver must be signed before booking.");
  }
}

// The two youth-rule ticks, read the same way on every booking path. Only an
// explicit true counts, so an older app build that never sends them is
// refused only where a rule actually needs one.
function readYouthAcks(data) {
  return { guardianOnSite: data?.guardianOnSite === true, fullFaceAck: data?.fullFaceAck === true };
}

// Shared by all three booking callables: anything but an explicit false
// means the parent is playing, so an older app build that never sends the
// flag keeps today's behaviour.
function readGuardianPlaying(data) {
  return data?.guardianPlaying !== false;
}

// Same snapshot shape, for the webhook — payment has already happened by
// then, so this is deliberately tolerant: a profile deleted between
// checkout and payment degrades to the name recorded on the waiver doc
// instead of failing a booking someone already paid for.
async function snapshotDependentsForWebhook(db, uid, eventId, ids, guardianPlaying = true) {
  return Promise.all(ids.map(async (id) => {
    const [depSnap, sigSnap, absentSnap, venueSnap] = await Promise.all([
      db.collection("users").doc(uid).collection("dependents").doc(id).get(),
      db.collection("waiverSignatures").doc(`${uid}_${eventId}_${id}`).get(),
      guardianPlaying ? Promise.resolve(null) : db.collection("waiverSignatures").doc(`${uid}_${eventId}_${id}_absent`).get(),
      db.collection("waiverSignatures").doc(venueSigId(uid, eventId, id)).get(),
    ]);
    const d = depSnap.data() || {};
    const sig = sigSnap.data() || {};
    const venueOk = venueSnap.exists && venueSnap.data()?.waiverKind === "venue";
    return {
      id,
      guardianAbsentAckId: absentSnap?.exists ? absentSnap.id : null,
      fullName: d.fullName || sig.dependentName || "Child",
      callsign: d.callsign || "Child",
      dob: d.dob || null,
      avatar: d.avatar || null,
      waiverSignatureId: sigSnap.exists ? sigSnap.id : null,
      waiverVersion: sig.waiverVersion || null,
      guardianNoticeVersion: sig.guardianNoticeVersion || null,
      venueWaiverSignatureId: venueOk ? venueSnap.id : null,
      venueWaiverVersion: venueOk ? venueSnap.data().waiverVersion || null : null,
    };
  }));
}

// Non-PII only — the event-scoped booking doc is publicly readable, so it
// carries just a count and callsigns. Nothing for a solo booking, so
// existing bookings and single-player bookings look exactly as before
// (a missing attendeeCount always means 1).
// Child-only booking (guardianPlaying false): no adult entry, attendeeCount
// is just the children, and guardianPlaying:false marks the booking so
// nothing credits the parent with a game they didn't play.
function attendeePublicFields(profileData, dependents, guardianPlaying = true) {
  if (!dependents.length) return {};
  return {
    attendeeCount: (guardianPlaying ? 1 : 0) + dependents.length,
    attendees: [
      ...(guardianPlaying ? [{ kind: "adult", callsign: profileData.callsign || "Player" }] : []),
      ...dependents.map((d) => ({
        kind: "minor",
        callsign: d.callsign || "Child",
        // Youth rules (2026-11-28) — booleans only, no PII, for roster pills.
        ...(d.needsGuardian ? { guardianOnSite: true } : {}),
        ...(d.fullFace ? { fullFace: true } : {}),
      })),
    ],
    ...(guardianPlaying ? {} : { guardianPlaying: false }),
    // Set when the parent isn't playing but ticked "I'll be on site".
    ...(!guardianPlaying && dependents.some((d) => d.needsGuardian) ? { guardianOnSite: true } : {}),
    ...(dependents.some((d) => d.fullFace) ? { fullFaceAckVersion: FULL_FACE_ACK_VERSION } : {}),
  };
}

// The real snapshots (legal name, DOB, guardian contact, waiver ref) live
// in a private subcollection — readable only by the guardian and the field
// owner (firestore.rules), never on the public booking doc.
function writeAttendeeDetails(t, bookingRef, uid, profileData, dependents, guardianPlaying = true) {
  const guardianName = [profileData.firstName, profileData.lastName].filter(Boolean).join(" ") || profileData.callsign || "Guardian";
  for (const d of dependents) {
    t.set(bookingRef.collection("attendeeDetails").doc(d.id), {
      kind: "minor",
      dependentId: d.id,
      fullName: d.fullName,
      callsign: d.callsign,
      dob: d.dob,
      avatar: d.avatar,
      avatarUrl: d.avatarUrl || null,
      guardianUid: uid,
      guardianName,
      guardianPhone: profileData.phone || null,
      waiverSignatureId: d.waiverSignatureId,
      waiverVersion: d.waiverVersion,
      guardianNoticeVersion: d.guardianNoticeVersion,
      venueWaiverSignatureId: d.venueWaiverSignatureId || null,
      venueWaiverVersion: d.venueWaiverVersion || null,
      guardianPlaying,
      guardianAbsentAckId: d.guardianAbsentAckId || null,
      needsGuardianOnSite: d.needsGuardian === true,
      fullFaceRequired: d.fullFace === true,
      fullFaceAckVersion: d.fullFace ? FULL_FACE_ACK_VERSION : null,
      createdAt: new Date(),
    });
  }
}

// The posted ticket price a cancellation voucher should be worth — never
// the platform fee, never a rental's cost, never dependent on which fee
// model the field happened to be on. A booking made after this shipped
// has the real value stored directly (entryPriceCents, captured once at
// checkout-creation time via resolveEntryPrice — see createBookingCheckout).
// An older booking from before this field existed falls back to the best
// reconstruction available: back the fee out only when the player paid
// it, and always back out any rentals too, since amountPaidCents has
// always included those regardless of fee model.
function resolveVoucherAmountCents(booking, passFeeToPlayer) {
  // x attendeeCount: a party's voucher is worth every ticket they paid for
  // (missing attendeeCount = a solo booking = 1).
  // Per-ticket bookings (Phase B) store the tickets' sum — prices can differ
  // by ticket, so entryPriceCents x heads would be wrong (or null).
  if (typeof booking.ticketsTotalCents === "number") return booking.ticketsTotalCents;
  if (typeof booking.entryPriceCents === "number") return booking.entryPriceCents * Math.max(1, booking.attendeeCount || 1);
  const feeCents = typeof booking.bookingFeeCents === "number" ? booking.bookingFeeCents : 0;
  const rentalsCents = (booking.selectedRentals || []).reduce(
    (sum, r) => sum + (typeof r.priceCents === "number" ? r.priceCents * qtyOf(r) : 0), 0
  );
  // Skins bought as a booking add-on are non-refundable and stay owned.
  const skinCents = typeof booking.skinCents === "number" ? booking.skinCents : 0;
  const deduction = rentalsCents + skinCents + (passFeeToPlayer ? feeCents : 0);
  return Math.max(0, (booking.amountPaidCents || 0) - deduction);
}

// Mirrors distanceMiles() in the player app's src/App.jsx exactly — kept
// in sync manually since functions/ and src/ don't share a module here.
function distanceMilesServer(lat1, lng1, lat2, lng2) {
  const R = 3958.8;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// How close a claimed location has to be to the field to count as "at the
// field" for the Walk-On Survivor patch. Generous on purpose — GPS drift
// plus large outdoor properties (parking lots, back fields) both eat into
// this, and the only cost of being too generous is a cosmetic patch
// occasionally going to someone who was in the lot rather than at the
// counter. Too tight just means real walk-ons quietly never get it.
const WALK_ON_RADIUS_MILES = 1;

// Shared by both booking paths — resolves a client-supplied best-effort
// location (or its absence) down to a single boolean. "First-ever
// booking" is deliberately NOT decided here: that's only safe to check
// transactionally, right where each path actually creates its booking
// record, since this function runs well before that (at checkout
// creation, for the paid path — which can sit open for minutes before
// the webhook fires).
function isNearField(location, fieldData) {
  if (!location || typeof location.lat !== "number" || typeof location.lng !== "number") return false;
  if (typeof fieldData?.lat !== "number" || typeof fieldData?.lng !== "number") return false;
  return distanceMilesServer(location.lat, location.lng, fieldData.lat, fieldData.lng) <= WALK_ON_RADIUS_MILES;
}

// --- Per-ticket purchases (Phase B, 2026-12-08) -------------------------------
// Plan: claude/atlas-phase-b-app-checkout-plan.md. The app sends
// `attendees: [{ key: "self" | childId, selections, addons, answers }]` for
// Majors; each ticket gets its own team/role, price, add-ons and answers.
// Pure logic lives in tickets.js / registration.js (tested). Picks and
// answers are too big for Stripe metadata, so the paid path saves them in
// checkoutDrafts/{id} first; the webhook reads the draft.

function ticketHttpsError(err) {
  if (err instanceof TicketError || err instanceof RegistrationError) return new HttpsError("invalid-argument", err.message);
  if (err instanceof SelectionError) return new HttpsError(err.code, err.message);
  return err;
}

// An older app (no `attendees`) can't answer questions, so it can't book an
// event that asks required ones.
function assertRegistrationClient(eventData, ticketReq) {
  if (!ticketReq && registrationHasRequired(eventData?.registration)) {
    throw new HttpsError("failed-precondition", "Update Atlas to book this event: it has questions to answer when you book. Close and reopen the app to update.");
  }
}

// Validates a whole per-ticket purchase: who's coming (resolveAttendees, as
// every path), each ticket's picks and price, add-ons, and answers.
// Prices and checks a list of tickets: each ticket's picks and price,
// add-ons (role limits, per-person max) and answers. Shared by the app's
// per-ticket checkout and guest checkout (Phase C), so they can't drift.
// app: true skips "guest checkout only" questions (the app already knows).
function priceTicketList({ eventData, fieldData, tickets, nameOf, app }) {
  const groups = normalizeSelectionGroups(eventData);
  const priced = tickets.map((t) => {
    const r = resolveEntryPrice(eventData, null, t.selections, fieldData);
    return { ...t, resolved: r.resolved, selections: r.selections, entryPriceCents: r.entryPriceCents, priceTier: r.priceTier, label: r.selectedChoice?.label || "", roleKeys: roleKeysOf(groups, r.selections) };
  });
  const addons = resolveTicketAddons(fieldData?.rentals, priced.map((t) => ({ key: t.key, roleKeys: t.roleKeys, addons: t.addons })));
  const reg = eventData.registration || null;
  for (const t of priced) {
    const r = checkTicketAnswers(reg, { app, roleKeys: t.roleKeys, addonIds: (addons.perTicket[t.key] || []).map((a) => a.id), answers: t.answers });
    if (r.missing.length) {
      throw new HttpsError("failed-precondition", `${nameOf(t)}: ${r.missing.length} required question${r.missing.length === 1 ? "" : "s"} still need${r.missing.length === 1 ? "s" : ""} an answer.`);
    }
    t.cleanAnswers = r.answers;
    t.addonDetails = addons.perTicket[t.key] || [];
  }
  const entries = priced.map((t) => t.entryPriceCents);
  const uniform = entries.every((e) => e === entries[0]);
  return {
    tickets: priced,
    entries,
    addons,
    uniformEntryCents: uniform ? entries[0] : null,
    ticketsTotalCents: entries.reduce((a, b) => a + b, 0),
    priceTier: priced[0].priceTier,
    summaryChoice: priced[0].label ? { label: priced[0].label, priceCents: priced[0].entryPriceCents } : null,
  };
}

async function resolveTicketPurchase(db, { uid, eventId, eventData, fieldData, tickets, data, profileData }) {
  const shape = attendeeShape(tickets);
  const attendees = await resolveAttendees(db, { uid, eventId, eventData, fieldData, profileData, dependentIds: shape.dependentIds, guardianPlaying: shape.guardianPlaying, ...readYouthAcks(data) });
  const depById = Object.fromEntries(attendees.dependents.map((d) => [d.id, d]));
  const nameOf = (t) => (t.key === "self" ? "Your ticket" : `${depById[t.key]?.callsign || "A child"}'s ticket`);
  try {
    const priced = priceTicketList({ eventData, fieldData, tickets, nameOf, app: true });
    for (const t of priced.tickets) {
      t.kind = t.key === "self" ? "adult" : "minor";
      t.callsign = t.key === "self" ? null : depById[t.key]?.callsign || "Child";
    }
    return { attendees, ...priced };
  } catch (err) {
    throw ticketHttpsError(err);
  }
}

// Hard per-choice caps for a per-ticket purchase (reads bookings only when a
// picked choice is capped). Pass `t` inside a transaction.
async function assertTicketCapacity(eventRef, eventData, purchase, t) {
  const groups = normalizeSelectionGroups(eventData);
  const capped = purchase.tickets.some((tk) => tk.selections.some((s) => typeof groups.find((g) => g.id === s.groupId)?.choices.find((c) => c.id === s.choiceId)?.capacity === "number"));
  if (!capped) return;
  const col = eventRef.collection("bookings");
  const snap = await (t ? t.get(col) : col.get());
  try {
    assertCapacityForTickets(eventData, purchase.tickets.map((tk) => tk.resolved), snap.docs.map((d) => d.data()));
  } catch (err) {
    throw ticketHttpsError(err);
  }
}

// What the booking doc stores per ticket (public booking doc: no answers,
// no names beyond callsigns — answers go to the registrations collection).
function attendeePicksFor(purchaseTickets, eventData) {
  return purchaseTickets.map((t) => ({
    key: t.key,
    kind: t.kind,
    ...(t.callsign ? { callsign: t.callsign } : {}),
    selections: snapshotSelections(eventData, selectionPairs(t.selections)),
    addons: (t.addonDetails || []).map((a) => ({ id: a.id, name: a.name, priceCents: a.priceCents, qty: a.qty })),
    entryPriceCents: t.entryPriceCents,
  }));
}

// One registrations doc per ticket: events/{eventId}/registrations/{uid}_{key}.
// Private (firestore.rules): the account, the organizer, crew on the day.
function writeRegistrations(t, eventRef, { uid, eventId, eventData, tickets, now, source }) {
  for (const tk of tickets) {
    t.set(eventRef.collection("registrations").doc(`${uid}_${tk.key}`), {
      uid, eventId, key: tk.key, kind: tk.kind,
      ...(tk.callsign ? { callsign: tk.callsign } : {}),
      answers: tk.cleanAnswers || {},
      answeredAt: now,
      editedAt: null,
      source,
      // For the 6-month deletion job.
      eventEndDate: eventData.endDate || eventData.date || null,
    });
  }
}

// Booking-doc fields for a per-ticket purchase, rebuilt from its checkout
// draft. Labels and prices are re-derived from the event doc, add-on names
// and prices from the booking's own rental lines.
function draftBookingFields(draft, eventData, parsedRentals, ticketsTotalMeta) {
  const byId = new Map((parsedRentals || []).map((r) => [r.id, r]));
  const attendeePicks = draft.tickets.map((d) => ({
    key: d.key,
    kind: d.kind,
    ...(d.callsign ? { callsign: d.callsign } : {}),
    selections: snapshotSelections(eventData, d.selections),
    addons: (d.addons || []).map((a) => ({ id: a.id, name: byId.get(a.id)?.name || "", priceCents: byId.get(a.id)?.priceCents || 0, qty: a.qty })),
    entryPriceCents: d.entryPriceCents,
  }));
  const first = attendeePicks[0]?.selections || [];
  return {
    attendeePicks,
    ticketsTotalCents: Number(ticketsTotalMeta) || attendeePicks.reduce((s, p) => s + (p.entryPriceCents || 0), 0),
    ...(first.length > 0 ? { selections: first } : {}),
  };
}

// --- Discount codes (Phase B4, 2026-12-09; logic in discounts.js) -----------
// The code doc lives on the organizer's owners doc; a per-account count of
// purchases with it in discountRedemptions/{ownerId}_{KEY}_{uid}.
function todayInEventZone(eventData, fieldData) {
  const tz = timeZoneForState(eventData.venueState || stateFromCity(fieldData?.city)) || "America/Detroit";
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function discountRefs(db, ownerId, key, uid) {
  return {
    codeRef: db.collection("owners").doc(ownerId).collection("discountCodes").doc(key),
    redemptionRef: db.collection("discountRedemptions").doc(`${ownerId}_${key}_${uid}`),
  };
}
// Reads and checks a typed code for this buyer and event. Throws a
// player-facing HttpsError when it can't be used. null when no code typed.
async function resolveDiscountCode(db, { uid, eventId, eventData, fieldData, code }) {
  const key = discountKey(code).slice(0, 30);
  if (!key) return null;
  if (!eventData.hostOwnerId) throw new HttpsError("failed-precondition", "Codes only work on organizer events.");
  if (!/^[A-Z0-9_-]+$/.test(key)) throw new HttpsError("failed-precondition", "That code isn't recognized.");
  const { codeRef, redemptionRef } = discountRefs(db, eventData.hostOwnerId, key, uid);
  const [codeSnap, redSnap] = await Promise.all([codeRef.get(), uid ? redemptionRef.get() : Promise.resolve(null)]);
  const d = codeSnap.exists ? codeSnap.data() : null;
  const check = checkCodeUsable(d, { eventId, today: todayInEventZone(eventData, fieldData), playerUses: redSnap?.exists ? redSnap.data().count || 0 : 0 });
  if (!check.ok) throw new HttpsError("failed-precondition", check.reason);
  return { key, display: d.code || key, ownerId: eventData.hostOwnerId, doc: d };
}
// Rewrites a per-ticket purchase's prices with the discount applied.
function discountPurchase(purchase, codeDoc) {
  const r = applyDiscount({ entries: purchase.entries, addons: purchase.addons.combined, code: codeDoc });
  if (r.discountCents <= 0) return { discountCents: 0, clamped: r.clamped };
  purchase.entries = r.entries;
  purchase.tickets.forEach((t, i) => { t.entryPriceCents = r.entries[i]; });
  purchase.ticketsTotalCents = r.entries.reduce((s, e) => s + e, 0);
  purchase.uniformEntryCents = r.entries.every((e) => e === r.entries[0]) ? r.entries[0] : null;
  const unit = Object.fromEntries(r.addons.map((a) => [a.id, a]));
  purchase.addons.combined = r.addons;
  purchase.addons.rentalsCents = r.addons.reduce((s, a) => s + a.priceCents * a.qty, 0);
  purchase.tickets.forEach((t) => { t.addonDetails = (t.addonDetails || []).map((a) => ({ ...a, priceCents: unit[a.id]?.priceCents ?? a.priceCents, listPriceCents: a.priceCents })); });
  return { discountCents: r.discountCents, clamped: r.clamped };
}

// Player app: "Apply" next to the code box. Checks the code for this buyer
// and event and returns what it does; the app works out the new total with
// the same math (applyDiscount). Limited per account per day so codes can't
// be guessed by brute force.
const DISCOUNT_PREVIEWS_PER_DAY = 40;
export const previewDiscountCode = onCall({ invoker: "public" }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const uid = request.auth.uid;
  const eventId = String(request.data?.eventId || "");
  const code = String(request.data?.code || "");
  if (!eventId || !code.trim()) throw new HttpsError("invalid-argument", "Enter a code.");
  const db = getFirestore();
  const day = new Date().toISOString().slice(0, 10);
  const counterRef = db.collection("discountPreviewCounts").doc(`${uid}_${day}`);
  const n = await db.runTransaction(async (t) => {
    const s = await t.get(counterRef);
    const next = (s.exists ? s.data().count || 0 : 0) + 1;
    t.set(counterRef, { uid, day, count: next });
    return next;
  });
  if (n > DISCOUNT_PREVIEWS_PER_DAY) throw new HttpsError("resource-exhausted", "Too many code tries today. Try again tomorrow.");
  const eventSnap = await db.collection("events").doc(eventId).get();
  if (!eventSnap.exists) throw new HttpsError("not-found", "Event not found.");
  const eventData = eventSnap.data();
  if (!isMajorEvent(eventData)) return { ok: false, reason: "Codes only work on organizer events." };
  const { fieldData } = await resolveEventHost(db, eventData);
  try {
    const r = await resolveDiscountCode(db, { uid, eventId, eventData, fieldData, code });
    return { ok: true, key: r.key, code: r.display, kind: r.doc.kind, percentOff: r.doc.percentOff ?? null, amountOffCents: r.doc.amountOffCents ?? null, label: discountLabel(r.doc), floorCents: DISCOUNT_FLOOR_CENTS };
  } catch (err) {
    if (err instanceof HttpsError) return { ok: false, reason: err.message };
    throw err;
  }
});

// Stable id for a checkout draft: the same purchase (same tickets, picks,
// add-ons, answers) always gets the same id, so a repeat tap reuses the same
// Stripe session (idempotency key), and any change gets a fresh one.
function checkoutDraftId(uid, eventId, priceTier, tickets, discountKeyPart = null) {
  const canon = JSON.stringify({ uid, eventId, priceTier: priceTier || null, t: tickets.map((t) => [t.key, selectionPairs(t.selections), (t.addonDetails || []).map((a) => [a.id, a.qty]), t.cleanAnswers || {}]), ...(discountKeyPart ? { dk: discountKeyPart } : {}) });
  return `${eventId}_${createHash("sha256").update(canon).digest("hex").slice(0, 24)}`;
}

export const createBookingCheckout = onCall(
  { secrets: [stripeSecretKey], invoker: "public" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Must be signed in to book.");
    }
    const uid = request.auth.uid;
    const eventId = request.data?.eventId;
    if (!eventId) {
      throw new HttpsError("invalid-argument", "Missing eventId.");
    }

    const db = getFirestore();
    const stripe = new Stripe(stripeSecretKey.value());

    const eventRef = db.collection("events").doc(eventId);
    // Depends on nothing but eventId/uid, both already known at this
    // point — kicked off now, in parallel with eventSnap itself, instead
    // of after it. Checked in the exact same place/order as before
    // (below, after the waiver and capacity checks) — only when this
    // read *starts* moved, not when its result is acted on.
    const existingBookingPromise = eventRef.collection("bookings").doc(uid).get();

    const eventSnap = await eventRef.get();
    if (!eventSnap.exists) {
      throw new HttpsError("not-found", "Event not found.");
    }
    const eventData = eventSnap.data();

    if (eventData.canceled) {
      throw new HttpsError("failed-precondition", "This event has been canceled.");
    }

    // Depends only on eventData.fieldId, now known — kicked off here so
    // it runs in parallel with the waiver-signature read (and the sync
    // capacity check) below, instead of waiting for both to finish first.
    const hostPromise = resolveEventHost(db, eventData);

    // Waiver requirement, re-checked server-side — the client already
    // gates this in the UI, but a real payment endpoint can't trust the
    // client alone for something this consequential.
    await assertBookerWaivers(db, uid, eventId, eventData);

    // No capacity check here on purpose: the cap is soft. Payment is always
    // accepted; the event page shows a "capacity reached" banner and the
    // owner is emailed when bookings pass their cap (notifyOwnerOverCapacity).

    const existingBooking = await existingBookingPromise; // usually already resolved by now
    if (existingBooking.exists) {
      throw new HttpsError("already-exists", "Already booked for this event.");
    }

    const { fieldData, ownerId, isMajor } = await hostPromise; // had a head start since eventData became known
    assertSalesOpen(eventData, fieldData);
    if (!ownerId) {
      throw new HttpsError("failed-precondition", isMajor ? "This event isn't set up to accept payments yet." : "This field isn't set up to accept payments yet.");
    }
    const ownerSnap = await db.collection("owners").doc(ownerId).get();
    const ownerData = ownerSnap.data();
    if (ownerData?.deactivatedAt) throw new HttpsError("failed-precondition", "This host isn't taking bookings right now.");
    if (!ownerData?.payoutsEnabled || !ownerData?.stripeConnectAccountId) {
      throw new HttpsError("failed-precondition", "This field hasn't finished payment setup yet.");
    }

    // Phase B (2026-12-08): a per-ticket purchase (Majors) — each ticket its
    // own team/role, price, add-ons and answers. An older app sends no
    // `attendees` and keeps the single-pick path, unless the event asks
    // required questions (then it's told to update).
    let ticketReq;
    try {
      ticketReq = readTicketRequest(request.data);
    } catch (err) {
      throw ticketHttpsError(err);
    }
    if (ticketReq && !isMajor) throw new HttpsError("invalid-argument", "Per-ticket booking is only for Major events.");
    assertRegistrationClient(eventData, ticketReq);
    const purchase = ticketReq ? await resolveTicketPurchase(db, { uid, eventId, eventData, fieldData, tickets: ticketReq, data: request.data }) : null;
    // Phase B4: a discount code (per-ticket Major checkouts only). Applied to
    // the prices before fees, so Atlas's fee is on the discounted price.
    const discount = purchase && request.data?.discountCode
      ? await resolveDiscountCode(db, { uid, eventId, eventData, fieldData, code: request.data.discountCode })
      : null;
    const discountResult = discount ? discountPurchase(purchase, discount.doc) : { discountCents: 0 };
    const attendees = purchase
      ? purchase.attendees
      : await resolveAttendees(db, { uid, eventId, eventData, fieldData, dependentIds: request.data?.attendeeDependentIds, guardianPlaying: readGuardianPlaying(request.data), ...readYouthAcks(request.data) });
    const attendeeCount = attendees.attendeeCount;
    const single = purchase ? null : resolveEntryPrice(eventData, request.data?.selectedChoiceId, request.data?.selections, fieldData);
    // Per-ticket purchases with mixed prices have no single entry price
    // (null); ticketsTotalCents carries the sum.
    const entryPriceCents = purchase ? purchase.uniformEntryCents : single.entryPriceCents;
    const selectedChoice = purchase ? purchase.summaryChoice : single.selectedChoice;
    const selections = purchase ? [] : single.selections;
    const priceTier = purchase ? purchase.priceTier : single.priceTier;
    // Hard cap on team/role-style choices, checked before any Stripe call.
    // (The paid webhook can't reject, so two near-simultaneous checkouts for
    // the last seat can both land — a known, accepted 1–2 head overshoot.)
    if (purchase) await assertTicketCapacity(eventRef, eventData, purchase);
    else await assertSelectionCapacity(eventRef, eventData, single.resolved, attendeeCount);
    let rentalPicks;
    if (purchase) {
      rentalPicks = purchase.addons.combined.map((r) => ({ id: r.id, qty: r.qty }));
    } else {
      try {
        rentalPicks = normalizeRentalPicks(request.data?.selectedRentals, request.data?.selectedRentalIds);
      } catch (err) {
        throw new HttpsError("invalid-argument", err.message);
      }
    }
    const { rentalsCents, selectedRentalDetails } = purchase
      ? { rentalsCents: purchase.addons.rentalsCents, selectedRentalDetails: purchase.addons.combined }
      : resolveRentalsTotal(fieldData, rentalPicks, attendeeCount);
    const ticketsTotalCents = purchase ? purchase.ticketsTotalCents : entryPriceCents * attendeeCount;
    // Combined, not entry-only — this is what lets a free event become a
    // real checkout the moment a paid rental is added, and what makes
    // Atlas's platform fee below grow with rentals the same way it
    // already does with Price Options. (Per-ticket: the last ticket's price
    // + add-ons; the other tickets carry their own fee.)
    const chargeableCents = purchase ? purchase.entries[purchase.entries.length - 1] + rentalsCents : entryPriceCents + rentalsCents;
    if (purchase ? ticketsTotalCents + rentalsCents <= 0 : (!chargeableCents || chargeableCents <= 0)) {
      throw new HttpsError("failed-precondition", "This event doesn't have a valid price set.");
    }

    // Walk-On Survivor eligibility (proximity only) — computed now, while
    // fieldData is already in hand, and carried through Checkout Session
    // metadata since the webhook that actually creates the booking runs
    // with no browser present at all. "First-ever booking" is checked
    // later, in the webhook's transaction, not here — a checkout session
    // can sit open for minutes before it's paid, so it's the wrong moment
    // to decide something time-sensitive like that.
    const walkOnNearField = isNearField(request.data?.location, fieldData);
    // Atlas Standard's platform fee (3.5% + $1.30, capped at $5) — see
    // computeStandardFee() above. Whether the player pays it on top or
    // it comes out of the field's payout depends on the fee model this
    // owner locked in at sign-up (owners.feeModel); pass-to-player is the
    // default when unset, which also covers any owner mid-onboarding
    // (should be impossible to reach here without one, since the owner
    // app gates further access on picking a fee model, but this keeps
    // the math sane rather than throwing if that ever changes).
    // Total fee across all N tickets (see computeBookingFeeCents) — this is
    // also exactly what goes on application_fee_amount below.
    const purchaseFees = purchase ? ticketFees({ entries: purchase.entries, rentalsCents, uncapped: isMajor }) : null;
    const { perTicketFeeCents, bookingFeeCents } = purchase
      ? { perTicketFeeCents: null, bookingFeeCents: purchaseFees.bookingFeeCents }
      : computeBookingFeeCents(entryPriceCents, chargeableCents, attendeeCount, isMajor);
    // Paid skins add-on (2026-11-09, functions/skins.js). Priced here from
    // the server catalog and what the player already owns — never from the
    // client. The skin money goes to Atlas: it's added to
    // application_fee_amount below, so the field's transfer is unchanged.
    // It's not part of chargeableCents, so it never grows Atlas's booking fee.
    let skinReq = null;
    let skinPriced = null;
    try {
      skinReq = normalizeSkinRequest(request.data?.skins);
    } catch (err) {
      throw new HttpsError("invalid-argument", err.message);
    }
    // An event that comes with its own skin sells no others (2026-12-28).
    if (skinReq && eventPerkSkin(eventId)) {
      throw new HttpsError("failed-precondition", "Skins can't be added to this ticket. Refresh Atlas and try again.");
    }
    if (skinReq) {
      const ownedSkinsSnap = await db.collection("users").doc(uid).collection("skins").get();
      try {
        skinPriced = resolveSkinPurchase(skinReq, ownedSkinsSnap.docs.map((d) => d.id));
      } catch (err) {
        if (err instanceof SkinError) throw new HttpsError("failed-precondition", err.message);
        throw err;
      }
    }
    // Major events: the organizer picks per event (event.feeModel, locked by
    // firestore.rules once the event has a booking). An event with no
    // choice saved absorbs, as every Major did before 2026-11-23.
    const passFeeToPlayer = isMajor ? majorPassesFee(eventData) : ownerData.feeModel !== "absorb";
    // Split (Majors only): ticket lines stay at the plain price and the
    // player's share (card processing) is its own line item. Pass and
    // absorb build exactly the same line items as before.
    const splitFee = isMajor && majorFeeModel(eventData) === "split_processing";
    const splitPassedCents = !splitFee ? 0 : purchase
      ? purchaseFees.splitPassedCents
      : computePassedFeeCents({ model: "split_processing", entryPriceCents, chargeableCents, attendeeCount, uncapped: true, bookingFeeCents });
    // Only the entry line item's own price carries the fee (exactly as
    // before) — a rental's cost is a real, hard cost, never something an
    // owner "absorbs" the way Atlas's own fee can be. Each rental gets its
    // own separate Stripe line item below, at its plain, unmarked-up
    // price; the session's total (and therefore amountPaidCents on the
    // eventual booking) ends up as entry + rentals + fee (if passed to
    // the player) automatically, with no separate total to keep in sync.
    // The last (or only) ticket carries the rentals' share of the fee, so a
    // solo booking's line is identical to before. For N > 1, the other N-1
    // tickets go on one extra line at entry + their own per-ticket fee.
    const entryLineItemCents = purchase ? null : passFeeToPlayer ? entryPriceCents + computeStandardFee(chargeableCents, isMajor) : entryPriceCents;
    const ticketProductData = {
      name: eventData.title,
      description: selectedChoice
        ? `Entry to ${eventData.title} at ${eventData.fieldName || fieldData.name} — ${selectedChoice.label}`
        : `Entry to ${eventData.title} at ${eventData.fieldName || fieldData.name}`,
    };
    const extraTicketUnitCents = purchase ? 0 : passFeeToPlayer ? entryPriceCents + perTicketFeeCents : entryPriceCents;
    const extraTicketLineItems = !purchase && attendeeCount > 1 && extraTicketUnitCents > 0
      ? [{ price_data: { currency: "usd", product_data: ticketProductData, unit_amount: extraTicketUnitCents }, quantity: attendeeCount - 1 }]
      : [];
    // Per-ticket: one line per distinct (price, picks), the last ticket on its
    // own line (it carries the add-ons' share of the fee). The fee rides on
    // the ticket lines when it's passed to the player, as above.
    const ticketLines = !purchase ? null : ticketLineItems({
      entries: purchase.entries,
      labels: purchase.tickets.map((t) => t.label),
      perTicketFees: purchaseFees.perTicketFees,
      passFee: passFeeToPlayer,
    }).map((l) => ({
      price_data: {
        currency: "usd",
        product_data: {
          name: eventData.title,
          description: l.label
            ? `Entry to ${eventData.title} at ${eventData.fieldName || fieldData.name} — ${l.label}`
            : `Entry to ${eventData.title} at ${eventData.fieldName || fieldData.name}`,
        },
        unit_amount: l.unitCents,
      },
      quantity: l.quantity,
    }));
    const draftId = purchase ? checkoutDraftId(uid, eventId, priceTier, purchase.tickets, discountResult.discountCents > 0 ? discount.key : null) : null;

    // A deterministic key, not a random one — the whole point is that a
    // second call for the same player + event (impatient re-tap after the
    // webhook hasn't confirmed yet, an app relaunch, a lost network blip)
    // reuses this exact request instead of creating a second real Stripe
    // Checkout Session. Stripe returns the original session (same URL,
    // same underlying PaymentIntent) for any request repeated with this
    // key within 24 hours, rather than charging the player again — this
    // is what actually closes the "paid twice because the booking hadn't
    // shown up yet" risk, not just the UI-side button-disabling, which a
    // force-quit/relaunch would bypass entirely on its own.
    const sessionParams = {
      mode: "payment",
      customer_email: request.auth.token?.email,
      line_items: [
        ...(purchase ? ticketLines : [
        ...extraTicketLineItems,
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: eventData.title,
              description: selectedChoice
                ? `Entry to ${eventData.title} at ${eventData.fieldName || fieldData.name} — ${selectedChoice.label}`
                : `Entry to ${eventData.title} at ${eventData.fieldName || fieldData.name}`,
            },
            unit_amount: entryLineItemCents,
          },
          quantity: 1,
        },
        ]),
        // One line item per selected rental, itemized on the receipt at
        // its own real price — see resolveRentalsTotal above for where
        // that price actually comes from (never the client).
        // Free add-ons (e.g. Blank Fire) are recorded on the booking but are
        // never a Stripe line (Stripe can't take a $0 item).
        ...selectedRentalDetails.filter((r) => r.priceCents > 0).map((r) => ({
          price_data: {
            currency: "usd",
            product_data: { name: `Rental: ${r.name}` },
            unit_amount: r.priceCents,
          },
          quantity: r.qty,
        })),
        // Skin add-on: one line per skin (or one for the bundle).
        ...(skinPriced ? skinPriced.lineItems.map((li) => ({
          price_data: { currency: "usd", product_data: { name: li.name }, unit_amount: li.unitCents },
          quantity: 1,
        })) : []),
        ...(splitPassedCents > 0 ? [{
          price_data: { currency: "usd", product_data: { name: "Atlas Fee", description: "Covers card payment processing for your tickets." }, unit_amount: splitPassedCents },
          quantity: 1,
        }] : []),
      ],
      payment_intent_data: {
        application_fee_amount: bookingFeeCents + (skinPriced ? skinPriced.totalCents : 0),
        transfer_data: { destination: ownerData.stripeConnectAccountId },
      },
      metadata: {
        firebaseUid: uid,
        eventId,
        // Omitted (not undefined/empty) for a field-less Major event.
        ...(eventData.fieldId ? { fieldId: eventData.fieldId } : {}),
        ...(isMajor ? { isMajor: "true", hostOwnerId: ownerId } : {}),
        bookingFeeCents: String(bookingFeeCents),
        // Lets the webhook recompute the expected total and refuse to book
        // on a mismatch. attendeeCount / attendeeDependentIds appear only
        // for a party (ids only — Stripe caps metadata values at 500
        // chars; the webhook re-reads each profile itself).
        // "split" = the player paid passedFeeCents (card processing only).
        passFeeToPlayer: splitFee ? "split" : passFeeToPlayer ? "true" : "false",
        ...(splitFee ? { passedFeeCents: String(splitPassedCents) } : {}),
        // Sent whenever children are on the booking (a 1-child child-only
        // booking has attendeeCount 1 but still needs the id).
        ...(attendees.dependents.length > 0 ? { attendeeCount: String(attendeeCount), attendeeDependentIds: JSON.stringify(attendees.dependents.map((d) => d.id)) } : {}),
        ...(attendees.guardianPlaying ? {} : { guardianPlaying: "false" }),
        // Youth-rule flags per child ("id:gf;…"), so the webhook can write
        // the roster pills without re-deriving the rules.
        ...(encodeYouthFlags(attendees.dependents) ? { youthFlags: encodeYouthFlags(attendees.dependents) } : {}),
        // The real, resolved ticket price (base + whichever Price Option
        // was picked) — deliberately excludes rentals and the platform
        // fee, same as resolveEntryPrice returns it. Read back by the
        // webhook below and stored on the booking doc so a future
        // cancellation voucher (resolveVoucherAmountCents) never has to
        // reverse-engineer this out of amountPaidCents.
        // Mixed-price per-ticket purchases have no single entry price.
        ...(entryPriceCents != null ? { entryPriceCents: String(entryPriceCents) } : {}),
        // Per-ticket purchases: the tickets' sum (the webhook's total check
        // uses it) and the draft holding each ticket's picks and answers.
        ...(purchase ? { ticketsTotalCents: String(ticketsTotalCents), draftId } : {}),
        // Discount code (the prices above are already discounted).
        ...(discountResult.discountCents > 0 ? { discountCode: discount.key, discountDisplay: discount.display.slice(0, 40), discountOwnerId: discount.ownerId, discountCents: String(discountResult.discountCents) } : {}),
        // "prepay" | "day_of" — only on events with a day-of price.
        ...(priceTier ? { priceTier } : {}),
        ...(selectedChoice ? { selectedChoiceLabel: String(selectedChoice.label).slice(0, 450), selectedChoicePriceCents: String(selectedChoice.priceCents) } : {}),
        // Organizer events: ids only ({g,c} pairs) — the webhook re-derives
        // labels and prices from the event doc.
        ...(selections.length > 0 ? { selections: JSON.stringify(selectionPairs(selections)) } : {}),
        // Stripe metadata values are strings only — "true"/absent, not a
        // real boolean.
        ...(walkOnNearField ? { walkOnNearField: "true" } : {}),
        // Read back by the webhook below and written onto the booking doc
        // as-is. Stripe caps each metadata value at 500 characters — a
        // realistic handful of rental picks stays comfortably under that;
        // this isn't built to scale to a field with dozens of rentals.
        ...(selectedRentalDetails.length > 0 ? { selectedRentals: JSON.stringify(selectedRentalDetails) } : {}),
        // skinIds / skinVia ("addon") / skinCents — the webhook grants these
        // skins with the booking and counts skinCents in its total check.
        ...skinMetadata(skinReq, skinPriced, "addon"),
      },
      success_url: "https://playerapp.airsoftatlas.app/?booking=success",
      cancel_url: "https://playerapp.airsoftatlas.app/?booking=cancelled",
    };

    // The deterministic key above means Stripe honors a byte-identical
    // repeat request (impatient re-tap, relaunch, network blip) by handing
    // back the original session instead of creating a second one. But if a
    // later request under this same key has DIFFERENT parameters — almost
    // always because Atlas shipped a change to this function between a
    // player's abandoned first attempt and their next retry — Stripe
    // throws a StripeIdempotencyError rather than silently reusing or
    // recreating anything. That's recoverable, and safe to recover from
    // (it can only ever create one new session, never a duplicate charge),
    // by retrying exactly once under a fresh key. A genuinely simultaneous
    // identical retry never reaches this catch at all, so the original
    // double-charge protection is untouched.
    // The price tier is part of the key so a checkout opened before the
    // day-of price kicks in can never be handed back after it does.
    let idempotencyKey = `booking-checkout:${eventId}:${uid}${priceTier ? `:${priceTier}` : ""}`;
    // Per-ticket: changed picks/answers are a different purchase, so a
    // different key (the draft id is derived from them).
    if (draftId) idempotencyKey = `${idempotencyKey}:t:${draftId.slice(-12)}`;
    // A changed skin pick is a different request, so it gets its own key
    // rather than tripping the mismatch-and-retry path below.
    if (skinPriced) idempotencyKey = `${idempotencyKey}:${skinKeyPart(skinReq)}`;

    // Rental inventory hold (2026-10-24). Only when a picked item has a
    // per-event stock count — every other checkout skips this block and is
    // byte-for-byte the same request as before. Inside one transaction:
    // count confirmed bookings + other players' live holds, refuse if the
    // picks don't fit, then write/refresh this player's hold. The Stripe
    // session expires with the hold, so it can't be paid after the hold lapses.
    const catalog = Array.isArray(fieldData.rentals) ? fieldData.rentals : [];
    const trackedPicks = rentalPicks.filter((p) => stockOf(catalog.find((r) => r.id === p.id)) != null);
    const holdRef = eventRef.collection("rentalHolds").doc(uid);
    let holdIsNew = false;
    let previousSessionId = null;
    if (trackedPicks.length > 0) {
      const nowMs = Date.now();
      const hold = await db.runTransaction(async (t) => {
        const [bookingsSnap, holdsSnap] = await Promise.all([
          t.get(eventRef.collection("bookings")),
          t.get(eventRef.collection("rentalHolds")),
        ]);
        const holds = holdsSnap.docs.map((d) => ({ ...d.data(), uid: d.id, expiresAtMs: d.data().expiresAt?.toMillis?.() ?? 0 }));
        try {
          assertRentalStock(catalog, rentalPicks, countBookedRentals(bookingsSnap.docs.map((d) => d.data())), countHeldRentals(holds, nowMs, uid));
        } catch (err) {
          throw new HttpsError("failed-precondition", err.message);
        }
        const mine = holds.find((h) => h.uid === uid);
        // Same picks, still-live hold = a re-tap/relaunch: keep it (and its
        // session) instead of starting a second one.
        if (mine && mine.expiresAtMs > nowMs && samePicks(mine.items, rentalPicks) && (mine.skinsKey || "") === skinKeyPart(skinReq) && (mine.draftId || "") === (draftId || "")) {
          return { expiresAtMs: mine.expiresAtMs, existingSessionId: mine.sessionId || null, isNew: false, previousSessionId: null };
        }
        const expiresAtMs = nowMs + RENTAL_HOLD_MS;
        // draftId: per-ticket purchases — changed picks/answers mean a new session.
        t.set(holdRef, { uid, items: rentalPicks, skinsKey: skinKeyPart(skinReq), ...(draftId ? { draftId } : {}), expiresAt: new Date(expiresAtMs), createdAt: new Date(nowMs), sessionId: null });
        return { expiresAtMs, existingSessionId: null, isNew: true, previousSessionId: mine?.sessionId || null };
      });
      holdIsNew = hold.isNew;
      previousSessionId = hold.previousSessionId;
      if (hold.existingSessionId) {
        try {
          const existing = await stripe.checkout.sessions.retrieve(hold.existingSessionId);
          if (existing.status === "open" && existing.url) return { url: existing.url };
          if (existing.status === "complete") {
            // Paid — the webhook is just a moment behind. Keep the hold so the
            // stock stays counted until the booking lands.
            throw new HttpsError("already-exists", "You're already booked — it can take a moment to show up.");
          }
        } catch (err) {
          if (err instanceof HttpsError) throw err;
          console.warn(`createBookingCheckout: couldn't reuse session ${hold.existingSessionId}:`, err?.message || err);
        }
        // Not reusable (paid, expired, or unreadable): start over with a fresh hold.
        await holdRef.delete().catch(() => {});
        throw new HttpsError("aborted", "Your checkout timed out — tap again to start a new one.");
      }
      sessionParams.expires_at = Math.floor(hold.expiresAtMs / 1000);
      sessionParams.metadata.rentalHold = "true";
      // Tied to this hold, so a re-tap with the same picks reuses the same
      // Stripe request, and new picks never collide with an old one.
      idempotencyKey = `${idempotencyKey}:rentals:${hold.expiresAtMs}`;
    }

    // Prepay checkouts expire at the day-of cutoff rather than Stripe's
    // default 24h, so a session opened the night before can't be paid at
    // the prepay price the next morning. Stripe's floor is 30 minutes out,
    // so one opened in the last half hour before midnight can still be paid
    // a few minutes past it (accepted). Rental-hold sessions already expire
    // with their short hold and are left alone.
    if (priceTier === "prepay" && sessionParams.expires_at == null) {
      const cutoffMs = dayOfPriceStartMs(eventData, eventData.venueState || stateFromCity(fieldData?.city));
      const nowMs = Date.now();
      if (cutoffMs != null && cutoffMs < nowMs + 24 * 3600 * 1000) {
        sessionParams.expires_at = Math.floor(Math.max(cutoffMs, nowMs + 31 * 60 * 1000) / 1000);
      }
    }
    // Ticket sales cutoff. Rental-hold sessions are left alone: they already
    // expire with their short hold, and their Stripe idempotency key is tied
    // to that expiry.
    if (sessionParams.metadata?.rentalHold !== "true") clampExpiryToSalesCutoff(sessionParams, eventData, fieldData);

    // Per-ticket: save the picks and answers before the session exists (the
    // webhook reads them by draftId). Same content -> same doc.
    if (purchase) {
      await db.collection("checkoutDrafts").doc(draftId).set({
        uid, eventId,
        tickets: purchase.tickets.map((t) => ({
          key: t.key, kind: t.kind, callsign: t.callsign || null,
          selections: selectionPairs(t.selections),
          addons: (t.addonDetails || []).map((a) => ({ id: a.id, qty: a.qty })),
          answers: t.cleanAnswers || {},
          entryPriceCents: t.entryPriceCents,
        })),
        createdAt: new Date(),
      });
    }

    let session;
    try {
      try {
        session = await stripe.checkout.sessions.create(sessionParams, { idempotencyKey });
      } catch (err) {
        if (err.type !== "StripeIdempotencyError") throw err;
        console.warn(`createBookingCheckout: idempotency key mismatch for ${uid}/${eventId}, retrying with a fresh key`);
        session = await stripe.checkout.sessions.create(sessionParams, { idempotencyKey: `${idempotencyKey}:retry:${Date.now()}` });
      }
    } catch (err) {
      if (holdIsNew) await holdRef.delete().catch(() => {});
      throw err;
    }

    if (trackedPicks.length > 0) {
      await holdRef.update({ sessionId: session.id }).catch((err) => console.warn("createBookingCheckout: couldn't record hold session:", err?.message || err));
      // The player changed their picks: close the old tab's session so it
      // can't be paid with items no longer held for it.
      if (previousSessionId && previousSessionId !== session.id) {
        stripe.checkout.sessions.expire(previousSessionId).catch(() => {});
      }
    }

    // Analytics funnel (2026-12-02): "checkout started" for this player.
    // Best-effort and after the session exists — a failure here is logged
    // and never blocks the player from paying.
    await recordCheckoutStart(db, eventId, uid, timeZoneForState(eventData.venueState || stateFromCity(fieldData?.city)))
      .catch((err) => console.warn("createBookingCheckout: couldn't record checkout start:", err?.message || err));

    return { url: session.url };
  }
);

// Paid skins (2026-11-09): the Appearance screen's own checkout, for a
// single skin or The Originals bundle. A plain payment on Atlas's own
// Stripe account (no field involved, so no transfer_data). Ownership is
// granted only by stripeWebhook (handleSkinPurchasePaid), never here.
// Scope: project doc claude/atlas-skins-scope.md.
export const createSkinCheckout = onCall(
  { secrets: [stripeSecretKey], invoker: "public" },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Sign in to buy a skin.");
    const uid = request.auth.uid;
    let req;
    try {
      req = normalizeSkinRequest(request.data);
    } catch (err) {
      throw new HttpsError("invalid-argument", err.message);
    }
    if (!req) throw new HttpsError("invalid-argument", "Pick a skin first.");
    const db = getFirestore();
    const ownedSnap = await db.collection("users").doc(uid).collection("skins").get();
    let priced;
    try {
      priced = resolveSkinPurchase(req, ownedSnap.docs.map((d) => d.id));
    } catch (err) {
      if (err instanceof SkinError) throw new HttpsError("failed-precondition", err.message);
      throw err;
    }
    const stripe = new Stripe(stripeSecretKey.value());
    const sessionParams = {
      mode: "payment",
      customer_email: request.auth.token?.email,
      line_items: priced.lineItems.map((li) => ({
        price_data: { currency: "usd", product_data: { name: li.name }, unit_amount: li.unitCents },
        quantity: 1,
      })),
      metadata: { kind: "skin", firebaseUid: uid, ...skinMetadata(req, priced) },
      success_url: "https://playerapp.airsoftatlas.app/?skin=success",
      cancel_url: "https://playerapp.airsoftatlas.app/?skin=cancelled",
    };
    // Same double-charge protection as createBookingCheckout: a repeat of
    // the identical request gets the original session back. A changed
    // request under the same key (e.g. the bundle price dropped because
    // they bought a skin meanwhile) retries once under a fresh key.
    const idempotencyKey = `skin-checkout:${uid}:${skinKeyPart(req)}`;
    let session;
    try {
      session = await stripe.checkout.sessions.create(sessionParams, { idempotencyKey });
    } catch (err) {
      if (err.type !== "StripeIdempotencyError") throw err;
      console.warn(`createSkinCheckout: idempotency key mismatch for ${uid}, retrying with a fresh key`);
      session = await stripe.checkout.sessions.create(sessionParams, { idempotencyKey: `${idempotencyKey}:retry:${Date.now()}` });
    }
    // Stripe hands back the original session for a repeat request; once
    // that one is paid it has no URL.
    if (!session.url) {
      throw new HttpsError("already-exists", "That purchase already went through — it can take a moment to show up.");
    }
    return { url: session.url, totalCents: priced.totalCents };
  }
);

// The free-event sibling of createBookingCheckout above — for an event
// (or a Price Options choice) that comes out to genuinely $0, never
// touching Stripe at all. This used to be a plain client-side Firestore
// write (bookEvent in useBookings.js, straight from the player app); it's
// server-side now because that client write had no price check behind it
// whatsoever — any signed-in player could call it directly (e.g. from
// browser devtools) for ANY event, including a real paid one, and walk
// away with a free, unpaid "booking" with zero Stripe involvement.
// firestore.rules no longer allows a client to create a booking document
// at all (see the removed create rules there) — every booking, paid or
// free, now goes through a Cloud Function that resolves the real price
// itself before ever writing anything.
export const bookFreeEvent = onCall(
  { invoker: "public" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Must be signed in to book.");
    }
    const uid = request.auth.uid;
    const eventId = request.data?.eventId;
    if (!eventId) {
      throw new HttpsError("invalid-argument", "Missing eventId.");
    }

    const db = getFirestore();
    const eventRef = db.collection("events").doc(eventId);
    const bookingRef = eventRef.collection("bookings").doc(uid);
    const userBookingRef = db.collection("users").doc(uid).collection("bookings").doc(eventId);

    const eventSnap = await eventRef.get();
    if (!eventSnap.exists) {
      throw new HttpsError("not-found", "Event not found.");
    }
    const eventData = eventSnap.data();

    if (eventData.canceled) {
      throw new HttpsError("failed-precondition", "This event has been canceled.");
    }

    // Waiver requirement, re-checked server-side — the same rule the old
    // client-side create rule used to enforce, now enforced here since
    // that rule is gone.
    await assertBookerWaivers(db, uid, eventId, eventData);

    // Field resolved first — its state decides whether the day-of price applies.
    const { fieldData, ownerId, isMajor } = await resolveEventHost(db, eventData);
    // Phase B: per-ticket purchase (Majors) — same request shape as checkout.
    let ticketReq;
    try {
      ticketReq = readTicketRequest(request.data);
    } catch (err) {
      throw ticketHttpsError(err);
    }
    if (ticketReq && !isMajor) throw new HttpsError("invalid-argument", "Per-ticket booking is only for Major events.");
    assertRegistrationClient(eventData, ticketReq);
    const profileSnap = await db.collection("users").doc(uid).get();
    const profileData = profileSnap.data() || {};
    const purchase = ticketReq ? await resolveTicketPurchase(db, { uid, eventId, eventData, fieldData, tickets: ticketReq, data: request.data, profileData }) : null;
    const single = purchase ? null : resolveEntryPrice(eventData, request.data?.selectedChoiceId, request.data?.selections, fieldData);
    const { selectedChoice, selections, resolved } = single || { selectedChoice: purchase.summaryChoice, selections: [], resolved: null };
    // The real backstop: if this event (plus whatever was picked) isn't
    // actually free, this is the wrong function to have called —
    // createBookingCheckout is. A well-behaved client never reaches this
    // with a paid total; this is what stops a misbehaving one. (Per-ticket:
    // every ticket and every add-on must be free.)
    if (purchase ? purchase.ticketsTotalCents + purchase.addons.rentalsCents > 0 : single.entryPriceCents > 0) {
      throw new HttpsError("failed-precondition", "This event requires payment — use checkout instead.");
    }

    // Same gate createBookingCheckout already has for the paid path: an
    // unclaimed field has no owner on Atlas to see or honor this booking,
    // so it doesn't matter that this particular event happens to be free —
    // block it here too rather than only when money's involved.
    assertSalesOpen(eventData, fieldData);
    if (!ownerId) {
      throw new HttpsError("failed-precondition", "This field hasn't been claimed by an owner yet, so bookings aren't available.");
    }
    // Price TBA (2026-12-29): no price at a claimed field whose owner hasn't
    // finished payouts reads "Price TBA" in the player app, not Free, so it
    // isn't bookable until the owner sets up payouts (see priceTba.js).
    if (noPayoutsPriceTBA(eventData, fieldData, isMajor)) {
      throw new HttpsError("failed-precondition", "This event's price hasn't been set yet, so booking isn't open.");
    }

    const choiceFields = {
      ...(selectedChoice ? { selectedChoiceLabel: selectedChoice.label } : {}),
      ...(selections.length > 0 ? { selections } : {}),
    };
    const attendees = purchase
      ? purchase.attendees
      : await resolveAttendees(db, { uid, eventId, eventData, fieldData, profileData, dependentIds: request.data?.attendeeDependentIds, guardianPlaying: readGuardianPlaying(request.data), ...readYouthAcks(request.data) });
    const attendeeCount = attendees.attendeeCount;

    // Walk-On Survivor: earned by creating an account and completing a
    // first-ever booking while physically at the field — the "extra
    // effort" moment of signing up on the spot rather than ahead of time.
    // The client sends a best-effort location reading (silently omitted
    // if geolocation was denied, unavailable, or timed out — this never
    // blocks booking either way); "first-ever booking" is verified here,
    // not trusted from the client, since it's a one-shot Firestore check
    // anyway and this is the natural place to also do it transactionally.
    let walkOnEligible = false;
    const loc = request.data?.location;
    if (loc) {
      walkOnEligible = isNearField(loc, fieldData);
    }

    // A real transaction, not just a plain write — the same oversell
    // protection createBookingCheckout's webhook already has, now applied
    // here too: re-checks capacity and "already booked" against the
    // current state right before writing, not whatever was true when this
    // function started.
    await db.runTransaction(async (t) => {
      const [freshEventSnap, existingBooking, priorBookingsSnap] = await Promise.all([
        t.get(eventRef),
        t.get(bookingRef),
        walkOnEligible ? t.get(db.collection("users").doc(uid).collection("bookings").limit(1)) : Promise.resolve(null),
      ]);
      if (existingBooking.exists) {
        throw new HttpsError("already-exists", "Already booked for this event.");
      }
      // Soft cap: no event-level capacity check, bookings past maxCapacity
      // are accepted and the owner is emailed (notifyOwnerOverCapacity).
      // A capped team/role choice IS a hard cap, re-checked here against
      // the current bookings (a read, so it sits before the writes below).
      const freshEventData = freshEventSnap.data();
      if (purchase) await assertTicketCapacity(eventRef, freshEventData, purchase, t);
      else await assertSelectionCapacity(eventRef, freshEventData, resolved, attendeeCount, t);
      // Free add-ons with a stock count (rare) — same count as checkout's
      // hold: confirmed bookings + other players' live holds. A read, so
      // before the writes.
      const freeAddons = purchase ? purchase.addons.combined : [];
      const catalog = Array.isArray(fieldData.rentals) ? fieldData.rentals : [];
      if (freeAddons.some((p) => stockOf(catalog.find((r) => r.id === p.id)) != null)) {
        const [bSnap, hSnap] = await Promise.all([t.get(eventRef.collection("bookings")), t.get(eventRef.collection("rentalHolds"))]);
        const holds = hSnap.docs.map((d) => ({ ...d.data(), uid: d.id, expiresAtMs: d.data().expiresAt?.toMillis?.() ?? 0 }));
        try {
          assertRentalStock(catalog, freeAddons.map((r) => ({ id: r.id, qty: r.qty })), countBookedRentals(bSnap.docs.map((d) => d.data())), countHeldRentals(holds, Date.now(), uid));
        } catch (err) {
          throw new HttpsError("failed-precondition", err.message);
        }
      }
      // Re-confirmed inside the transaction rather than trusted from a
      // check earlier in the function — this is what actually stops two
      // simultaneous first bookings (two tabs, say) from both counting as
      // "first."
      const isFirstEverBooking = walkOnEligible && priorBookingsSnap.empty;
      const walkOnFields = isFirstEverBooking ? { walkOnEligible: true } : {};
      // Check-in code (bookingCode.js) — reserved here, in the read phase,
      // written below with the booking itself.
      const checkInCode = await reserveBookingCode(t, db, eventId);
      const now = new Date();
      writeBookingCode(t, db, { code: checkInCode, eventId, uid, fieldId: eventData.fieldId ?? null, hostOwnerId: eventData.hostOwnerId || null, now });
      t.set(bookingRef, {
        uid,
        fieldId: eventData.fieldId ?? null,
        ...(eventData.hostOwnerId ? { hostOwnerId: eventData.hostOwnerId } : {}),
        teamId: profileData.teamId || null,
        callsign: profileData.callsign || "Player",
        avatarUrl: profileData.avatarUrl || null,
        bookedAt: now,
        ...choiceFields,
        // Per-ticket: each ticket's picks (capacity counts these), $0 total,
        // free add-ons, and the first ticket's picks for one-team readers.
        ...(purchase ? (() => {
          const attendeePicks = attendeePicksFor(purchase.tickets, freshEventData);
          const first = attendeePicks[0]?.selections || [];
          return { attendeePicks, ticketsTotalCents: 0, selectedRentals: purchase.addons.combined, ...(first.length > 0 ? { selections: first } : {}) };
        })() : {}),
        ...walkOnFields,
        ...attendeePublicFields(profileData, attendees.dependents, attendees.guardianPlaying),
      });
      writeAttendeeDetails(t, bookingRef, uid, profileData, attendees.dependents, attendees.guardianPlaying);
      if (purchase) writeRegistrations(t, eventRef, { uid, eventId, eventData: freshEventData, tickets: purchase.tickets, now, source: "checkout" });
      t.set(userBookingRef, {
        eventId,
        fieldId: eventData.fieldId ?? null,
        ...(eventData.hostOwnerId ? { hostOwnerId: eventData.hostOwnerId } : {}),
        eventTitle: eventData.title || null,
        fieldName: eventData.fieldName || null,
        date: eventData.date || null,
        endDate: eventData.endDate || null,
        bookedAt: now,
        ...choiceFields,
        ...walkOnFields,
        ...attendeePublicFields(profileData, attendees.dependents, attendees.guardianPlaying),
      });
      t.update(eventRef, { bookedCount: (freshEventData.bookedCount || 0) + attendeeCount });
    });

    return { booked: true };
  }
);

// Owner-triggered cancellation that also settles what's owed to anyone who
// already reserved. Not a Stripe refund — Atlas's booking-fee model is a
// destination charge, so the field owner's cut of a paid booking has
// already settled into their own Connect account by the time this runs;
// reaching back into that account to reverse it is a real money-movement
// risk this doesn't attempt. Instead: every paid booking becomes a
// digital voucher (same amount the player actually paid), redeemable at
// a future event at this same field via bookEventWithVoucher below, and
// every booking (paid or free) gets an in-app notice so the player
// actually finds out. Bookings themselves are never deleted — same
// "keep the real record" choice already made for deleteEvent/canceled
// events elsewhere in this app.
export const cancelEventWithVouchers = onCall(
  { invoker: "public" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Must be signed in.");
    }
    const uid = request.auth.uid;
    const eventId = request.data?.eventId;
    if (!eventId) {
      throw new HttpsError("invalid-argument", "Missing eventId.");
    }

    const db = getFirestore();
    const eventRef = db.collection("events").doc(eventId);
    const eventSnap = await eventRef.get();
    if (!eventSnap.exists) {
      throw new HttpsError("not-found", "Event not found.");
    }
    const eventData = eventSnap.data();

    const { fieldData, ownerId, isMajor } = await resolveEventHost(db, eventData);
    if (!ownerId || ownerId !== uid) {
      throw new HttpsError("permission-denied", isMajor ? "You don't own this event." : "You don't own this event's field.");
    }

    // Needed to back the Atlas platform fee out of each voucher's value —
    // a voucher only replaces the ticket, not the booking fee (Atlas's
    // own service fee stays non-refundable, same as most ticketing
    // platforms' convenience fees). feeModel is locked in for good once
    // an owner picks it, so the current value is safe to use even for a
    // booking made earlier under the same owner.
    const ownerSnap = ownerId ? await db.collection("owners").doc(ownerId).get() : null;
    const passFeeToPlayer = isMajor ? majorPassesFee(eventData) : (ownerSnap?.data()?.feeModel) !== "absorb";
    // Organizers who handle cancellations themselves (2026-12-18, RealSim:
    // they refund players directly). Set by Michael on owners/{uid}; the
    // organizer can't change it (firestore.rules). Canceling then issues no
    // vouchers at all; players get a notice that the organizer will contact
    // them about their ticket.
    const noVouchers = isMajor && ownerSnap?.data()?.noCancelVouchers === true;
    const hostLabel = eventData.hostName || ownerSnap?.data()?.organizerName || "The organizer";

    if (eventData.canceled) {
      // Already canceled — nothing new to do, but don't error the owner
      // app out of a clean UI state over a double-tap.
      return { canceled: true, vouchersIssued: 0 };
    }

    const bookingsSnap = await eventRef.collection("bookings").get();
    const now = new Date();

    // Owner-configurable expiration window, defaulting to 365 days when
    // never set. The value passed with this cancellation both drives the
    // vouchers issued right now and becomes the owner's new saved
    // default for next time (persisted below, after the writes succeed)
    // — so an owner who picks 365 once for The Compound doesn't have to
    // remember to type it again on every future cancellation.
    const rawExpirationDays = Number(request.data?.voucherExpirationDays);
    const savedExpirationDays = ownerSnap?.data()?.voucherExpirationDays;
    const expirationDays = Number.isInteger(rawExpirationDays) && rawExpirationDays >= 1 && rawExpirationDays <= 3650
      ? rawExpirationDays
      : (Number.isInteger(savedExpirationDays) ? savedExpirationDays : 365);
    const expiresAt = new Date(now.getTime() + expirationDays * 86400000);

    // Chunked batches, not one giant batch — each paid booking touches up
    // to 4 docs (voucher, both booking-doc stamps, notice) while a free
    // booking touches just 1 (notice only), so 100 bookings per chunk
    // stays comfortably under Firestore's 500-writes-per-batch cap even
    // for an all-paid roster. The event's own canceled flag rides along
    // in the first chunk (or its own chunk, if there are zero bookings).
    // 80 (was 100): a voucher-paid free-entry booking can now touch 5 docs
    // (voucher, both booking stamps, notice, gift ledger) — 80 x 5 = 400,
    // still under the 500-writes-per-batch cap.
    const CHUNK_SIZE = 80;
    let vouchersIssued = 0;
    const docs = bookingsSnap.docs;

    // Team Bookings (2026-11-05): every ticket bought for others that's still
    // live — unassigned, waiting, or claimed — becomes a voucher for the
    // BUYER (decided 2026-10-30), one per ticket. Recipients' bookings below
    // get a notice but no voucher. Done before the event is flagged canceled;
    // a retry skips tickets already vouchered.
    const teamTicketSnap = await db.collection("teamTickets").where("eventId", "==", eventId).get();
    const liveTeamTickets = noVouchers ? [] : teamTicketSnap.docs.filter((d) => ["unassigned", "pending", "accepted"].includes(d.data().status));
    const teamPerBuyer = new Map();
    for (let i = 0; i < liveTeamTickets.length; i += 100) {
      const batch = db.batch();
      for (const d of liveTeamTickets.slice(i, i + 100)) {
        const tk = d.data();
        const vRef = db.collection("users").doc(tk.buyerUid).collection("vouchers").doc();
        batch.set(vRef, {
          fieldId: tk.fieldId ?? null,
          fieldName: tk.fieldName || null,
          amountCents: tk.entryPriceCents,
          originalAmountCents: tk.entryPriceCents,
          status: "active",
          source: "teamTicket",
          teamTicketId: d.id,
          sourceEventId: eventId,
          sourceEventTitle: eventData.title || null,
          issuedAt: now,
          expiresAt,
          redeemedAt: null,
          redeemedEventId: null,
          redeemedEventTitle: null,
        });
        batch.update(d.ref, { status: "vouchered", voucherId: vRef.id, voucheredAt: now, voucheredReason: "event_canceled", deadlineAt: FieldValue.delete(), voucherAfterAt: FieldValue.delete() });
        batch.delete(db.collection("teamTicketHolders").doc(d.id));
        const agg = teamPerBuyer.get(tk.buyerUid) || { count: 0, cents: 0 };
        agg.count += 1;
        agg.cents += tk.entryPriceCents;
        teamPerBuyer.set(tk.buyerUid, agg);
        vouchersIssued += 1;
      }
      await batch.commit();
    }
    for (const [buyerUid, agg] of teamPerBuyer) {
      await db.collection("users").doc(buyerUid).collection("cancellationNotices").add({
        type: "team_tickets_vouchered",
        title: "Event canceled",
        message: `"${eventData.title || "An event"}" at ${eventData.fieldName || fieldData.name || "the field"} was canceled by the field owner. The ${agg.count === 1 ? "ticket" : `${agg.count} tickets`} you bought for others ${agg.count === 1 ? "is now a voucher" : `are now ${agg.count} vouchers`} (${fmtUsd(agg.cents)} total) for ${eventData.fieldName || fieldData.name || "that field"} — use them yourself or give them to other players from your Profile.`,
        eventId,
        eventTitle: eventData.title || null,
        fieldId: eventData.fieldId ?? null,
        fieldName: eventData.fieldName || fieldData.name || null,
        voucherAmountCents: agg.cents,
        createdAt: now,
        acknowledged: false,
      });
    }
    // Bookings that were themselves paid WITH a voucher (no amountPaidCents)
    // used to get nothing back here — the player's credit just vanished.
    // Fixed 2026-10-24: read the voucher each one used, so it can be
    // restored below (a free entry comes back as a free entry, a dollar
    // voucher as the amount that was applied).
    const usedVoucherSnaps = new Map();
    const voucherPaid = docs.filter((d) => {
      const b = d.data();
      return !(b.paid === true && typeof b.amountPaidCents === "number" && b.amountPaidCents > 0) && b.paidByVoucher === true && b.voucherRedeemedId;
    });
    if (voucherPaid.length > 0 && !noVouchers) {
      const snaps = await db.getAll(...voucherPaid.map((d) => db.collection("users").doc(d.id).collection("vouchers").doc(d.data().voucherRedeemedId)));
      voucherPaid.forEach((d, i) => usedVoucherSnaps.set(d.id, snaps[i]));
    }
    for (let i = 0; i === 0 || i < docs.length; i += CHUNK_SIZE) {
      const batch = db.batch();
      if (i === 0) {
        batch.update(eventRef, { canceled: true, canceledAt: FieldValue.serverTimestamp() });
      }
      const chunk = docs.slice(i, i + CHUNK_SIZE);
      for (const bookingDoc of chunk) {
        const b = bookingDoc.data();
        const playerUid = bookingDoc.id; // booking doc id is the player's uid
        const userBookingRef = db.collection("users").doc(playerUid).collection("bookings").doc(eventId);
        const noticeRef = db.collection("users").doc(playerUid).collection("cancellationNotices").doc();

        let voucherId = null;
        let voucherAmountCents = null;
        let voucherKind = null;
        // A ticket someone else bought (Team Bookings): its voucher went to
        // the buyer above, so this booking only gets the notice.
        if (b.paidByTeamTicket === true || noVouchers) {
          // nothing to issue (team ticket: the buyer's voucher; noVouchers:
          // the organizer handles refunds)
        } else if (b.paid === true && typeof b.amountPaidCents === "number" && b.amountPaidCents > 0) {
          const voucherRef = db.collection("users").doc(playerUid).collection("vouchers").doc();
          voucherId = voucherRef.id;
          // Ticket price only, via the shared helper — the real,
          // resolved price this booking's checkout captured
          // (entryPriceCents) when available, or a best-effort
          // reconstruction for an older booking made before that field
          // existed. Atlas doesn't refund its own booking fee just
          // because the owner canceled, and a voucher never covers a
          // rental either.
          // Children who joined this booking on a team ticket were paid for
          // by someone else (their voucher went to that buyer above).
          voucherAmountCents = resolveVoucherAmountCents(
            b.teamTicketChildCount ? { ...b, attendeeCount: Math.max(1, (b.attendeeCount || 1) - b.teamTicketChildCount) } : b,
            passFeeToPlayer
          );
          batch.set(voucherRef, {
            fieldId: eventData.fieldId ?? null,
            ...(isMajor ? { hostOwnerId: ownerId } : {}),
            fieldName: eventData.fieldName || fieldData.name || null,
            amountCents: voucherAmountCents,
            originalAmountCents: voucherAmountCents,
            status: "active",
            sourceEventId: eventId,
            sourceEventTitle: eventData.title || null,
            issuedAt: now,
            expiresAt,
            redeemedAt: null,
            redeemedEventId: null,
            redeemedEventTitle: null,
          });
          batch.update(bookingDoc.ref, { voucherIssuedId: voucherId });
          batch.update(userBookingRef, { voucherIssuedId: voucherId });
          vouchersIssued += 1;
        } else if (b.paidByVoucher === true && b.voucherRedeemedId) {
          const used = usedVoucherSnaps.get(playerUid);
          const usedData = used?.exists ? used.data() : {};
          const voucherRef = db.collection("users").doc(playerUid).collection("vouchers").doc();
          voucherId = voucherRef.id;
          if (b.freeEntry === true || usedData.kind === "freeEntry") {
            voucherKind = "freeEntry";
            batch.set(voucherRef, {
              kind: "freeEntry",
              fieldId: usedData.fieldId ?? eventData.fieldId ?? null,
              fieldName: usedData.fieldName || eventData.fieldName || fieldData.name || null,
              amountCents: 0,
              originalAmountCents: 0,
              status: "active",
              sourceEventId: eventId,
              sourceEventTitle: eventData.title || null,
              issuedAt: now,
              expiresAt: restoredFreeEntryExpiry(usedData.expiresAt?.toDate ? usedData.expiresAt.toDate() : null, now),
              grantedManually: true,
              restoredFromVoucherId: b.voucherRedeemedId,
              ...(usedData.giftedByOwnerId ? { giftedByOwnerId: usedData.giftedByOwnerId } : {}),
              ...(usedData.giftLedgerId ? { giftLedgerId: usedData.giftLedgerId } : {}),
              note: usedData.note || null,
              redeemedAt: null,
              redeemedEventId: null,
              redeemedEventTitle: null,
            });
            // Ledger goes back to "not used yet" — same gift, not a new one,
            // so it doesn't count against this month's cap.
            if (usedData.giftLedgerId && usedData.fieldId) {
              batch.set(
                db.collection("fields").doc(usedData.fieldId).collection("voucherGifts").doc(usedData.giftLedgerId),
                { redeemedAt: null, redeemedEventId: null, redeemedEventTitle: null },
                { merge: true }
              );
            }
          } else {
            voucherAmountCents = typeof b.voucherAppliedCents === "number" ? b.voucherAppliedCents : 0;
            batch.set(voucherRef, {
              fieldId: eventData.fieldId ?? null,
              ...(isMajor ? { hostOwnerId: ownerId } : {}),
              fieldName: eventData.fieldName || fieldData.name || null,
              amountCents: voucherAmountCents,
              originalAmountCents: voucherAmountCents,
              status: "active",
              sourceEventId: eventId,
              sourceEventTitle: eventData.title || null,
              issuedAt: now,
              expiresAt,
              restoredFromVoucherId: b.voucherRedeemedId,
              redeemedAt: null,
              redeemedEventId: null,
              redeemedEventTitle: null,
            });
          }
          batch.update(bookingDoc.ref, { voucherIssuedId: voucherId });
          batch.update(userBookingRef, { voucherIssuedId: voucherId });
          vouchersIssued += 1;
        }

        batch.set(noticeRef, {
          type: "event_canceled",
          eventId,
          eventTitle: eventData.title || null,
          fieldId: eventData.fieldId ?? null,
          ...(isMajor ? { hostOwnerId: ownerId } : {}),
          fieldName: eventData.fieldName || fieldData.name || null,
          voucherId,
          voucherAmountCents,
          ...(voucherKind ? { voucherKind } : {}),
          ...(b.paidByTeamTicket === true ? { teamTicket: true, purchasedByCallsign: b.purchasedByCallsign || null } : {}),
          ...(noVouchers ? {
            hostHandlesRefunds: true,
            title: "Event canceled",
            message: `${hostLabel} canceled "${eventData.title || "this event"}". ${hostLabel} will contact you about your ticket.`,
          } : {}),
          createdAt: now,
          acknowledged: false,
        });
      }
      await batch.commit();
      if (docs.length === 0) break;
    }

    // Only ever save a value that was actually used for a real
    // cancellation, never something typed but not submitted.
    if (ownerSnap?.exists && !noVouchers && savedExpirationDays !== expirationDays) {
      await ownerSnap.ref.update({ voucherExpirationDays: expirationDays });
    }

    return { canceled: true, vouchersIssued };
  }
);

// Lets an owner give a voucher directly to one specific player who
// already paid for a booking on a still-active (non-canceled) event —
// the "player has a last-minute emergency, we want to make it right"
// case — without canceling the whole event for everyone else. Reuses the
// exact same fee-exclusion math and voucher/notice shapes
// cancelEventWithVouchers already uses, just scoped to a single booking,
// and cancels that one booking (frees the spot) the same way the
// player's own cancelBooking would. The voucher this issues carries
// excludedEventId so it can never be turned around and redeemed on the
// very event the player just backed out of.
export const grantVoucherToPlayer = onCall(
  { invoker: "public" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Must be signed in.");
    }
    const ownerUid = request.auth.uid;
    const eventId = request.data?.eventId;
    const playerUid = request.data?.uid;
    if (!eventId || !playerUid) {
      throw new HttpsError("invalid-argument", "Missing eventId or uid.");
    }

    const db = getFirestore();
    const eventRef = db.collection("events").doc(eventId);
    const eventSnap = await eventRef.get();
    if (!eventSnap.exists) {
      throw new HttpsError("not-found", "Event not found.");
    }
    const eventData = eventSnap.data();

    const { fieldData, ownerId, isMajor } = await resolveEventHost(db, eventData);
    if (!ownerId || ownerId !== ownerUid) {
      throw new HttpsError("permission-denied", isMajor ? "You don't own this event." : "You don't own this event's field.");
    }

    if (eventData.canceled) {
      throw new HttpsError("failed-precondition", "This event is already canceled — the whole roster already got vouchers.");
    }

    const ownerSnap = ownerId ? await db.collection("owners").doc(ownerId).get() : null;
    const passFeeToPlayer = isMajor ? majorPassesFee(eventData) : (ownerSnap?.data()?.feeModel) !== "absorb";
    const savedExpirationDays = ownerSnap?.data()?.voucherExpirationDays;
    const expirationDays = Number.isInteger(savedExpirationDays) && savedExpirationDays >= 1 && savedExpirationDays <= 3650
      ? savedExpirationDays
      : 365;
    // Owner-picked date from the Roster modal (2026-10-24). Optional, so an
    // older owner-app build that doesn't send it keeps the saved-days default.
    let pickedExpiresAt = null;
    try {
      pickedExpiresAt = parseExpiresAtMs(request.data?.expiresAtMs, Date.now());
    } catch (err) {
      throw new HttpsError("invalid-argument", err.message);
    }

    const bookingRef = eventRef.collection("bookings").doc(playerUid);
    const userBookingRef = db.collection("users").doc(playerUid).collection("bookings").doc(eventId);
    const voucherRef = db.collection("users").doc(playerUid).collection("vouchers").doc();
    const noticeRef = db.collection("users").doc(playerUid).collection("cancellationNotices").doc();

    let voucherAmountCents = 0;
    // Private child snapshots go with the booking (a subcollection isn't
    // deleted along with its parent doc).
    const detailsSnap = await bookingRef.collection("attendeeDetails").get();

    await db.runTransaction(async (t) => {
      const [bookingSnap, freshEventSnap] = await Promise.all([t.get(bookingRef), t.get(eventRef)]);
      if (!bookingSnap.exists) {
        throw new HttpsError("not-found", "This player doesn't have a booking on this event.");
      }
      const b = bookingSnap.data();
      // Team Bookings: another player paid for this ticket (or for a child on
      // this booking), so a voucher here would go to the wrong person. Not
      // supported from the roster yet.
      if (b.paidByTeamTicket === true || b.teamTicketChildCount) {
        throw new HttpsError("failed-precondition", `Someone else bought ${b.paidByTeamTicket === true ? "this ticket" : "a ticket on this booking"} for them, so a voucher can't be given from here. The player can hand the ticket back from their app, which gives the buyer a voucher.`);
      }
      if (!(b.paid === true && typeof b.amountPaidCents === "number" && b.amountPaidCents > 0)) {
        throw new HttpsError("failed-precondition", "This player didn't pay for this booking — nothing to voucher.");
      }
      const freshEventData = freshEventSnap.data();
      if (freshEventData.canceled) {
        throw new HttpsError("failed-precondition", "This event is already canceled.");
      }

      // Same shared helper cancelEventWithVouchers uses — ticket price
      // only, never the platform fee or a rental's cost.
      voucherAmountCents = resolveVoucherAmountCents(b, passFeeToPlayer);

      const now = new Date();
      const expiresAt = pickedExpiresAt || new Date(now.getTime() + expirationDays * 86400000);

      // Frees the spot exactly like the player's own cancelBooking does
      // (useBookings.js), just performed on their behalf with the Admin
      // SDK since an owner can't write to another player's own data.
      t.delete(bookingRef);
      t.delete(userBookingRef);
      detailsSnap.docs.forEach((d) => t.delete(d.ref));
      t.update(eventRef, { bookedCount: Math.max(0, (freshEventData.bookedCount || 0) - (b.attendeeCount || 1)) });

      t.set(voucherRef, {
        fieldId: eventData.fieldId ?? null,
        ...(isMajor ? { hostOwnerId: ownerId } : {}),
        fieldName: eventData.fieldName || fieldData.name || null,
        amountCents: voucherAmountCents,
        originalAmountCents: voucherAmountCents,
        status: "active",
        sourceEventId: eventId,
        sourceEventTitle: eventData.title || null,
        issuedAt: now,
        expiresAt,
        // Blocks this exact voucher from being redeemed right back into
        // the event the player just backed out of. Deliberately no
        // player-facing copy anywhere explains this — it's enforced only
        // here and in bookEventWithVoucher's redemption check.
        excludedEventId: eventId,
        grantedManually: true,
        redeemedAt: null,
        redeemedEventId: null,
        redeemedEventTitle: null,
      });
      t.set(noticeRef, {
        type: "voucher_granted",
        eventId,
        eventTitle: eventData.title || null,
        fieldId: eventData.fieldId ?? null,
        ...(isMajor ? { hostOwnerId: ownerId } : {}),
        fieldName: eventData.fieldName || fieldData.name || null,
        voucherId: voucherRef.id,
        voucherAmountCents,
        createdAt: now,
        acknowledged: false,
      });
    });

    return { granted: true, voucherId: voucherRef.id, amountCents: voucherAmountCents };
  }
);

// ===========================================================================
// Gifted "free entry" vouchers (2026-10-24)
// ===========================================================================
// A field owner can give any Atlas player one free entry to any one event at
// their field (any price tier, one person), with an expiration date the owner
// picks. Unlike every other voucher, nobody paid for it, so Atlas collects no
// fee on redemption. The monthly cap (GIFT_MONTHLY_CAP per field per UTC
// calendar month) keeps that small, and it's counted server-side against a
// ledger owners can read but never write (fields/{fieldId}/voucherGifts),
// so it can't be reset from the owner app.
// Voucher doc: same users/{uid}/vouchers collection, kind: "freeEntry",
// amountCents: 0 (keeps every existing amount-based display/sort path
// safe). Vouchers with no `kind` are the original dollar vouchers.

async function assertOwnsClaimedField(db, fieldId, uid) {
  if (!fieldId || typeof fieldId !== "string") {
    throw new HttpsError("invalid-argument", "Missing fieldId.");
  }
  const fieldSnap = await db.collection("fields").doc(fieldId).get();
  if (!fieldSnap.exists) throw new HttpsError("not-found", "Field not found.");
  const field = fieldSnap.data();
  if (!field.ownerId || field.ownerId !== uid) {
    throw new HttpsError("permission-denied", "You don't own this field.");
  }
  return field;
}

// Owner-side player lookup for the gift modal. Exact email (contains "@") or
// callsign prefix. Returns public-profile fields only, never an email.
export const searchPlayersForGift = onCall(
  { invoker: "public" },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
    const ownerUid = request.auth.uid;
    const db = getFirestore();
    await assertOwnsClaimedField(db, request.data?.fieldId, ownerUid);
    const q = String(request.data?.query || "").trim();
    if (q.length < 2) return { results: [] };

    const uids = new Set();
    if (q.includes("@")) {
      try {
        const u = await getAuth().getUserByEmail(q.toLowerCase());
        uids.add(u.uid);
      } catch (err) {
        if (err?.code !== "auth/user-not-found" && err?.code !== "auth/invalid-email") {
          console.error("searchPlayersForGift: getUserByEmail failed:", err);
        }
      }
    } else {
      const snaps = await Promise.all(
        callsignVariants(q.slice(0, 40)).map((v) =>
          db.collection("publicProfiles").where("callsign", ">=", v).where("callsign", "<", v + "").limit(10).get()
        )
      );
      for (const s of snaps) s.docs.forEach((d) => uids.add(d.id));
    }
    uids.delete(ownerUid); // an owner can't gift themselves

    const ids = [...uids].slice(0, 10);
    if (ids.length === 0) return { results: [] };
    // Must be a real player account (users doc), not just an Auth user from
    // the owner app.
    const [userSnaps, profileSnaps] = await Promise.all([
      db.getAll(...ids.map((id) => db.collection("users").doc(id))),
      db.getAll(...ids.map((id) => db.collection("publicProfiles").doc(id))),
    ]);
    const results = [];
    ids.forEach((id, i) => {
      if (!userSnaps[i].exists) return;
      const p = profileSnaps[i].exists ? profileSnaps[i].data() : {};
      results.push({
        uid: id,
        callsign: p.callsign || userSnaps[i].data().callsign || "Player",
        avatarUrl: p.avatarUrl || null,
        teamName: p.teamName || null,
      });
    });
    results.sort((a, b) => a.callsign.localeCompare(b.callsign));
    return { results };
  }
);

export const giftFreeEntryVoucher = onCall(
  { invoker: "public" },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
    const ownerUid = request.auth.uid;
    const fieldId = request.data?.fieldId;
    const playerUid = request.data?.uid;
    if (!playerUid || typeof playerUid !== "string") {
      throw new HttpsError("invalid-argument", "Pick a player to gift.");
    }
    if (playerUid === ownerUid) {
      throw new HttpsError("failed-precondition", "You can't gift a free entry to yourself.");
    }
    const db = getFirestore();
    const field = await assertOwnsClaimedField(db, fieldId, ownerUid);

    const nowMs = Date.now();
    let expiresAt;
    try {
      expiresAt = parseExpiresAtMs(request.data?.expiresAtMs, nowMs);
    } catch (err) {
      throw new HttpsError("invalid-argument", err.message);
    }
    if (!expiresAt) throw new HttpsError("invalid-argument", "Pick an expiration date.");
    const note = cleanGiftNote(request.data?.note);

    const playerSnap = await db.collection("users").doc(playerUid).get();
    if (!playerSnap.exists) throw new HttpsError("not-found", "That player doesn't have an Atlas account.");
    const callsign = playerSnap.data().callsign || "Player";

    const now = new Date(nowMs);
    const ledgerCol = db.collection("fields").doc(fieldId).collection("voucherGifts");
    const voucherRef = db.collection("users").doc(playerUid).collection("vouchers").doc();
    const ledgerRef = ledgerCol.doc(voucherRef.id);
    const noticeRef = db.collection("users").doc(playerUid).collection("cancellationNotices").doc();
    let usedThisMonth = 0;

    await db.runTransaction(async (t) => {
      const monthSnap = await t.get(ledgerCol.where("giftedAt", ">=", monthStartUtc(now)));
      usedThisMonth = monthSnap.size;
      if (usedThisMonth >= GIFT_MONTHLY_CAP) {
        throw new HttpsError(
          "resource-exhausted",
          `You've given ${GIFT_MONTHLY_CAP} free entries this month — that's the monthly limit. It resets ${capResetLabel(now)}.`
        );
      }
      t.set(voucherRef, {
        kind: "freeEntry",
        fieldId,
        fieldName: field.name || null,
        amountCents: 0,
        originalAmountCents: 0,
        status: "active",
        sourceEventId: null,
        sourceEventTitle: null,
        issuedAt: now,
        expiresAt,
        grantedManually: true,
        giftedByOwnerId: ownerUid,
        giftLedgerId: voucherRef.id,
        note,
        redeemedAt: null,
        redeemedEventId: null,
        redeemedEventTitle: null,
      });
      t.set(ledgerRef, {
        uid: playerUid,
        callsign,
        voucherId: voucherRef.id,
        giftedAt: now,
        giftedByOwnerId: ownerUid,
        expiresAt,
        note,
        redeemedAt: null,
        redeemedEventId: null,
        redeemedEventTitle: null,
      });
      t.set(noticeRef, {
        type: "voucher_gifted",
        fieldId,
        fieldName: field.name || null,
        voucherId: voucherRef.id,
        voucherKind: "freeEntry",
        voucherAmountCents: null,
        expiresAt,
        note,
        createdAt: now,
        acknowledged: false,
      });
    });

    return { gifted: true, voucherId: voucherRef.id, remainingThisMonth: GIFT_MONTHLY_CAP - usedThisMonth - 1 };
  }
);

// Owner-side "Vouchers issued" history (2026-10-27). Every voucher ever
// issued at one of the caller's fields: cancellation credits (whole-event
// cancel and single-booking cancel) and gifted free entries. Voucher docs are
// money and stay function-only/player-only in the rules, so owners get this
// sanitized read instead of rule access to players' voucher subcollections.
// Read-only — no void/extend from here. Major-hosted vouchers (hostOwnerId,
// no fieldId) are out of scope for v1. Needs the single-field
// collection-group index on vouchers.fieldId (firestore.indexes.json).
export const listFieldVouchers = onCall(
  { invoker: "public" },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
    const db = getFirestore();
    const fieldId = request.data?.fieldId;
    await assertOwnsClaimedField(db, fieldId, request.auth.uid);

    const snap = await db.collectionGroup("vouchers").where("fieldId", "==", fieldId).get();
    // Only users/{uid}/vouchers — guard against any future same-named
    // subcollection elsewhere.
    const docs = snap.docs.filter((d) => d.ref.parent.parent?.parent?.id === "users");
    const ms = (ts) => (ts?.toMillis ? ts.toMillis() : null);
    docs.sort((a, b) => (ms(b.data().issuedAt) || 0) - (ms(a.data().issuedAt) || 0));
    const capped = docs.slice(0, 500);

    const uids = [...new Set(capped.map((d) => d.ref.parent.parent.id))];
    const profiles = uids.length ? await db.getAll(...uids.map((u) => db.collection("publicProfiles").doc(u))) : [];
    const callsignByUid = {};
    profiles.forEach((p, i) => { callsignByUid[uids[i]] = p.exists ? (p.data().callsign || "Player") : "Player"; });

    const nowMs = Date.now();
    const vouchers = capped.map((d) => {
      const v = d.data();
      const uid = d.ref.parent.parent.id;
      const expiresAtMs = ms(v.expiresAt);
      let status;
      if (v.status === "redeemed") status = "used";
      else if (v.status !== "active") status = String(v.status || "unknown");
      else if (expiresAtMs && expiresAtMs < nowMs) status = "expired";
      else if (v.kind !== "freeEntry" && v.redeemedAt && (v.amountCents ?? 0) < (v.originalAmountCents ?? 0)) status = "partly-used";
      else status = "active";
      return {
        id: d.id,
        uid,
        callsign: callsignByUid[uid] || "Player",
        kind: v.kind === "freeEntry" ? "freeEntry" : "credit",
        gifted: !!v.giftedByOwnerId,
        amountCents: v.amountCents ?? 0,
        originalAmountCents: v.originalAmountCents ?? 0,
        status,
        sourceEventTitle: v.sourceEventTitle || null,
        issuedAtMs: ms(v.issuedAt),
        expiresAtMs,
        redeemedAtMs: ms(v.redeemedAt),
        redeemedEventTitle: v.redeemedEventTitle || null,
        note: v.note || null,
      };
    });
    return { vouchers, truncated: docs.length > capped.length };
  }
);

// The redemption side of cancelEventWithVouchers above — lets a player use
// an active, field-scoped voucher to book a future event at that same
// field, entirely without Stripe. Deliberately full-cover-only for now: a
// voucher can only be applied when its balance covers the whole cost of
// this booking (no combining with a card charge, no stacking two
// vouchers) — this keeps the live Stripe Checkout path in
// createBookingCheckout completely untouched by this feature. Any
// leftover balance beyond what this booking costs is kept, not forfeited
// — a bigger voucher just becomes a smaller one, still usable at this
// same field later, rather than disappearing.
export const bookEventWithVoucher = onCall(
  { invoker: "public" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Must be signed in to book.");
    }
    const uid = request.auth.uid;
    const eventId = request.data?.eventId;
    const voucherId = request.data?.voucherId;
    if (!eventId || !voucherId) {
      throw new HttpsError("invalid-argument", "Missing eventId or voucherId.");
    }

    const db = getFirestore();
    const eventRef = db.collection("events").doc(eventId);
    const bookingRef = eventRef.collection("bookings").doc(uid);
    const userBookingRef = db.collection("users").doc(uid).collection("bookings").doc(eventId);
    const voucherRef = db.collection("users").doc(uid).collection("vouchers").doc(voucherId);

    const eventSnap = await eventRef.get();
    if (!eventSnap.exists) {
      throw new HttpsError("not-found", "Event not found.");
    }
    const eventData = eventSnap.data();

    if (eventData.canceled) {
      throw new HttpsError("failed-precondition", "This event has been canceled.");
    }

    await assertBookerWaivers(db, uid, eventId, eventData);

    // Phase B: voucher booking has no per-ticket picks or answers yet, so an
    // event with required questions can't be booked this way.
    if (registrationHasRequired(eventData.registration)) {
      throw new HttpsError("failed-precondition", "This event asks questions every player has to answer, so it can't be booked with a voucher yet. Contact the organizer.");
    }

    const existingBooking = await bookingRef.get();
    if (existingBooking.exists) {
      throw new HttpsError("already-exists", "Already booked for this event.");
    }

    // A voucher redeems against the new event's ticket price ONLY — no
    // Atlas platform fee gets added here, ever. The player already paid
    // a booking fee once, on the original (canceled) event; that fee is
    // what Atlas keeps for having processed that transaction, and it's
    // gone regardless of what happens to the ticket price itself. Making
    // them pay a second fee just to redeem credit for a ticket they
    // never got to use would be charging them twice for one fee. So
    // unlike createBookingCheckout, there's no fee lookup here at all —
    // no field/owner read, no computeStandardFee call — this is compared
    // and paid for in ticket-price terms only, start to finish.
    // Field resolved first — its state decides whether the day-of price applies.
    const { fieldData } = await resolveEventHost(db, eventData);
    const { entryPriceCents, selectedChoice, selections, resolved } = resolveEntryPrice(eventData, request.data?.selectedChoiceId, request.data?.selections, fieldData);
    if (!entryPriceCents || entryPriceCents <= 0) {
      throw new HttpsError("failed-precondition", "This event doesn't have a valid price set — book it as a free event instead.");
    }

    const profileSnap = await db.collection("users").doc(uid).get();
    const profileData = profileSnap.data() || {};
    const choiceFields = {
      ...(selectedChoice ? { selectedChoiceLabel: selectedChoice.label, selectedChoicePriceCents: selectedChoice.priceCents } : {}),
      ...(selections.length > 0 ? { selections } : {}),
    };
    assertSalesOpen(eventData, fieldData);
    const attendees = await resolveAttendees(db, { uid, eventId, eventData, fieldData, profileData, dependentIds: request.data?.attendeeDependentIds, guardianPlaying: readGuardianPlaying(request.data), ...readYouthAcks(request.data) });
    const attendeeCount = attendees.attendeeCount;
    // Full-cover only, now for the whole party: the voucher has to cover
    // every attendee's ticket (a voucher from an N-person booking is worth
    // N tickets — see resolveVoucherAmountCents).
    const neededCents = entryPriceCents * attendeeCount;

    await db.runTransaction(async (t) => {
      const [voucherSnap, freshEventSnap, freshBookingSnap] = await Promise.all([
        t.get(voucherRef),
        t.get(eventRef),
        t.get(bookingRef),
      ]);
      if (!voucherSnap.exists) {
        throw new HttpsError("not-found", "Voucher not found.");
      }
      const voucher = voucherSnap.data();
      if (voucher.status !== "active") {
        throw new HttpsError("failed-precondition", "This voucher has already been used.");
      }
      // Field vouchers match on the field; a Major event's vouchers are
      // scoped to its host (hostOwnerId) instead, since it has no field.
      const voucherScopeMatches = eventData.hostOwnerId
        ? voucher.hostOwnerId === eventData.hostOwnerId
        : (!voucher.hostOwnerId && voucher.fieldId === eventData.fieldId);
      if (!voucherScopeMatches) {
        throw new HttpsError("failed-precondition", eventData.hostOwnerId ? "This voucher isn't valid for this organizer's events." : "This voucher isn't valid at this field.");
      }
      if (voucher.expiresAt && voucher.expiresAt.toDate() < new Date()) {
        throw new HttpsError("failed-precondition", "This voucher has expired.");
      }
      if (voucher.excludedEventId === eventId) {
        throw new HttpsError("failed-precondition", "This voucher isn't valid for this event — try a different one.");
      }
      if (freshBookingSnap.exists) {
        throw new HttpsError("already-exists", "Already booked for this event.");
      }
      const freshEventData = freshEventSnap.data();
      if (freshEventData.canceled) {
        throw new HttpsError("failed-precondition", "This event has been canceled.");
      }
      // Hard cap on a capped team/role choice (a read — before the writes).
      await assertSelectionCapacity(eventRef, freshEventData, resolved, attendeeCount, t);
      // Gifted free entry (2026-10-24): one person, any price tier. It has
      // no dollar balance, so it skips the amount check and is used up.
      const isFreeEntry = voucher.kind === "freeEntry";
      if (isFreeEntry && attendeeCount !== 1) {
        throw new HttpsError("failed-precondition", "A free entry covers one person — book just one attendee to use it.");
      }
      if (!isFreeEntry && voucher.amountCents < neededCents) {
        throw new HttpsError(
          "failed-precondition",
          `This voucher ($${(voucher.amountCents / 100).toFixed(2)}) doesn't cover ${attendeeCount > 1 ? `${attendeeCount} tickets` : "this event's ticket price"} ($${(neededCents / 100).toFixed(2)}) — book with a card instead.`
        );
      }

      // Check-in code — a read, so it sits before the writes below.
      const checkInCode = await reserveBookingCode(t, db, eventId);
      const now = new Date();
      writeBookingCode(t, db, { code: checkInCode, eventId, uid, fieldId: eventData.fieldId ?? null, hostOwnerId: eventData.hostOwnerId || null, now });
      const remainingCents = isFreeEntry ? 0 : voucher.amountCents - neededCents;
      t.set(bookingRef, {
        uid,
        fieldId: eventData.fieldId ?? null,
        ...(eventData.hostOwnerId ? { hostOwnerId: eventData.hostOwnerId } : {}),
        teamId: profileData.teamId || null,
        callsign: profileData.callsign || "Player",
        avatarUrl: profileData.avatarUrl || null,
        bookedAt: now,
        paid: true,
        paidByVoucher: true,
        voucherRedeemedId: voucherId,
        voucherAppliedCents: neededCents,
        ...(isFreeEntry ? { freeEntry: true } : {}),
        ...choiceFields,
        ...attendeePublicFields(profileData, attendees.dependents, attendees.guardianPlaying),
      });
      writeAttendeeDetails(t, bookingRef, uid, profileData, attendees.dependents, attendees.guardianPlaying);
      t.set(userBookingRef, {
        eventId,
        fieldId: eventData.fieldId ?? null,
        ...(eventData.hostOwnerId ? { hostOwnerId: eventData.hostOwnerId } : {}),
        eventTitle: eventData.title || null,
        fieldName: eventData.fieldName || null,
        date: eventData.date || null,
        endDate: eventData.endDate || null,
        bookedAt: now,
        paid: true,
        paidByVoucher: true,
        voucherRedeemedId: voucherId,
        ...(isFreeEntry ? { freeEntry: true } : {}),
        selectedChoiceLabel: selectedChoice?.label || null,
        ...attendeePublicFields(profileData, attendees.dependents, attendees.guardianPlaying),
      });
      t.update(eventRef, { bookedCount: (freshEventData.bookedCount || 0) + attendeeCount });
      t.update(voucherRef, {
        amountCents: remainingCents,
        status: remainingCents > 0 ? "active" : "redeemed",
        redeemedAt: now,
        redeemedEventId: eventId,
        redeemedEventTitle: eventData.title || null,
      });
      // Owner's gift ledger shows it as used.
      if (isFreeEntry && voucher.giftLedgerId && voucher.fieldId) {
        t.set(
          db.collection("fields").doc(voucher.fieldId).collection("voucherGifts").doc(voucher.giftLedgerId),
          { redeemedAt: now, redeemedEventId: eventId, redeemedEventTitle: eventData.title || null },
          { merge: true }
        );
      }
    });

    return { booked: true };
  }
);

// Paid event booking: the checkout.session.completed path that used to
// live inline in stripeWebhook (moved out 2026-12-06 so the same code runs
// for checkout.session.async_payment_succeeded too).
async function handleBookingPaid(db, session) {
  const { firebaseUid: uid, eventId, fieldId, bookingFeeCents, entryPriceCents, priceTier, selectedChoiceLabel, selectedChoicePriceCents, walkOnNearField, selectedRentals, selections: selectionsMeta, attendeeDependentIds: attendeeIdsMeta, passFeeToPlayer: passFeeMeta, passedFeeCents: passedFeeMeta, guardianPlaying: guardianPlayingMeta, ticketsTotalCents: ticketsTotalMeta, draftId, discountCode: discountKeyMeta, discountOwnerId: discountOwnerMeta, discountCents: discountCentsMeta, discountDisplay: discountDisplayMeta } = session.metadata;
  if (!uid || !eventId) {
    console.error(`stripeWebhook: booking session ${session.id} has no uid/eventId in metadata — nothing booked.`);
    await recordPaymentIssue(db, session, { kind: "booking", reason: "bad_metadata" });
    return;
  }
  // Written by createBookingCheckout as a JSON string (Stripe
  // metadata values are strings only) — parsed back out here the
  // same defensive way selectedChoiceLabel/Cents are trusted:
  // this function wrote it moments earlier off server-validated
  // data, never anything the player's browser could shape
  // directly, but a malformed/missing value still degrades to
  // "no rentals" rather than failing the whole webhook.
  let parsedRentals = [];
  if (selectedRentals) {
    try {
      parsedRentals = JSON.parse(selectedRentals);
    } catch {
      parsedRentals = [];
    }
  }
  // Party bookings: ids only came through metadata (written by
  // createBookingCheckout off ids it had already validated). A
  // solo booking has none, so attendeeCount stays 1.
  let dependentIds = [];
  if (attendeeIdsMeta) {
    try {
      const parsed = JSON.parse(attendeeIdsMeta);
      if (Array.isArray(parsed)) dependentIds = parsed.filter((x) => typeof x === "string");
    } catch {
      dependentIds = [];
    }
  }
  // Child-only booking: the parent holds no ticket of their own.
  // Only honoured when there are children to book for.
  const webhookGuardianPlaying = !(guardianPlayingMeta === "false" && dependentIds.length > 0);
  // Skin add-on (2026-11-09): granted with the booking, below.
  const skinMeta = parseSkinMetadata(session.metadata);
  const bookedAttendeeCount = (webhookGuardianPlaying ? 1 : 0) + dependentIds.length;
  // Payment data is untrusted until proven consistent: recompute
  // what this session SHOULD have charged from the tickets,
  // rentals and fee model recorded in its own metadata, and refuse
  // to create the booking if Stripe's amount_total disagrees. Only
  // sessions created after this shipped carry passFeeToPlayer, so
  // any in-flight older session skips the check.
  if (passFeeMeta != null) {
    // Per-ticket purchases carry the tickets' own sum (prices can differ).
    const expectedTotal =
      (ticketsTotalMeta != null ? Number(ticketsTotalMeta) : bookedAttendeeCount * Number(entryPriceCents || 0)) +
      parsedRentals.reduce((sum, r) => sum + (typeof r.priceCents === "number" ? r.priceCents * qtyOf(r) : 0), 0) +
      (passFeeMeta === "true" ? Number(bookingFeeCents || 0) : passFeeMeta === "split" ? Number(passedFeeMeta || 0) : 0) +
      skinMeta.skinCents;
    if (expectedTotal !== session.amount_total) {
      console.error(`stripeWebhook: amount mismatch for session ${session.id} (uid ${uid}, event ${eventId}) — expected ${expectedTotal}, Stripe charged ${session.amount_total}. NO booking created; needs manual review.`);
      await recordPaymentIssue(db, session, { kind: "booking", reason: "amount_mismatch", expectedCents: expectedTotal });
      return;
    }
  }
  // Team/role-style picks (organizer events): ids only came through
  // metadata; labels and prices are re-derived from the event doc
  // inside the transaction below. Malformed -> none.
  let selectionPairsMeta = [];
  if (selectionsMeta) {
    try {
      const parsed = JSON.parse(selectionsMeta);
      if (Array.isArray(parsed)) selectionPairsMeta = parsed;
    } catch {
      selectionPairsMeta = [];
    }
  }
  // Per-ticket purchase (Phase B): each ticket's picks, add-ons and answers
  // were saved server-side before the session existed. If the draft is gone
  // (deleted early, a bug) the player still gets their booking — they paid —
  // flagged `answersMissing` (the new-questions prompt catches it) and
  // recorded in paymentIssues so the team/role picks get fixed by hand.
  let draft = null;
  let answersMissing = false;
  if (draftId) {
    const draftSnap = await db.collection("checkoutDrafts").doc(draftId).get();
    draft = draftSnap.exists ? draftSnap.data() : null;
    if (!draft || draft.uid !== uid || draft.eventId !== eventId || !Array.isArray(draft.tickets)) {
      console.error(`stripeWebhook: session ${session.id}: checkout draft ${draftId} missing or doesn't match. Booking created WITHOUT picks/answers; needs manual review.`);
      await recordPaymentIssue(db, session, { kind: "booking", reason: "missing_draft", note: "Booked without per-ticket team/role picks or answers. Set them by hand." });
      draft = null;
      answersMissing = true;
    }
  }
  const youthFlagsById = decodeYouthFlags(session.metadata.youthFlags);
  const dependentSnapshots = dependentIds.length
    ? (await snapshotDependentsForWebhook(db, uid, eventId, dependentIds, webhookGuardianPlaying)).map((s) => ({ ...s, ...(youthFlagsById[s.id] || {}) }))
    : [];
  // An admin moved this booking to another account (adminMoveBooking,
  // moveBooking.js). A redelivered event for the original payment must not
  // re-create it on the old account.
  if ((await db.collection("movedBookings").doc(movedBookingId(eventId, uid)).get()).exists) {
    console.warn(`stripeWebhook: session ${session.id}: booking for ${uid} on ${eventId} was moved by admin; not re-creating it.`);
    return;
  }
  const eventRef = db.collection("events").doc(eventId);
  const userBookingRef = db.collection("users").doc(uid).collection("bookings").doc(eventId);
  const bookingRef = eventRef.collection("bookings").doc(uid);
  const walkOnNear = walkOnNearField === "true";

  // The real, authoritative check — the one in
  // createBookingCheckout only prevents the overwhelming
  // majority of oversells; this transaction is what actually
  // guards against two people finishing checkout at nearly the
  // same instant, since it's the one place that actually
  // creates the booking record.
  // Discount code use (Phase B4): counted here, once the payment is real.
  // Never refuses a paid booking; a rare extra use past a limit is accepted.
  const discRefs = discountKeyMeta && discountOwnerMeta ? discountRefs(db, discountOwnerMeta, discountKeyMeta, uid) : null;
  await db.runTransaction(async (t) => {
    const [eventSnap, existingBooking, profileSnap, priorBookingsSnap, discCodeSnap, discRedSnap] = await Promise.all([
      t.get(eventRef),
      t.get(bookingRef),
      t.get(db.collection("users").doc(uid)),
      walkOnNear ? t.get(db.collection("users").doc(uid).collection("bookings").limit(1)) : Promise.resolve(null),
      discRefs ? t.get(discRefs.codeRef) : Promise.resolve(null),
      discRefs ? t.get(discRefs.redemptionRef) : Promise.resolve(null),
    ]);
    if (existingBooking.exists) return; // already booked somehow — don't double up
    // Skin add-on reads — before any write in this transaction.
    const skinState = skinMeta.skinIds.length > 0 ? await readSkinGrantState(t, db, uid, session.id, skinMeta.skinIds) : null;
    const eventData = eventSnap.data();
    const profileData = profileSnap.data() || {};
    const now = new Date();
    // Same "confirm inside the transaction, don't trust an
    // earlier moment" reasoning as bookFreeEvent — this is what
    // actually decides "first-ever," not the proximity flag
    // carried in from checkout creation, which could be minutes
    // stale by the time payment actually completes.
    const walkOnFields = (walkOnNear && priorBookingsSnap.empty) ? { walkOnEligible: true } : {};
    // Check-in code: only created here, once payment is confirmed
    // (booking data isn't trusted before the webhook). Read phase.
    const checkInCode = await reserveBookingCode(t, db, eventId);
    writeBookingCode(t, db, { code: checkInCode, eventId, uid, fieldId: fieldId || null, hostOwnerId: eventData?.hostOwnerId || null, now });

    t.set(bookingRef, {
      uid,
      fieldId: fieldId || null,
      ...(eventData?.hostOwnerId ? { hostOwnerId: eventData.hostOwnerId } : {}),
      teamId: profileData.teamId || null,
      callsign: profileData.callsign || "Player",
      avatarUrl: profileData.avatarUrl || null,
      bookedAt: now,
      paid: true,
      stripeCheckoutSessionId: session.id,
      amountPaidCents: session.amount_total,
      // Atlas's actual cut of this booking (the Stripe
      // application_fee_amount set at checkout time in
      // createBookingCheckout) — stored explicitly so revenue
      // reporting (admin portal) never has to recompute the fee
      // formula from amountPaidCents. Read straight off checkout
      // metadata since it was already computed once, at checkout
      // creation.
      bookingFeeCents: bookingFeeCents != null ? Number(bookingFeeCents) : null,
      // Split-fee Majors (2026-11-24): the part of Atlas's fee the
      // player paid (card processing). Absent on other bookings.
      ...(passFeeMeta === "split" ? { feeModel: "split_processing", passedFeeCents: Number(passedFeeMeta || 0) } : {}),
      // The real ticket price this booking paid — base price +
      // whichever Price Option was picked, excluding rentals
      // and the platform fee. Read straight off checkout
      // metadata (resolveEntryPrice, computed once at checkout
      // creation) so cancellation vouchers never have to
      // reconstruct it later from amountPaidCents.
      entryPriceCents: entryPriceCents != null ? Number(entryPriceCents) : null,
      // "prepay" | "day_of" on events with a day-of price, else null.
      priceTier: priceTier || null,
      // Which Price Options choice this player picked, if the
      // event has that group — read straight off checkout
      // metadata since it was already validated once, server-
      // side, at checkout creation. Null for an event with no
      // Price Options group at all.
      selectedChoiceLabel: selectedChoiceLabel || null,
      selectedChoicePriceCents: selectedChoicePriceCents != null ? Number(selectedChoicePriceCents) : null,
      // Which rental items (if any) this player picked at
      // checkout — [] rather than omitted when none, so the
      // owner app's Roster screen and any future query can
      // always assume the field is an array. amountPaidCents
      // above already includes their cost (each rental was its
      // own Stripe line item), so no separate rentals-total
      // field is needed for the money side of this.
      selectedRentals: parsedRentals,
      // Skin add-on: what it cost (amountPaidCents above includes it)
      // and which skins. Omitted when none, so other bookings keep
      // exactly the shape they always had.
      ...(skinMeta.skinCents > 0 ? { skinCents: skinMeta.skinCents, skinIds: skinMeta.skinIds } : {}),
      // Organizer events: the full team/role snapshot. Omitted
      // (not []) when there are none, so a field-event booking doc
      // keeps exactly the shape it always had.
      ...(snapshotSelections(eventData, selectionPairsMeta).length > 0 ? { selections: snapshotSelections(eventData, selectionPairsMeta) } : {}),
      // Per-ticket purchase: each ticket's own picks (capacity counts these),
      // the tickets' sum (vouchers, analytics), and — for older readers that
      // show one team per booking — the first ticket's picks as `selections`.
      ...(draft ? draftBookingFields(draft, eventData, parsedRentals, ticketsTotalMeta) : {}),
      ...(answersMissing ? { answersMissing: true, ticketsTotalCents: Number(ticketsTotalMeta) || 0 } : {}),
      ...(discRefs ? { discountCode: discountDisplayMeta || discountKeyMeta, discountKey: discountKeyMeta, discountOwnerId: discountOwnerMeta, discountCents: Number(discountCentsMeta) || 0 } : {}),
      ...walkOnFields,
      ...attendeePublicFields(profileData, dependentSnapshots, webhookGuardianPlaying),
    });
    writeAttendeeDetails(t, bookingRef, uid, profileData, dependentSnapshots, webhookGuardianPlaying);
    if (discRefs) {
      if (discCodeSnap?.exists) t.update(discRefs.codeRef, { uses: (discCodeSnap.data().uses || 0) + 1 });
      t.set(discRefs.redemptionRef, { ownerId: discountOwnerMeta, key: discountKeyMeta, uid, count: (discRedSnap?.exists ? discRedSnap.data().count || 0 : 0) + 1, lastEventId: eventId, lastAt: now });
    }
    if (draft) {
      writeRegistrations(t, eventRef, { uid, eventId, eventData, tickets: draft.tickets.map((d) => ({ ...d, cleanAnswers: d.answers || {} })), now, source: "checkout" });
      t.delete(db.collection("checkoutDrafts").doc(draftId));
    }
    t.set(userBookingRef, {
      eventId,
      fieldId: fieldId || null,
      ...(eventData?.hostOwnerId ? { hostOwnerId: eventData.hostOwnerId } : {}),
      eventTitle: eventData?.title || null,
      fieldName: eventData?.fieldName || null,
      date: eventData?.date || null,
      endDate: eventData?.endDate || null,
      bookedAt: now,
      paid: true,
      selectedChoiceLabel: selectedChoiceLabel || null,
      ...walkOnFields,
      ...attendeePublicFields(profileData, dependentSnapshots, webhookGuardianPlaying),
    });
    t.update(eventRef, { bookedCount: (eventData?.bookedCount || 0) + bookedAttendeeCount });
    // Their rental hold becomes real booked stock now — release it.
    if (session.metadata?.rentalHold === "true") t.delete(eventRef.collection("rentalHolds").doc(uid));
    if (skinState) {
      writeSkinGrant(t, db, { uid, sessionId: session.id, skinIds: skinMeta.skinIds, via: skinMeta.via, amountCents: skinMeta.skinCents, eventId, now }, skinState);
    }
  });
}

// Which handler grants what a paid checkout session bought.
async function routePaidSession(db, session) {
  switch (paymentKindOf(session)) {
    case "skin": return handleSkinPurchasePaid(db, session);
    case "cardPhoto": return handleCardPhotoPaid(db, session);
    case "teamTickets": return handleTeamTicketsPaid(db, session);
    case "booking":
      await handleBookingPaid(db, session);
      return notifyOrganizerOfSale(db, session, "app");
    case "guestBooking":
      await handleGuestPaid(db, session);
      return notifyOrganizerOfSale(db, session, "guest");
    default: return undefined;
  }
}

// Organizer sale alert (2026-12-18): one email to a Major's organizer per
// paid purchase (app or guest checkout). Runs only after the booking handler
// returned, and reads the bookings it actually wrote (by Stripe session id),
// so an amount mismatch or a skipped booking sends nothing. Claimed in
// saleAlerts/{sessionId} first, so a redelivered webhook never emails twice.
// Never throws: a failure here must not make Stripe retry the payment.
async function notifyOrganizerOfSale(db, session, source) {
  try {
    const eventId = session.metadata?.eventId;
    if (!eventId) return;
    const eventRef = db.collection("events").doc(eventId);
    const eventData = (await eventRef.get()).data();
    if (!isMajorEvent(eventData)) return;
    const snap = await eventRef.collection("bookings").where("stripeCheckoutSessionId", "==", session.id).get();
    let buyerName = null;
    if (source === "guest" && session.metadata?.guestCheckoutId) {
      const g = (await db.collection("guestCheckouts").doc(String(session.metadata.guestCheckoutId)).get()).data();
      if (g?.buyer) buyerName = `${g.buyer.firstName || ""} ${g.buyer.lastName || ""}`.trim() || null;
    }
    const sale = summarizeSale(snap.docs.map((d) => d.data()), { source, buyerName });
    if (!sale) return;
    try {
      await db.collection("saleAlerts").doc(session.id).create({ eventId, hostOwnerId: eventData.hostOwnerId, source, tickets: sale.tickets, createdAt: new Date() });
    } catch {
      return; // already sent (or being sent) for this session
    }
    const owner = (await db.collection("owners").doc(eventData.hostOwnerId).get()).data() || {};
    const to = (await getAuth().getUser(eventData.hostOwnerId).catch(() => null))?.email || owner.email || null;
    if (!to) {
      console.warn(`notifyOrganizerOfSale: organizer ${eventData.hostOwnerId} has no email; session ${session.id}.`);
      return;
    }
    const m = renderOrganizerSaleEmail({
      sale,
      eventTitle: eventData.title || "your event",
      eventDate: formatEventDateForEmail(eventData.date, eventData.endDate),
      organizerName: owner.organizerName || eventData.hostName || null,
      soldCount: typeof eventData.bookedCount === "number" ? eventData.bookedCount : null,
      majorUrl: MAJOR_APP_URL,
    });
    const resend = new Resend(resendApiKey.value());
    const { error } = await resend.emails.send({ from: ATLAS_EMAIL_FROM, to, subject: m.subject, html: m.html }, { idempotencyKey: `sale-alert:${session.id}` });
    if (error) {
      console.error(`notifyOrganizerOfSale: Resend error for session ${session.id}:`, error);
      await db.collection("saleAlerts").doc(session.id).update({ sendError: String(error.message || error) }).catch(() => {});
      return;
    }
    await db.collection("saleAlerts").doc(session.id).update({ sentAt: new Date(), to }).catch(() => {});
  } catch (err) {
    console.error(`notifyOrganizerOfSale: failed for session ${session.id}:`, err?.message || err);
  }
}

// A payment that granted nothing: record it in paymentIssues and email
// Michael, once per (session, reason). The doc is the source of truth; if
// the email fails, alertSent stays false and the error is logged.
async function recordPaymentIssue(db, session, { kind, reason, expectedCents = null, note = null }) {
  const issue = paymentIssueDoc({ session, kind, reason, expectedCents, note });
  const ref = db.collection("paymentIssues").doc(paymentIssueId(session.id, reason));
  try {
    await ref.create(issue);
  } catch (err) {
    if (err.code === 6) return; // already recorded (retried webhook)
    throw err;
  }
  try {
    await feedbackSender()({ to: feedback.FEEDBACK_ALERT_TO, ...renderPaymentIssueAlert(issue) });
    await ref.update({ alertSent: true });
  } catch (err) {
    console.error(`payment issue alert email failed for ${ref.id}:`, err?.message || err);
  }
}

// Real Stripe events land here, not the checkout redirect — a person can
// land on the success_url above without payment actually having gone
// through, so the redirect is only ever immediate visual feedback. This
// webhook, verified against Stripe's signature, is the one trustworthy
// source of truth for whether a booking (or a Connect account's payout
// setup) is actually real.
export const stripeWebhook = onRequest(
  // resendApiKey: team-ticket offer emails go out from the webhook (2026-11-05).
  { secrets: [stripeSecretKey, stripeWebhookSecret, stripeConnectWebhookSecret, resendApiKey], invoker: "public" },
  async (req, res) => {
    const stripe = new Stripe(stripeSecretKey.value());
    let event;
    // Try the main "Your account" secret first, then the Connect one —
    // whichever one actually signed this specific request is the only
    // one that will verify successfully; the other will always throw for
    // a request it didn't sign, which is expected and not itself an
    // error worth logging.
    try {
      event = stripe.webhooks.constructEvent(
        req.rawBody,
        req.headers["stripe-signature"],
        stripeWebhookSecret.value()
      );
    } catch (mainErr) {
      try {
        event = stripe.webhooks.constructEvent(
          req.rawBody,
          req.headers["stripe-signature"],
          stripeConnectWebhookSecret.value()
        );
      } catch (connectErr) {
        console.error("Webhook signature verification failed against both secrets:", connectErr.message);
        res.status(400).send(`Webhook Error: ${connectErr.message}`);
        return;
      }
    }

    const db = getFirestore();

    try {
      switch (event.type) {
        // Webhook payment safety (2026-12-06, code review items 1 and 2):
        // grant only once the money has cleared. A delayed method (ACH)
        // completes "unpaid" and is granted on async_payment_succeeded;
        // ACH is off today, so "pending"/"failed" are insurance.
        case "checkout.session.completed":
        case "checkout.session.async_payment_succeeded":
        case "checkout.session.async_payment_failed": {
          const session = event.data.object;
          const action = checkoutAction(event.type, session);
          if (action === "route") await routePaidSession(db, session);
          else if (action === "pending") await recordPaymentIssue(db, session, { reason: "payment_pending" });
          else if (action === "failed") await recordPaymentIssue(db, session, { reason: "async_failed" });
          break;
        }
        case "account.updated": {
          // The Connect equivalent of the subscription webhook above — an
          // owner's onboarding status can only be trusted once Stripe
          // confirms it here, not from the moment they're redirected back
          // to the app, since that redirect alone doesn't guarantee they
          // actually finished (or passed) onboarding.
          const account = event.data.object;
          const uid = account.metadata?.firebaseUid;
          if (uid) {
            await db.collection("owners").doc(uid).set(
              {
                stripeConnectAccountId: account.id,
                payoutsEnabled: account.payouts_enabled,
                chargesEnabled: account.charges_enabled,
                connectOnboardingComplete: account.details_submitted,
                payoutSchedule: account.settings?.payouts?.schedule || null,
              },
              { merge: true }
            );
          }
          break;
        }
        default:
          break; // every other event type is intentionally ignored for now
      }
      res.json({ received: true });
    } catch (err) {
      console.error("Webhook handler error:", err);
      res.status(500).send("Webhook handler error");
    }
  }
);

// --- Field claim verification: "prove you own this website" flow ---
//
// When a field has no ownerEmailDomain on file (so the domain-match path
// in firestore.rules can't apply) but the claiming owner does have a real
// website for their field, they can prove ownership the same way Google
// Search Console or Shopify domain verification works: generate a
// one-time code, ask them to paste it somewhere on their own site, then
// fetch that page server-side and confirm the code is actually there.
// Both functions below use the Admin SDK, which bypasses Firestore
// security rules entirely — the same trust model already used by the
// Stripe webhook to write payoutsEnabled/chargesEnabled/etc. This is
// deliberate: a client-side security rule can't safely grant "you now own
// this field" on its own, since nothing stops any signed-in user from
// writing whatever they want to a document they don't yet own — the
// actual proof-of-ownership check has to happen server-side.

function generateClaimCode() {
  // Short, human-typeable, unambiguous: uppercase letters + digits with
  // 0/O/1/I left out so a misread character can't cause a mismatch.
  const alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
  let code = "atlas-verify-";
  for (let i = 0; i < 8; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

// Step 1: the owner asks for a code to paste on their own site. Requesting
// a code grants nothing by itself — it just stores the code (and who
// asked for it) on the field doc so step 2 below has something to check
// against; only a confirmed match in verifyWebsiteClaim actually hands
// over ownership.
export const requestFieldClaimCode = onCall(
  { invoker: "public" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Must be signed in.");
    }
    const uid = request.auth.uid;
    const fieldId = request.data?.fieldId;
    if (!fieldId) {
      throw new HttpsError("invalid-argument", "Missing fieldId.");
    }

    const db = getFirestore();
    const fieldRef = db.collection("fields").doc(fieldId);
    const fieldSnap = await fieldRef.get();
    if (!fieldSnap.exists) {
      throw new HttpsError("not-found", "Field not found.");
    }
    const fieldData = fieldSnap.data();
    if (fieldData.ownerId) {
      throw new HttpsError("failed-precondition", "This field has already been claimed.");
    }
    if (!fieldData.website) {
      throw new HttpsError(
        "failed-precondition",
        "This field has no website on file to verify against."
      );
    }

    const code = generateClaimCode();
    await fieldRef.update({
      claimVerificationCode: code,
      claimVerificationRequestedBy: uid,
      claimVerificationRequestedAt: FieldValue.serverTimestamp(),
    });

    return { code, website: fieldData.website };
  }
);

// Step 2: the owner says they've pasted the code on their site — fetch it
// server-side and look for the code. Real ownership check happens here,
// never trusting the client's word that the code is actually live.
export const verifyWebsiteClaim = onCall(
  { invoker: "public" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Must be signed in.");
    }
    const uid = request.auth.uid;
    const fieldId = request.data?.fieldId;
    if (!fieldId) {
      throw new HttpsError("invalid-argument", "Missing fieldId.");
    }

    const db = getFirestore();
    const fieldRef = db.collection("fields").doc(fieldId);
    const fieldSnap = await fieldRef.get();
    if (!fieldSnap.exists) {
      throw new HttpsError("not-found", "Field not found.");
    }
    const fieldData = fieldSnap.data();
    if (fieldData.ownerId) {
      throw new HttpsError("failed-precondition", "This field has already been claimed.");
    }
    if (fieldData.claimVerificationRequestedBy !== uid || !fieldData.claimVerificationCode) {
      throw new HttpsError(
        "failed-precondition",
        "Request a verification code for this field first."
      );
    }

    // No field-count cap anymore (removed along with the subscription
    // tiers it used to key off of) — any owner can claim unlimited
    // fields. ownerRef is still needed below to bump claimedFieldCount.
    const ownerRef = db.collection("owners").doc(uid);

    let pageText;
    try {
      const res = await fetch(fieldData.website, {
        redirect: "follow",
        signal: AbortSignal.timeout(10000),
      });
      pageText = await res.text();
    } catch (err) {
      console.error("verifyWebsiteClaim fetch error:", err);
      throw new HttpsError(
        "unavailable",
        `Couldn't reach ${fieldData.website} — check the site is up and try again.`
      );
    }

    if (!pageText.includes(fieldData.claimVerificationCode)) {
      return { verified: false };
    }

    await fieldRef.update({
      ownerId: uid,
      claimed: true,
      claimVerification: "website",
      claimVerificationCode: FieldValue.delete(),
      claimVerificationRequestedBy: FieldValue.delete(),
      claimVerificationRequestedAt: FieldValue.delete(),
    });
    await ownerRef.update({ claimedFieldCount: FieldValue.increment(1) });

    return { verified: true };
  }
);

// ===========================================================================
// Email-code field claim (alternative to website verification)
// ===========================================================================
// For a field where Michael already knows the owner's email address but it
// isn't on the field's own domain (e.g. a Gmail), so the instant domain
// match can't apply. Same trust model as requestFieldClaimCode/
// verifyWebsiteClaim above: ownership is only ever granted server-side
// (Admin SDK) after proof — here, proof of inbox ownership via a one-time
// code emailed to the allowlisted address. The allowlisted address and the
// pending code live in the field's PRIVATE subcollection (the field doc
// itself is world-readable); the field doc only carries the public flag
// emailClaimEnabled so the owner app knows to offer this route.
const CLAIM_EMAIL_FROM = "Airsoft Atlas <hello@airsoftatlas.app>";
const EMAIL_CLAIM_TTL_MS = 15 * 60 * 1000;
const EMAIL_CLAIM_RESEND_COOLDOWN_MS = 60 * 1000;
const EMAIL_CLAIM_MAX_ATTEMPTS = 5;

function hashEmailClaimCode(code, fieldId, uid) {
  return createHash("sha256").update(`${code}:${fieldId}:${uid}`).digest("hex");
}

// Step 1: send the code. Returns { eligible: false } (and sends nothing) if
// the signed-in account's email isn't the allowlisted one, so the owner app
// can fall back to the website-verification flow without revealing who the
// allowlisted address is.
export const requestFieldEmailClaim = onCall(
  { invoker: "public", secrets: [resendApiKey] },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Must be signed in.");
    }
    const uid = request.auth.uid;
    const callerEmail = String(request.auth.token?.email || "").trim().toLowerCase();
    const fieldId = request.data?.fieldId;
    if (!fieldId) {
      throw new HttpsError("invalid-argument", "Missing fieldId.");
    }

    const db = getFirestore();
    const fieldRef = db.collection("fields").doc(fieldId);
    const fieldSnap = await fieldRef.get();
    if (!fieldSnap.exists) {
      throw new HttpsError("not-found", "Field not found.");
    }
    if (fieldSnap.data().ownerId) {
      throw new HttpsError("failed-precondition", "This field has already been claimed.");
    }

    const allowSnap = await fieldRef.collection("private").doc("emailClaim").get();
    const allowedEmail = String(allowSnap.data()?.email || "").trim().toLowerCase();
    if (!allowedEmail || !callerEmail || allowedEmail !== callerEmail) {
      return { eligible: false };
    }

    const codeRef = fieldRef.collection("private").doc("emailClaimCode");
    const existing = (await codeRef.get()).data();
    const now = Date.now();
    if (existing?.uid === uid && typeof existing.sentAtMs === "number" && now - existing.sentAtMs < EMAIL_CLAIM_RESEND_COOLDOWN_MS) {
      throw new HttpsError("resource-exhausted", "A code was just sent — check your inbox, or wait a minute to request another.");
    }

    const code = String(randomInt(0, 1000000)).padStart(6, "0");
    await codeRef.set({
      codeHash: hashEmailClaimCode(code, fieldId, uid),
      uid,
      sentAtMs: now,
      expiresAtMs: now + EMAIL_CLAIM_TTL_MS,
      attempts: 0,
    });

    const fieldName = escapeHtml(fieldSnap.data().name || "your field");
    const html = fillTemplate(fieldClaimCodeTemplate, { "[FIELD NAME]": fieldName, "[CODE]": code });

    try {
      const resend = new Resend(resendApiKey.value());
      const { error } = await resend.emails.send({
        // Signed as Michael like every other Atlas email (the template's
        // sign-off invites a reply) — was CLAIM_EMAIL_FROM (hello@) before
        // the 2026-10-13 rebrand.
        from: ATLAS_EMAIL_FROM,
        to: callerEmail,
        subject: `Your Atlas code to claim ${fieldSnap.data().name || "your field"}`,
        html,
      });
      if (error) throw new Error(JSON.stringify(error));
    } catch (err) {
      console.error(`requestFieldEmailClaim: couldn't send code for ${fieldId}:`, err);
      await codeRef.delete().catch(() => {});
      throw new HttpsError("unavailable", "Couldn't send the code — try again in a moment.");
    }

    return { eligible: true, sentTo: callerEmail };
  }
);

// ===========================================================================
// Player "Verify Email" resend from the Profile page (2026-10-23)
// ===========================================================================
// The only other place a player gets a verification link is the one-time
// welcome email (sendPlayerWelcomeEmail). If they lose it or the link
// expires, this is how they get a fresh one for the verified badge. Same
// shape as sendOwnerClaimVerification below: live Auth record check,
// one send per minute per account (server-only emailSends doc), Resend
// branded template, cooldown released if the send fails. Sends only to the
// caller's own Auth email, so it can't be pointed at anyone else.
const PLAYER_VERIFY_COOLDOWN_MS = 60 * 1000;
const PLAYER_VERIFY_CONTINUE_URL = "https://airsoftatlas.app/verify-email.html";

export const sendPlayerVerificationEmail = onCall(
  { invoker: "public", secrets: [resendApiKey] },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Must be signed in.");
    }
    const uid = request.auth.uid;
    const authUser = await getAuth().getUser(uid);
    if (authUser.emailVerified) {
      return { alreadyVerified: true };
    }
    const email = String(authUser.email || "").trim();
    if (!email) {
      throw new HttpsError("failed-precondition", "This account has no email address on file.");
    }

    const db = getFirestore();
    const sendRef = db.collection("emailSends").doc(`playerVerify_${uid}`);
    const now = Date.now();
    const allowed = await db.runTransaction(async (t) => {
      const s = await t.get(sendRef);
      const last = s.data()?.sentAtMs;
      if (typeof last === "number" && now - last < PLAYER_VERIFY_COOLDOWN_MS) return false;
      t.set(sendRef, { uid, sentAtMs: now, sendCount: FieldValue.increment(1) }, { merge: true });
      return true;
    });
    if (!allowed) {
      return { sent: false, throttled: true, sentTo: email };
    }
    const releaseCooldown = () => sendRef.update({ sentAtMs: FieldValue.delete() }).catch(() => {});

    let verifyLink;
    try {
      verifyLink = await getAuth().generateEmailVerificationLink(email, { url: PLAYER_VERIFY_CONTINUE_URL });
    } catch (err) {
      console.error(`sendPlayerVerificationEmail: couldn't generate link for ${uid}:`, err);
      await releaseCooldown();
      throw new HttpsError("unavailable", "Couldn't send the verification email — try again in a moment.");
    }

    const userSnap = await db.collection("users").doc(uid).get();
    const callsign = userSnap.data()?.callsign || email.split("@")[0];
    const html = fillTemplate(playerVerifyEmailTemplate, {
      "[VERIFY_LINK]": escapeHtml(verifyLink),
      "[PLAYER CALLSIGN]": escapeHtml(callsign),
    });

    try {
      const resend = new Resend(resendApiKey.value());
      const { error } = await resend.emails.send({
        from: ATLAS_EMAIL_FROM,
        to: email,
        subject: "Verify your email on Atlas",
        html,
      });
      if (error) throw new Error(JSON.stringify(error));
    } catch (err) {
      console.error(`sendPlayerVerificationEmail: Resend failed for ${uid}:`, err);
      await releaseCooldown();
      throw new HttpsError("unavailable", "Couldn't send the verification email — try again in a moment.");
    }

    return { sent: true, sentTo: email };
  }
);

// ===========================================================================
// Forgot Password (2026-10-24)
// ===========================================================================
// Called from the "Forgot password?" link on the player AND owner app login
// screens — both apps share one Firebase Auth project, so one account, one
// password. Signed-OUT callable by design (the whole point is the person
// can't sign in), so it has to be safe to call with any email:
//  - Never reveals whether an account exists. Unknown email, disabled
//    account, throttled, or sent — the client gets the same { ok: true } and
//    shows the same "if an account exists, a link is on its way" message.
//  - Throttled per email (server-only emailSends doc keyed by a SHA-256 of
//    the address, never the raw email): one send per minute, at most
//    PW_RESET_DAILY_CAP per rolling 24h, so it can't be used to flood
//    someone's inbox. Cooldown released if the send fails.
//  - Only ever emails the address on the matched Auth account.
// The link goes to Atlas's own page (airsoftatlas.app/reset-password.html)
// rather than Firebase's default handler: we take the oobCode out of
// generatePasswordResetLink's URL and build our own link, so this doesn't
// depend on the Firebase Console "custom action URL" setting at all.
// Google-only accounts get the same link (it adds a password to the
// account, which is what an owner-app user with a Google-made account
// needs anyway — the owner app has no Google button) plus a line saying
// "Continue with Google" still works.
const PW_RESET_COOLDOWN_MS = 60 * 1000;
const PW_RESET_WINDOW_MS = 24 * 60 * 60 * 1000;
const PW_RESET_DAILY_CAP = 5;
const PW_RESET_PAGE = "https://airsoftatlas.app/reset-password.html";
const PW_RESET_CONTINUE = {
  player: "https://playerapp.airsoftatlas.app/",
  owner: "https://ownerapp.airsoftatlas.app/",
  major: "https://majorapp.airsoftatlas.app/",
};

export const sendPasswordReset = onCall(
  { invoker: "public", secrets: [resendApiKey] },
  async (request) => {
    const email = String(request.data?.email || "").trim().toLowerCase();
    const app = request.data?.app === "owner" ? "owner" : request.data?.app === "major" ? "major" : "player";
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new HttpsError("invalid-argument", "That doesn't look like a valid email address.");
    }
    const generic = { ok: true };

    let authUser;
    try {
      authUser = await getAuth().getUserByEmail(email);
    } catch (err) {
      if (err?.code === "auth/user-not-found") return generic;
      console.error("sendPasswordReset: getUserByEmail failed:", err);
      throw new HttpsError("unavailable", "Couldn't send the reset email — try again in a moment.");
    }
    if (authUser.disabled) return generic;
    const toEmail = String(authUser.email || email).trim();

    const db = getFirestore();
    const emailHash = createHash("sha256").update(email).digest("hex");
    const sendRef = db.collection("emailSends").doc(`pwReset_${emailHash}`);
    const now = Date.now();
    const allowed = await db.runTransaction(async (t) => {
      const s = (await t.get(sendRef)).data() || {};
      if (typeof s.sentAtMs === "number" && now - s.sentAtMs < PW_RESET_COOLDOWN_MS) return false;
      const windowStart = typeof s.windowStartMs === "number" && now - s.windowStartMs < PW_RESET_WINDOW_MS ? s.windowStartMs : now;
      const windowCount = windowStart === s.windowStartMs ? (s.windowCount || 0) : 0;
      if (windowCount >= PW_RESET_DAILY_CAP) return false;
      t.set(sendRef, { uid: authUser.uid, sentAtMs: now, windowStartMs: windowStart, windowCount: windowCount + 1, sendCount: FieldValue.increment(1) }, { merge: true });
      return true;
    });
    if (!allowed) return generic;
    const releaseCooldown = () =>
      sendRef.update({ sentAtMs: FieldValue.delete(), windowCount: FieldValue.increment(-1) }).catch(() => {});

    let resetLink;
    try {
      const firebaseLink = await getAuth().generatePasswordResetLink(toEmail, { url: PW_RESET_CONTINUE[app] });
      const oobCode = new URL(firebaseLink).searchParams.get("oobCode");
      if (!oobCode) throw new Error("no oobCode in generated link");
      const u = new URL(PW_RESET_PAGE);
      u.searchParams.set("mode", "resetPassword");
      u.searchParams.set("oobCode", oobCode);
      u.searchParams.set("continueUrl", PW_RESET_CONTINUE[app]);
      resetLink = u.toString();
    } catch (err) {
      console.error(`sendPasswordReset: couldn't generate link for ${authUser.uid}:`, err);
      await releaseCooldown();
      throw new HttpsError("unavailable", "Couldn't send the reset email — try again in a moment.");
    }

    const providers = (authUser.providerData || []).map((p) => p.providerId);
    const googleOnly = providers.includes("google.com") && !providers.includes("password");
    const profileSnap = await db.collection(app === "owner" ? "owners" : "users").doc(authUser.uid).get().catch(() => null);
    const profile = profileSnap?.exists ? profileSnap.data() : {};
    const name = (app === "owner" ? profile.name : profile.callsign) || authUser.displayName || toEmail.split("@")[0];
    const html = fillTemplate(passwordResetTemplate, {
      "[RESET_LINK]": escapeHtml(resetLink),
      "[NAME]": escapeHtml(name),
      "[APP_LABEL]": app === "owner" ? "Atlas for Hosts" : "Atlas",
      "[GOOGLE_NOTE]": googleOnly
        ? `<p style="margin:16px 0 0; font-size:15px; line-height:1.65; color:#2A2E33;">Heads up: this account was created with Google. You can keep using <strong>Continue with Google</strong> in the player app &mdash; this link just adds a password too, so you can also sign in with your email.</p>`
        : "",
    });

    try {
      const resend = new Resend(resendApiKey.value());
      const { error } = await resend.emails.send({
        from: ATLAS_EMAIL_FROM,
        to: toEmail,
        subject: "Reset your Atlas password",
        html,
      });
      if (error) throw new Error(JSON.stringify(error));
    } catch (err) {
      console.error(`sendPasswordReset: Resend failed for ${authUser.uid}:`, err);
      await releaseCooldown();
      throw new HttpsError("unavailable", "Couldn't send the reset email — try again in a moment.");
    }
    return generic;
  }
);

// ===========================================================================
// Branded "confirm your email" for the instant domain claim (2026-10-13)
// ===========================================================================
// The owner app's domain-claim path (useOwnerFields.js claimField) needs a
// VERIFIED email since the 2026-10-13 security fix (firestore.rules checks
// request.auth.token.email_verified). This sends the verification link the
// moment an unverified owner taps Claim on a field whose ownerEmailDomain
// matches their address — Atlas-branded via Resend instead of Firebase's
// default template. Grants nothing by itself: the link only flips the Auth
// account's emailVerified flag, and the claim write still goes through the
// rules. Server-side checks keep it from being used as a generic
// send-email-to-myself endpoint: the field must exist, be unclaimed, and its
// ownerEmailDomain must match the caller's own Auth email; one send per
// minute per account (server-only emailSends doc — no client rule matches).
const OWNER_CLAIM_VERIFY_COOLDOWN_MS = 60 * 1000;
const OWNER_APP_URL = "https://ownerapp.airsoftatlas.app/";
// Atlas Major (organizer app, forked from the owners app 2026-11-23).
const MAJOR_APP_URL = "https://majorapp.airsoftatlas.app/";

export const sendOwnerClaimVerification = onCall(
  { invoker: "public", secrets: [resendApiKey] },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Must be signed in.");
    }
    const uid = request.auth.uid;
    const fieldId = request.data?.fieldId;
    if (!fieldId) {
      throw new HttpsError("invalid-argument", "Missing fieldId.");
    }

    // Live Auth record, not the (possibly stale) ID token — if they already
    // verified in another tab, tell the app to go ahead and claim.
    const authUser = await getAuth().getUser(uid);
    if (authUser.emailVerified) {
      return { alreadyVerified: true };
    }
    const email = String(authUser.email || "").trim();
    if (!email) {
      throw new HttpsError("failed-precondition", "This account has no email address on file.");
    }

    const db = getFirestore();
    const fieldSnap = await db.collection("fields").doc(fieldId).get();
    if (!fieldSnap.exists) {
      throw new HttpsError("not-found", "Field not found.");
    }
    const field = fieldSnap.data();
    if (field.ownerId) {
      throw new HttpsError("failed-precondition", "This field has already been claimed.");
    }
    const domain = String(field.ownerEmailDomain || "").trim().toLowerCase();
    if (!domain || email.toLowerCase().split("@")[1] !== domain) {
      throw new HttpsError("failed-precondition", "This field isn't set up for instant claim with this email address.");
    }

    const sendRef = db.collection("emailSends").doc(`ownerClaimVerify_${uid}`);
    const now = Date.now();
    const allowed = await db.runTransaction(async (t) => {
      const s = await t.get(sendRef);
      const last = s.data()?.sentAtMs;
      if (typeof last === "number" && now - last < OWNER_CLAIM_VERIFY_COOLDOWN_MS) return false;
      t.set(sendRef, { uid, fieldId, sentAtMs: now, sendCount: FieldValue.increment(1) }, { merge: true });
      return true;
    });
    if (!allowed) {
      // A link went out under a minute ago — the app shows the same
      // "check your email" message either way.
      return { sent: false, throttled: true, sentTo: email };
    }
    const releaseCooldown = () => sendRef.update({ sentAtMs: FieldValue.delete() }).catch(() => {});

    let verifyLink;
    try {
      verifyLink = await getAuth().generateEmailVerificationLink(email, { url: OWNER_APP_URL });
    } catch (err) {
      // If ownerapp.airsoftatlas.app isn't on Firebase Auth's authorized
      // domains list, a continue URL is refused — the plain link still
      // verifies the address, it just has no "back to the app" hop.
      if (err?.code === "auth/unauthorized-continue-uri" || err?.code === "auth/invalid-continue-uri") {
        console.warn(`sendOwnerClaimVerification: continue URL refused (${err.code}), sending link without it.`);
        try {
          verifyLink = await getAuth().generateEmailVerificationLink(email);
        } catch (err2) {
          console.error(`sendOwnerClaimVerification: couldn't generate link for ${uid}:`, err2);
          await releaseCooldown();
          throw new HttpsError("unavailable", "Couldn't send the verification email — try again in a moment.");
        }
      } else {
        console.error(`sendOwnerClaimVerification: couldn't generate link for ${uid}:`, err);
        await releaseCooldown();
        throw new HttpsError("unavailable", "Couldn't send the verification email — try again in a moment.");
      }
    }

    const ownerSnap = await db.collection("owners").doc(uid).get();
    const ownerName = ownerSnap.data()?.name || authUser.displayName || email.split("@")[0];
    const fieldName = field.name || "your field";
    const html = fillTemplate(ownerClaimVerifyTemplate, {
      "[VERIFY_LINK]": escapeHtml(verifyLink),
      "[OWNER NAME]": escapeHtml(ownerName),
      "[FIELD NAME]": escapeHtml(fieldName),
    });

    try {
      const resend = new Resend(resendApiKey.value());
      const { error } = await resend.emails.send({
        from: ATLAS_EMAIL_FROM,
        to: email,
        subject: `Confirm your email to claim ${fieldName} on Atlas`,
        html,
      });
      if (error) throw new Error(JSON.stringify(error));
    } catch (err) {
      console.error(`sendOwnerClaimVerification: Resend failed for ${uid} / ${fieldId}:`, err);
      await releaseCooldown();
      throw new HttpsError("unavailable", "Couldn't send the verification email — try again in a moment.");
    }

    return { sent: true, sentTo: email };
  }
);

// Step 2: check the code and, only if it matches, hand over ownership.
export const verifyFieldEmailClaim = onCall(
  { invoker: "public" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Must be signed in.");
    }
    const uid = request.auth.uid;
    const fieldId = request.data?.fieldId;
    const code = String(request.data?.code || "").replace(/\s+/g, "");
    if (!fieldId || !/^\d{6}$/.test(code)) {
      throw new HttpsError("invalid-argument", "Enter the 6-digit code from the email.");
    }

    const db = getFirestore();
    const fieldRef = db.collection("fields").doc(fieldId);
    const codeRef = fieldRef.collection("private").doc("emailClaimCode");
    const ownerRef = db.collection("owners").doc(uid);

    return db.runTransaction(async (t) => {
      const [fieldSnap, codeSnap] = await Promise.all([t.get(fieldRef), t.get(codeRef)]);
      if (!fieldSnap.exists) {
        throw new HttpsError("not-found", "Field not found.");
      }
      if (fieldSnap.data().ownerId) {
        throw new HttpsError("failed-precondition", "This field has already been claimed.");
      }
      const pending = codeSnap.data();
      if (!pending || pending.uid !== uid) {
        throw new HttpsError("failed-precondition", "Request a code for this field first.");
      }
      if (Date.now() > pending.expiresAtMs) {
        t.delete(codeRef);
        return { verified: false, reason: "expired" };
      }
      if ((pending.attempts || 0) >= EMAIL_CLAIM_MAX_ATTEMPTS) {
        t.delete(codeRef);
        return { verified: false, reason: "too-many-attempts" };
      }

      const given = Buffer.from(hashEmailClaimCode(code, fieldId, uid), "hex");
      const stored = Buffer.from(String(pending.codeHash || ""), "hex");
      const matches = given.length === stored.length && timingSafeEqual(given, stored);
      if (!matches) {
        t.update(codeRef, { attempts: (pending.attempts || 0) + 1 });
        return { verified: false, reason: "wrong-code" };
      }

      t.update(fieldRef, { ownerId: uid, claimed: true, claimVerification: "email" });
      t.set(ownerRef, { claimedFieldCount: FieldValue.increment(1) }, { merge: true });
      t.delete(codeRef);
      return { verified: true };
    });
  }
);

// ===========================================================================
// Player-facing emails (signup welcome + booking confirmation)
// ===========================================================================
// Both functions below are pure Firestore triggers: they read data after a
// write has already committed and only ever send an email or write one
// unrelated bookkeeping field. Neither one touches createBookingCheckout,
// bookFreeEvent, or stripeWebhook — the actual booking/payment logic is
// completely untouched by this feature.

// Fires once, the moment a brand-new player finishes onboarding
// (completedOnboarding flips false -> true — the same gate
// WelcomeSplashScreen in src/App.jsx already uses for the in-app
// walkthrough). Guarded by welcomeEmailSentAt, written by this function
// itself *before* attempting the send, so a duplicate/retried trigger can
// never cause a duplicate email — worst case on a Resend failure is a
// missed email, never a double one.
export const sendPlayerWelcomeEmail = onDocumentUpdated(
  { document: "users/{userId}", secrets: [resendApiKey] },
  async (event) => {
    const before = event.data.before.data() || {};
    const after = event.data.after.data() || {};
    if (!(before.completedOnboarding === false && after.completedOnboarding === true)) return;
    if (after.welcomeEmailSentAt) return; // already sent
    if (!after.email) {
      console.warn(`sendPlayerWelcomeEmail: skipping ${event.params.userId} — no email on file.`);
      return;
    }

    // Mark as sent before attempting the send — see comment above.
    await event.data.after.ref.update({ welcomeEmailSentAt: FieldValue.serverTimestamp() });

    const callsign = after.callsign || "Player";

    // Google sign-ins already have emailVerified: true at account creation
    // (Google already vouches for that address) — nothing to ask them to
    // click, so this section is left empty for them. A Resend/Auth hiccup
    // building the link should never block the welcome email itself from
    // going out, hence the broad try/catch rather than letting it throw.
    let verifySectionHtml = "";
    try {
      const authUser = await getAuth().getUser(event.params.userId);
      if (!authUser.emailVerified) {
        // generateEmailVerificationLink is rate-limited by Firebase
        // (TOO_MANY_ATTEMPTS_TRY_LATER when several signups land close
        // together). Retry once after a short pause before giving up, so
        // a burst of signups doesn't silently drop the verify card.
        const linkOpts = { url: "https://airsoftatlas.app/verify-email.html" };
        let verifyLink;
        try {
          verifyLink = await getAuth().generateEmailVerificationLink(after.email, linkOpts);
        } catch (firstErr) {
          console.warn(`sendPlayerWelcomeEmail: verify link attempt 1 failed for ${event.params.userId}, retrying:`, firstErr?.code || firstErr);
          await new Promise((r) => setTimeout(r, 3000));
          verifyLink = await getAuth().generateEmailVerificationLink(after.email, linkOpts);
        }
        verifySectionHtml = fillTemplate(verifyEmailSectionTemplate, { "[VERIFY_LINK]": verifyLink });
      }
    } catch (err) {
      console.error(`sendPlayerWelcomeEmail: couldn't build verify-email section for ${event.params.userId}:`, err);
    }

    const html = fillTemplate(signupWelcomeTemplate, {
      "[PLAYER CALLSIGN]": callsign,
      "[VERIFY_EMAIL_SECTION]": verifySectionHtml,
    });

    try {
      const resend = new Resend(resendApiKey.value());
      const { error } = await resend.emails.send({
        from: ATLAS_EMAIL_FROM,
        to: after.email,
        subject: `Welcome to Atlas, ${callsign} — here's the rundown before your first game`,
        html,
      });
      if (error) {
        console.error(`sendPlayerWelcomeEmail: Resend error for ${event.params.userId}:`, error);
      }
    } catch (err) {
      console.error(`sendPlayerWelcomeEmail: failed for ${event.params.userId}:`, err);
    }
  }
);

// ===========================================================================
// Organizer content in Major booking emails (2026-12-18; scope:
// claude/atlas-major-booking-email-orders-scope.md). The organizer's message
// plus the PDFs for this booking's people (everyone / their team / their
// role), read privately from Storage and attached. A file that can't be
// attached never stops the email: the email says so, and the organizer gets
// a Needs Attention item (orderEmailIssues).
async function majorOrderExtras(db, eventData, booking, { eventId, uid, recipientName = null, reason = "confirmation" }) {
  const be = bookingEmailOf(eventData);
  if (!be) return null;
  const docs = docsForBooking(be, booking);
  const { fit, over } = fitAttachments(docs);
  const attachments = [];
  const attachedNames = [];
  const failed = [...over];
  const bucket = getStorage().bucket();
  for (const d of fit) {
    try {
      const [buf] = await bucket.file(d.path).download();
      attachments.push({ filename: d.filename, content: buf.toString("base64") });
      attachedNames.push(d.filename);
    } catch (err) {
      console.error(`majorOrderExtras: couldn't read ${d.path}:`, err?.message || err);
      failed.push(d);
    }
  }
  const failedNames = failed.map((d) => d.filename);
  if (failedNames.length) {
    await db.collection("orderEmailIssues").add({
      hostOwnerId: eventData.hostOwnerId, eventId, eventTitle: eventData.title || null, uid,
      playerName: recipientName, files: failedNames, reason, dismissed: false, createdAt: new Date(),
    }).catch((err) => console.error("orderEmailIssues:", err?.message || err));
  }
  return { message: be.message, attachments, attachedNames, failedNames, docs, organizerName: eventData.hostName || null };
}

// "Your orders" email: a ticket moved to this player, or their team/role
// changed (2026-12-18). Only when the event has documents for them.
async function sendOrdersEmail(db, eventId, uid, reason) {
  const eventSnap = await db.collection("events").doc(eventId).get();
  const eventData = eventSnap.data();
  if (!eventData || eventData.canceled || eventData.deleted) return;
  const booking = (await db.collection("events").doc(eventId).collection("bookings").doc(uid).get()).data();
  if (!booking) return;
  const user = await getAuth().getUser(uid).catch(() => null);
  if (!user?.email) return;
  const profile = (await db.collection("users").doc(uid).get()).data() || {};
  const firstName = profile.firstName || (booking.callsign || "").split(" ")[0] || null;
  const x = await majorOrderExtras(db, eventData, booking, { eventId, uid, recipientName: booking.callsign || firstName, reason });
  if (!x || x.docs.length === 0) return;
  const owner = (await db.collection("owners").doc(eventData.hostOwnerId).get()).data() || {};
  const org = owner.organizerName || eventData.hostName || "The organizer";
  const m = renderOrdersEmailInner({
    organizerName: org, eventTitle: eventData.title || "your event",
    eventDate: formatEventDateForEmail(eventData.date, eventData.endDate),
    recipientFirstName: firstName, reason, message: "", attachedNames: x.attachedNames, failedNames: x.failedNames,
  });
  const resend = new Resend(resendApiKey.value());
  const { error } = await resend.emails.send({
    from: BOOKING_EMAIL_FROM, to: user.email, subject: m.subject,
    html: guestEmailFrame(org, owner.organizerLogoUrl || eventData.hostLogoUrl || null, m.inner),
    ...(x.attachments.length ? { attachments: x.attachments } : {}),
  });
  if (error) console.error(`sendOrdersEmail ${uid}/${eventId}:`, error);
}

// A person's team or role changed on a Major booking with documents: send
// their new orders. Fires on any write that changes the picks (no tool does
// today; covers a future one and hand edits).
export const sendOrdersOnTeamChange = onDocumentUpdated(
  { document: "events/{eventId}/bookings/{uid}", secrets: [resendApiKey] },
  async (event) => {
    const before = event.data.before.data() || {};
    const after = event.data.after.data() || {};
    if (after.hostOwnerId == null) return; // Majors carry hostOwnerId on the booking
    const db = getFirestore();
    const eventData = (await db.collection("events").doc(event.params.eventId).get()).data();
    const be = bookingEmailOf(eventData);
    if (!be?.docs?.length) return;
    const was = docIdKey(docsForBooking(be, before));
    const now = docsForBooking(be, after);
    if (!now.length || docIdKey(now) === was) return;
    await sendOrdersEmail(db, event.params.eventId, event.params.uid, "teamChange").catch((err) => console.error("sendOrdersOnTeamChange:", err?.message || err));
  }
);

// Fires on every booking, paid or free — bookFreeEvent and stripeWebhook's
// checkout.session.completed handler both write the same doc shape here
// (eventTitle, fieldName, date, endDate, paid, bookedAt — confirmed by
// reading both), so this one trigger covers both flows without touching
// either of them. No idempotency flag needed: a booking doc is created
// exactly once, so this listener fires exactly once per booking.
export const sendBookingConfirmationEmail = onDocumentCreated(
  { document: "users/{userId}/bookings/{eventId}", secrets: [resendApiKey] },
  async (event) => {
    const { userId, eventId } = event.params;
    const booking = event.data.data() || {};
    // Guest checkout (Phase C) sends its own co-branded confirmation.
    if (booking.source === "guest") return;
    // Imported from an organizer's old ticket page (Phase C5): the same
    // co-branded email, with "moved to Atlas" wording and no payment.
    if (booking.source === "import") {
      await sendImportedTicketEmail(getFirestore(), userId, eventId).catch((err) => console.error(`imported ticket email ${userId}/${eventId}:`, err?.message || err));
      return;
    }
    // Moved here by an admin (adminMoveBooking): that sends its own email,
    // without "your payment" copy, since this player didn't pay. On a Major
    // with documents, the new holder also gets their orders (2026-12-18).
    if (booking.movedFrom) {
      await sendOrdersEmail(getFirestore(), eventId, userId, "moved").catch((err) => console.error(`orders email (moved) ${userId}/${eventId}:`, err?.message || err));
      return;
    }
    const db = getFirestore();

    const profileSnap = await db.collection("users").doc(userId).get();
    const profile = profileSnap.data() || {};
    if (!profile.email) {
      console.warn(`sendBookingConfirmationEmail: skipping ${userId}/${eventId} — no email on file.`);
      return;
    }
    const callsign = profile.callsign || "Player";

    // startTime isn't denormalized onto this booking mirror (only
    // date/endDate are) — one extra read here rather than touching
    // bookFreeEvent/stripeWebhook's write path just for this.
    const eventSnap = await db.collection("events").doc(eventId).get();
    const eventData = eventSnap.data() || {};

    // A claimed team ticket (Team Bookings) was paid for by someone else —
    // no "your payment" copy, no amount, no Stripe-receipt note.
    const isTeamTicket = booking.paidByTeamTicket === true;
    const isPaid = booking.paid === true && !isTeamTicket;
    let amountPaidCents = null;
    if (isPaid) {
      // amountPaidCents lives on the event-scoped booking doc, not this
      // user-scoped mirror — see stripeWebhook's checkout.session.completed
      // handler above.
      const eventBookingSnap = await db.collection("events").doc(eventId).collection("bookings").doc(userId).get();
      amountPaidCents = eventBookingSnap.data()?.amountPaidCents ?? null;
    }

    // First-ever booking vs. repeat, decided at send time by querying the
    // player's own booking history — not trusted from anything computed at
    // booking-creation time.
    const priorBookingsSnap = await db.collection("users").doc(userId).collection("bookings").limit(2).get();
    const isFirstBooking = priorBookingsSnap.size <= 1;

    const fieldName = booking.fieldName || eventData.fieldName || "your field";
    const eventTitle = booking.eventTitle || eventData.title || "your event";
    const eventDateTime = [
      formatEventDateForEmail(booking.date || eventData.date, booking.endDate || eventData.endDate),
      formatTimeStrForEmail(eventData.startTime),
    ].filter(Boolean).join(", ");

    // Written in the same transaction as this mirror doc, so it's here by
    // the time this trigger runs. Missing only for a booking created some
    // other way (e.g. a test booking) — then the email just has no code.
    const codeSnap = await db.collection("bookingCodes").doc(bookingCodeDocId(eventId, userId)).get();
    const checkInCode = codeSnap.exists ? codeSnap.data().code : null;
    const soloCodeBlock = renderCheckInCodeBlock({ code: checkInCode, mode: "solo" });

    const commonReplacements = {
      "[CHECKIN_CODE_BLOCK]": soloCodeBlock,
      "[PLAYER CALLSIGN]": callsign,
      "[FIELD NAME]": fieldName,
      "[EVENT NAME]": eventTitle,
      "[EVENT DATE], [START TIME]": eventDateTime,
    };

    let html;
    let subject;
    if (isPartyBooking(booking)) {
      // Guardian booked themselves AND child profile(s) — one email that
      // names everyone covered. Replaces first/repeat for this booking
      // (it carries its own "At the gate" step, so a guardian's first
      // booking still gets onboarding). Solo bookings are untouched.
      ({ html, subject } = renderPartyBookingEmail({
        guardianCallsign: callsign,
        attendees: booking.attendees,
        fieldName,
        eventTitle,
        eventDateTime,
        isPaid,
        amountPaidCents,
        checkInCode,
      }));
    } else if (isFirstBooking && !isTeamTicket) {
      html = fillTemplate(bookingConfirmationFirstTemplate, commonReplacements);
      subject = `You're locked in at ${fieldName}`;
    } else {
      const amountPaidStr = isPaid && typeof amountPaidCents === "number"
        ? `$${(amountPaidCents / 100).toFixed(2)}`
        : null;
      // Per Michael's call: a repeat FREE booking gets adapted copy, not
      // the paid-only wording the drafts started with — no "your payment"
      // claim, no Amount Paid row, no Stripe-receipt note, when nothing
      // was actually charged.
      const introLine = isTeamTicket
        ? `Hey ${escapeHtml(callsign)} &mdash; ${escapeHtml(booking.purchasedByCallsign || "A teammate")} covered your ticket, and your spot is confirmed. Your waiver's signed, nothing else to do before game day.`
        : isPaid
        ? `Hey ${callsign} &mdash; this confirms your payment and your spot. Your waiver's signed, nothing else to do before game day.`
        : `Hey ${callsign} &mdash; this confirms your spot. Your waiver's signed, nothing else to do before game day.`;
      const amountRow = isPaid
        ? `<tr>\n              <td style="padding:6px 0; font-family:Helvetica,Arial,sans-serif; font-size:13px; color:#686C72; width:90px; vertical-align:top;">Amount paid</td>\n              <td style="padding:6px 0; font-family:'Space Grotesk',Helvetica,Arial,sans-serif; font-weight:700; font-size:14px; color:#002C48;">${amountPaidStr}</td>\n            </tr>`
        : "";
      const stripeNote = isPaid
        ? `<p style="margin:12px 0 0; font-size:12px; line-height:1.6; color:#9A9D9F;">\n        A separate receipt for this charge comes from Stripe, our payment processor &mdash; this email is your Atlas booking confirmation.\n      </p>`
        : "";
      html = fillTemplate(bookingConfirmationRepeatTemplate, {
        ...commonReplacements,
        "[INTRO_LINE]": introLine,
        "[AMOUNT_ROW]": amountRow,
        "[STRIPE_NOTE]": stripeNote,
      });
      subject = `You're booked at ${fieldName}`;
    }

    // Packing List (Majors, 2026-11-28): the full list rides along, above
    // the sign-off. Ticking happens only in the app.
    if (eventData.isMajor === true && hasPackingList(eventData)) {
      html = insertPackingBlock(html, renderPackingBlock(eventData.packingList, eventId, {
        title: "Your packing list",
        note: "Every player in your booking needs everything marked required. Tick it off in Atlas as you pack.",
      }));
    }

    // Organizer's message and orders PDFs (Majors, 2026-12-18). The
    // event-scoped booking has the per-person picks (the mirror doesn't).
    let attachments = null;
    if (eventData.isMajor === true && bookingEmailOf(eventData)) {
      const evBooking = (await db.collection("events").doc(eventId).collection("bookings").doc(userId).get()).data() || booking;
      const x = await majorOrderExtras(db, eventData, evBooking, { eventId, uid: userId, recipientName: callsign });
      if (x) {
        html = insertPackingBlock(html, renderOrganizerBlock({ organizerName: x.organizerName, message: x.message, attachedNames: x.attachedNames, failedNames: x.failedNames }));
        if (x.attachments.length) attachments = x.attachments;
      }
    }

    // Written back onto the event-scoped booking doc (events/{eventId}/bookings/{userId}),
    // not this trigger's own users/{userId}/bookings/{eventId} doc -- that's the one the
    // admin portal's useAdminData.js already fetches wholesale for every event, so this
    // needs no new read path there. Admin-SDK write, bypasses firestore.rules entirely, so
    // no rules change needed. Bookings sent before this shipped simply have neither field --
    // the admin UI shows "not tracked" for those, never a false "failed".
    const eventBookingRef = db.collection("events").doc(eventId).collection("bookings").doc(userId);
    try {
      const resend = new Resend(resendApiKey.value());
      const { error } = await resend.emails.send({
        from: BOOKING_EMAIL_FROM,
        to: profile.email,
        subject,
        html,
        ...(attachments ? { attachments } : {}),
      });
      if (error) {
        console.error(`sendBookingConfirmationEmail: Resend error for ${userId}/${eventId}:`, error);
        await eventBookingRef.update({
          confirmationEmailError: String(error.message || error),
          confirmationEmailSentAt: FieldValue.delete(),
        }).catch(() => {});
      } else {
        await eventBookingRef.update({
          confirmationEmailSentAt: FieldValue.serverTimestamp(),
          confirmationEmailError: FieldValue.delete(),
        }).catch(() => {});
      }
    } catch (err) {
      console.error(`sendBookingConfirmationEmail: failed for ${userId}/${eventId}:`, err);
      await eventBookingRef.update({
        confirmationEmailError: String(err.message || err),
        confirmationEmailSentAt: FieldValue.delete(),
      }).catch(() => {});
    }
  }
);

// ===========================================================================
// Field owner welcome email — automatic version of atlas-email-sender/send.mjs
// ===========================================================================
// Fires the moment a field actually gets a real owner — covers all four ways
// fields/{fieldId}.ownerId can go from unset to set (domain-verified instant
// claim and unverified instant claim, both in
// atlas-owners-app/src/hooks/useOwnerFields.js's claimField(); the
// verifyWebsiteClaim Cloud Function above; and manual admin approval in
// atlas-admin-portal) without touching any of those four write paths.
// Reuses the exact same HTML template and PDF attachments send.mjs already
// sends manually — that script stays available for one-off/manual sends
// (e.g. Michael sending it personally while on a call with a new owner);
// this just adds the automatic path alongside it.

const ownerWelcomeTemplate = readFileSync(path.join(__dirname, "assets", "atlas-welcome-email.html"), "utf-8");
const ownerWelcomeAttachments = [
  { filename: "Atlas_Counter_Cheat_Sheet.pdf", path: path.join(__dirname, "assets", "Atlas_Counter_Cheat_Sheet.pdf") },
  { filename: "Atlas_Quick_Fix_Card.pdf", path: path.join(__dirname, "assets", "Atlas_Quick_Fix_Card.pdf") },
].map((a) => ({ filename: a.filename, content: readFileSync(a.path).toString("base64") }));

export const sendFieldOwnerWelcomeEmail = onDocumentUpdated(
  { document: "fields/{fieldId}", secrets: [resendApiKey] },
  async (event) => {
    const { fieldId } = event.params;
    const before = event.data.before.data() || {};
    const after = event.data.after.data() || {};
    // Only a real "no owner yet" -> "now has an owner" transition — never
    // fires on an already-owned field being edited, and (deliberately, see
    // the plan this shipped from) doesn't re-fire on an unclaim-then-reclaim
    // once ownerWelcomeEmailSentAt is set once.
    if (before.ownerId || !after.ownerId) return;
    if (after.ownerWelcomeEmailSentAt) return; // already sent

    // Mark as sent before attempting the send — same reasoning as
    // sendPlayerWelcomeEmail: a redelivered trigger can never double-send.
    await event.data.after.ref.update({ ownerWelcomeEmailSentAt: FieldValue.serverTimestamp() });

    const db = getFirestore();
    const ownerSnap = await db.collection("owners").doc(after.ownerId).get();
    const ownerEmail = ownerSnap.data()?.email;
    if (!ownerEmail) {
      console.warn(`sendFieldOwnerWelcomeEmail: skipping field ${fieldId} — owner ${after.ownerId} has no email on file.`);
      return;
    }

    const fieldName = after.name || "your field";
    const fieldLink = `https://playerapp.airsoftatlas.app/?field=${encodeURIComponent(fieldId)}`;
    const html = fillTemplate(ownerWelcomeTemplate, {
      "[FIELD NAME]": fieldName,
      "[link to your Atlas field page]": fieldLink,
    });

    try {
      const resend = new Resend(resendApiKey.value());
      const { error } = await resend.emails.send({
        from: ATLAS_EMAIL_FROM,
        to: ownerEmail,
        subject: `Welcome to Atlas, ${fieldName} — here's everything you need`,
        html,
        attachments: ownerWelcomeAttachments,
      });
      if (error) {
        console.error(`sendFieldOwnerWelcomeEmail: Resend error for field ${fieldId}:`, error);
      }
    } catch (err) {
      console.error(`sendFieldOwnerWelcomeEmail: failed for field ${fieldId}:`, err);
    }
  }
);

// ── Team officer welcome email ──────────────────────────────────────────
// Fires when a member doc under a team becomes role "officer" — one trigger
// covers both paths that do that: the founder (createTeam writes the
// creator's member doc as officer) and a promotion (an officer approving a
// request, or setMemberRole). Nothing in the team write paths is touched.
// Sent once per person per team: a server-only emailSends doc is created
// atomically (create() fails if it already exists), so a redelivered
// trigger or a demote-then-repromote can never send a second copy. Players
// can't read or write emailSends (no rule matches, so it's default-deny).
// Kill switch: set config/emailAutomation.teamOfficerWelcome = false.
export const sendTeamOfficerWelcomeEmail = onDocumentWritten(
  { document: "teams/{teamId}/members/{uid}", secrets: [resendApiKey] },
  async (event) => {
    const { teamId, uid } = event.params;
    const before = event.data?.before?.exists ? event.data.before.data() : null;
    const after = event.data?.after?.exists ? event.data.after.data() : null;
    if (!after || after.role !== "officer" || before?.role === "officer") return;

    const db = getFirestore();

    const cfg = await db.collection("config").doc("emailAutomation").get();
    if (cfg.exists && cfg.data()?.teamOfficerWelcome === false) {
      console.log(`sendTeamOfficerWelcomeEmail: disabled by config, skipping ${teamId}/${uid}.`);
      return;
    }

    // Mark as sent before attempting the send — a failure costs one missed
    // email, never a repeat one (same reasoning as the other welcome emails).
    try {
      await db.collection("emailSends").doc(`teamOfficerWelcome_${teamId}_${uid}`).create({
        type: "teamOfficerWelcome",
        teamId,
        uid,
        createdAt: FieldValue.serverTimestamp(),
      });
    } catch (err) {
      if (err?.code === 6) return; // ALREADY_EXISTS — this officer was already emailed
      console.error(`sendTeamOfficerWelcomeEmail: couldn't record send for ${teamId}/${uid}:`, err);
      return;
    }

    const [userSnap, teamSnap] = await Promise.all([
      db.collection("users").doc(uid).get(),
      db.collection("teams").doc(teamId).get(),
    ]);
    const toEmail = userSnap.data()?.email;
    if (!toEmail) {
      console.warn(`sendTeamOfficerWelcomeEmail: skipping ${teamId}/${uid} — no email on file.`);
      return;
    }

    const team = teamSnap.data() || {};
    const teamName = team.name || "your team";
    const callsign = after.callsign || userSnap.data()?.callsign || "Operator";
    const isFounder = team.createdBy === uid;
    const safeTeam = escapeHtml(teamName);

    const html = fillTemplate(teamOfficerWelcomeTemplate, {
      "[CALLSIGN]": escapeHtml(callsign),
      "[HEADLINE]": isFounder ? `${safeTeam} is yours to run.` : `You&rsquo;re an officer of ${safeTeam}.`,
      "[INTRO LINE]": isFounder
        ? `You just set up <b>${safeTeam}</b> on Atlas. As an officer, you run it &mdash; here&rsquo;s everything you can set up on your team page, so you can get it working the way your team actually operates.`
        : `You&rsquo;ve been made an officer of <b>${safeTeam}</b> on Atlas, which means you can help run it. Here&rsquo;s everything officers can set up on the team page.`,
    });

    try {
      const resend = new Resend(resendApiKey.value());
      const { error } = await resend.emails.send({
        from: TEAM_EMAIL_FROM,
        to: toEmail,
        subject: isFounder
          ? `${teamName} is yours to run — here's what you can set up`
          : `You're an officer of ${teamName} — here's what you can set up`,
        html,
      });
      if (error) {
        console.error(`sendTeamOfficerWelcomeEmail: Resend error for ${teamId}/${uid}:`, error);
      }
    } catch (err) {
      console.error(`sendTeamOfficerWelcomeEmail: failed for ${teamId}/${uid}:`, err);
    }
  }
);

// ── Event organizer welcome email ───────────────────────────────────────
// Fires the first time an owners/{uid} doc has accountRoles.organizer ===
// true — whether they picked "I organize events" in the one-time role picker
// at signup or flipped it on later under Settings > Account Type. That role
// is self-declared and UX-only (the server never uses it for permissions or
// fees), so this is purely a "you just told us you run events" welcome, and
// it deliberately says nothing about fees (the organizer fee offer and
// terms are still open decisions).
// Needed because sendFieldOwnerWelcomeEmail only fires when a field is
// claimed, so an organizer with no field would otherwise get no welcome at
// all. Sent once per person: a server-only emailSends doc is created
// atomically (create() fails if it already exists), so toggling the role
// off and on, or a redelivered trigger, can never send a second copy.
// Transition-based on purpose: an account that already had the role set
// before this function existed is never emailed retroactively.
// Kill switch: set config/emailAutomation.organizerWelcome = false.
export const sendOrganizerWelcomeEmail = onDocumentWritten(
  { document: "owners/{uid}", secrets: [resendApiKey] },
  async (event) => {
    const { uid } = event.params;
    const before = event.data?.before?.exists ? event.data.before.data() : null;
    const after = event.data?.after?.exists ? event.data.after.data() : null;
    if (!after || after.accountRoles?.organizer !== true || before?.accountRoles?.organizer === true) return;

    const db = getFirestore();

    const cfg = await db.collection("config").doc("emailAutomation").get();
    if (cfg.exists && cfg.data()?.organizerWelcome === false) {
      console.log(`sendOrganizerWelcomeEmail: disabled by config, skipping ${uid}.`);
      return;
    }

    // Mark as sent before attempting the send — a failure costs one missed
    // email, never a repeat one (same reasoning as the other welcome emails).
    try {
      await db.collection("emailSends").doc(`organizerWelcome_${uid}`).create({
        type: "organizerWelcome",
        uid,
        createdAt: FieldValue.serverTimestamp(),
      });
    } catch (err) {
      if (err?.code === 6) return; // ALREADY_EXISTS — this organizer was already emailed
      console.error(`sendOrganizerWelcomeEmail: couldn't record send for ${uid}:`, err);
      return;
    }

    const toEmail = after.email;
    if (!toEmail) {
      console.warn(`sendOrganizerWelcomeEmail: skipping ${uid} — no email on file.`);
      return;
    }

    const html = fillTemplate(organizerWelcomeTemplate, {
      "[NAME]": escapeHtml(after.name || "there"),
      "[APP LINK]": MAJOR_APP_URL,
    });

    try {
      const resend = new Resend(resendApiKey.value());
      const { error } = await resend.emails.send({
        from: ATLAS_EMAIL_FROM,
        to: toEmail,
        subject: "Welcome to Atlas — here's how to get your first event live",
        html,
      });
      if (error) {
        console.error(`sendOrganizerWelcomeEmail: Resend error for ${uid}:`, error);
      }
    } catch (err) {
      console.error(`sendOrganizerWelcomeEmail: failed for ${uid}:`, err);
    }
  }
);

// ===========================================================================
// Over-capacity heads-up for field owners
// ===========================================================================
// maxCapacity is a soft cap: bookings past it are always accepted. This
// emails the owner each time a booking pushes the count further past a cap
// they set, so they can decide what to do. Triggered off the event doc's
// bookedCount (not the booking paths) so paid, free and voucher bookings
// all notify the same way. Delivery is at-least-once, so a rare retry can
// send the same heads-up twice. Resend email for now — there is no push
// notification system yet.
export const notifyOwnerOverCapacity = onDocumentUpdated(
  { document: "events/{eventId}", secrets: [resendApiKey] },
  async (event) => {
    const before = event.data.before.data() || {};
    const after = event.data.after.data() || {};
    const max = after.maxCapacity;
    if (typeof max !== "number" || max <= 0) return;
    const was = before.bookedCount || 0;
    const now = after.bookedCount || 0;
    if (now <= was || now <= max) return;

    const db = getFirestore();
    const ownerId = after.hostOwnerId
      || (after.fieldId ? (await db.collection("fields").doc(after.fieldId).get()).data()?.ownerId : null);
    if (!ownerId) return;
    const ownerEmail = (await db.collection("owners").doc(ownerId).get()).data()?.email;
    if (!ownerEmail) {
      console.warn(`notifyOwnerOverCapacity: skipping event ${event.params.eventId} — owner ${ownerId} has no email on file.`);
      return;
    }

    const over = now - max;
    const title = after.title || "your event";
    try {
      const resend = new Resend(resendApiKey.value());
      const { error } = await resend.emails.send({
        from: ATLAS_EMAIL_FROM,
        to: ownerEmail,
        subject: `${title}: ${now} booked, ${over} over your cap of ${max}`,
        html: `<p>Heads up &mdash; <strong>${title}</strong> now has <strong>${now}</strong> people booked against your capacity of <strong>${max}</strong> (${over} over).</p>` +
          `<p>Atlas keeps accepting bookings past your cap and shows players a note to contact you about additional spots. If you can't take more, reach out to the players and we can help make it right.</p>`,
      });
      if (error) {
        console.error(`notifyOwnerOverCapacity: Resend error for event ${event.params.eventId}:`, error);
      }
    } catch (err) {
      console.error(`notifyOwnerOverCapacity: failed for event ${event.params.eventId}:`, err);
    }
  }
);

// ===========================================================================
// Admin portal: live Resend email stats (Email & signup insights page)
// ===========================================================================
// Resend-only data -- email volume by day/type and delivery outcome
// (delivered/opened/clicked/bounced/complained/suppressed). Has to run
// server-side: listing emails needs a full-access Resend key, which must never
// reach the browser. The account-to-booking conversion funnel shown
// alongside this on the same admin-portal page is computed entirely from
// data the admin portal already has from Firestore (see summarize() in
// atlas-admin-portal's useAdminData.js) -- this function has nothing to do
// with that half, and does no Firestore reads at all.
//
// Admin-gated the same way isAdmin() does it in firestore.rules (same
// hardcoded uid, also ATLAS_OWNER_UID in the admin portal's firebase.js) --
// this is the first Cloud Function the admin portal has ever called, so
// there's no Firestore rule to lean on for authorization; the check has to
// live here instead.
const ADMIN_UID = "lg4HMLTJvsPfSEN1pvNhMV4fbct1";

// Collapses every email subject into the same 5 buckets already shown in
// the one-off dashboard this replaces (docs/Atlas_Signup_Email_Insights.html)
// -- "Booking confirmation (first)" and "(repeat / party)" merge into one
// bucket here, and "Field owner welcome" plus the catch-all "Personal
// outreach" both land in "Field & outreach", matching what Michael already
// saw and approved.
function categorizeEmailSubject(subject) {
  const s = subject || "";
  if (/test|forwarding|\[TEST\]|\[Test copy\]/i.test(s)) return "Internal tests";
  if (/here's the rundown before your first game/i.test(s)) return "Player welcome";
  if (/locked in at|are booked at|you're booked at|thanks for booking/i.test(s)) return "Booking confirmation";
  if (/yours to run|you're an officer/i.test(s)) return "Team officer";
  return "Field & outreach";
}

const EMAIL_INSIGHTS_SERIES = ["Player welcome", "Booking confirmation", "Team officer", "Field & outreach", "Internal tests"];

export const getEmailInsights = onCall(
  { invoker: "public", secrets: [resendContactsKey] },
  async (request) => {
    if (request.auth?.uid !== ADMIN_UID) {
      throw new HttpsError("permission-denied", "Admin only.");
    }

    // Fixed 2026-12-16: this used resend.emails.list(), which the pinned
    // resend SDK (4.8.0) doesn't have, so every call threw before reaching
    // Resend. It also used RESEND_API_KEY, which is sending-only and gets a
    // 401 on any read. Now calls the REST endpoint directly with the
    // full-access key (same fetch shape as yirUnsubscribedEmails), and
    // surfaces Resend's own error instead of silently returning zeros.
    const apiKey = resendContactsKey.value();
    let all = [];
    let after;
    // ~20 pages of headroom (2,000 emails).
    for (let i = 0; i < 20; i++) {
      const qs = new URLSearchParams({ limit: "100", ...(after ? { after } : {}) });
      const res = await fetch(`https://api.resend.com/emails?${qs}`, { headers: { Authorization: `Bearer ${apiKey}` } });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        console.error("getEmailInsights: Resend list failed", res.status, body);
        throw new HttpsError("unavailable", `Resend returned ${res.status}: ${body.message || res.statusText}`);
      }
      const rows = body.data || [];
      all.push(...rows);
      if (!body.has_more || !rows.length) break;
      after = rows[rows.length - 1].id;
    }

    // Detroit-time day bucket, matching every other Detroit-time
    // formatting already used across this codebase for player-facing
    // dates (see formatEventDateForEmail and friends above).
    const dayKey = (iso) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Detroit" });

    const emailByType = {};
    const emailStatus = {};
    const emailByDay = {};
    for (const e of all) {
      const type = categorizeEmailSubject(e.subject);
      const day = dayKey(e.created_at);
      emailByType[type] = (emailByType[type] || 0) + 1;
      // last_event is whatever Resend's own lifecycle name is --
      // delivered/opened/clicked/bounced/complained -- shown as-is rather
      // than re-mapped, so a new status Resend adds later still shows up
      // instead of silently vanishing into an "unknown" bucket.
      const status = e.last_event || "unknown";
      emailStatus[status] = (emailStatus[status] || 0) + 1;
      (emailByDay[day] ||= {})[type] = ((emailByDay[day] || {})[type] || 0) + 1;
    }

    const emailByTypeOut = Object.fromEntries(EMAIL_INSIGHTS_SERIES.map((t) => [t, emailByType[t] || 0]));
    const emailDaily = Object.keys(emailByDay).sort().map((d) => ({
      d,
      ...Object.fromEntries(EMAIL_INSIGHTS_SERIES.map((t) => [t, emailByDay[d][t] || 0])),
    }));

    return {
      emailTotal: all.length,
      emailByType: emailByTypeOut,
      emailStatus,
      emailDaily,
      emailSeries: EMAIL_INSIGHTS_SERIES,
      fetchedAt: new Date().toISOString(),
    };
  }
);


// ===========================================================================
// Post-event feedback (2026-10-21). All logic lives in feedback.js so the
// dry-run script (scripts/feedback-dry-run.mjs) runs the exact same code;
// these are thin wrappers that supply Firestore + Resend.
// ===========================================================================
function feedbackSender() {
  const resend = new Resend(resendApiKey.value());
  return async ({ to, subject, html }) => {
    const { error } = await resend.emails.send({
      from: feedback.FEEDBACK_EMAIL_FROM,
      replyTo: feedback.FEEDBACK_ALERT_TO,
      to, subject, html,
    });
    if (error) throw new Error(error.message || String(error));
  };
}

// The day after an event's last day, 6pm Detroit time (~24h after a
// typical Saturday event ends): one email per checked-in booking, plus one
// to the host owner. Idempotent per recipient via eventFeedbackRequests.
export const sendEventFeedbackRequests = onSchedule(
  { schedule: "0 18 * * *", timeZone: "America/Detroit", secrets: [resendApiKey], timeoutSeconds: 540 },
  async () => {
    const db = getFirestore();
    const reports = await feedback.runFeedbackSends(db, { dryRun: false, sendEmail: feedbackSender() });
    for (const r of reports) {
      console.log(`feedback ${r.eventId}: ${r.skipped || r.recipients.map((x) => `${x.role}:${x.status}`).join(", ")}`);
    }
  }
);

// 9am Detroit: summary of events whose requests went out yesterday, plus a
// weekly roll-up on Mondays. Sends nothing when there's nothing to report.
export const sendFeedbackDigest = onSchedule(
  { schedule: "0 9 * * *", timeZone: "America/Detroit", secrets: [resendApiKey] },
  async () => {
    const db = getFirestore();
    const digest = await feedback.buildDigest(db);
    if (!digest) return;
    await feedbackSender()({ to: feedback.FEEDBACK_ALERT_TO, ...digest });
  }
);

// Empty-team cleanup (2026-11-23). Public (no sign-in), same as feedback:
// the token from the email is the credential. Logic lives in emptyTeam.js.
export const getEmptyTeamOffer = onCall({ invoker: "public" }, async (request) => {
  const ctx = await emptyTeam.getContext(getFirestore(), request.data?.token);
  if (!ctx) throw new HttpsError("not-found", "This link isn't valid.");
  return ctx;
});

export const resolveEmptyTeam = onCall({ invoker: "public" }, async (request) => {
  try {
    return await emptyTeam.resolve(getFirestore(), getStorage(), request.data?.token, request.data?.action);
  } catch (err) {
    if (err instanceof emptyTeam.EmptyTeamError) throw new HttpsError(err.code, err.message);
    console.error("resolveEmptyTeam:", err);
    throw new HttpsError("internal", "Something went wrong. Reply to the email and we'll sort it out.");
  }
});

// Public (no sign-in): the feedback page trades its link token for the
// event context. The token itself is the credential.
export const getFeedbackContext = onCall({ invoker: "public" }, async (request) => {
  const ctx = await feedback.getContextForToken(getFirestore(), request.data?.token);
  if (!ctx) throw new HttpsError("not-found", "This feedback link isn't valid.");
  return ctx;
});

export const submitEventFeedback = onCall(
  { invoker: "public", secrets: [resendApiKey] },
  async (request) => {
    const db = getFirestore();
    let result;
    try {
      result = await feedback.submitForToken(db, request.data?.token, request.data || {});
    } catch (err) {
      if (err.message === "bad-token") throw new HttpsError("not-found", "This feedback link isn't valid.");
      if (err.message === "rating-required" || err.message === "rating-invalid") throw new HttpsError("invalid-argument", "Please pick a star rating.");
      throw err;
    }
    if (result.lowAlert) {
      try {
        const d = result.doc;
        const reqDoc = (await db.collection("eventFeedbackRequests").doc(d.eventId).get()).data() || {};
        const meta = { fieldName: reqDoc.fieldName || "", eventTitle: reqDoc.eventTitle || d.eventId, eventDate: reqDoc.eventDate || "" };
        const callsign = d.role === "player" ? (await db.collection("users").doc(d.uid).get()).data()?.callsign || "" : "";
        await feedbackSender()({ to: feedback.FEEDBACK_ALERT_TO, ...feedback.renderLowRatingAlert({ doc: d, callsign, meta }) });
        await result.ref.update({ lowAlertSentAt: new Date() });
      } catch (err) {
        console.error("submitEventFeedback: low-rating alert failed:", err);
      }
    }
    return { ok: true };
  }
);

// Owner app, Settings > Feedback: their fields' player ratings and field
// comments, with no names or ids attached.
export const getOwnerFeedback = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  return { events: await feedback.getOwnerFeedback(getFirestore(), request.auth.uid) };
});

// Admin portal #feedback: everything, with callsigns.
export const getAdminFeedback = onCall({ invoker: "public" }, async (request) => {
  if (request.auth?.uid !== ADMIN_UID) throw new HttpsError("permission-denied", "Admin only.");
  return { events: await feedback.getAdminFeedback(getFirestore()) };
});

// --- Admin: move a booking to another account (2026-12-07) -----------------
// See moveBooking.js. Admin portal > Bookings. confirm:false only previews
// (who has it, who gets it, what blocks it); confirm:true moves it.
// Same "set password" link sendPasswordReset builds, for accounts created
// here.
async function atlasPasswordLink(email, app = "player") {
  const firebaseLink = await getAuth().generatePasswordResetLink(email, { url: PW_RESET_CONTINUE[app] });
  const oobCode = new URL(firebaseLink).searchParams.get("oobCode");
  if (!oobCode) throw new Error("no oobCode in generated link");
  const u = new URL(PW_RESET_PAGE);
  u.searchParams.set("mode", "resetPassword");
  u.searchParams.set("oobCode", oobCode);
  u.searchParams.set("continueUrl", PW_RESET_CONTINUE[app]);
  return u.toString();
}

// Move a ticket to another email. Admin (admin portal > Bookings) or, since
// 2026-12-08, a verified organizer on their own event (Atlas Major roster).
// Scope: claude/atlas-organizer-move-ticket-scope.md.
export const adminMoveBooking = onCall({ invoker: "public", secrets: [resendApiKey] }, async (request) => {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in first.");
  const callerUid = request.auth.uid;
  const eventId = String(request.data?.eventId || "").trim();
  const fromUid = String(request.data?.fromUid || "").trim();
  const toEmail = normalizeMoveEmail(request.data?.toEmail);
  const newName = String(request.data?.name || "").trim().slice(0, 60);
  const reason = String(request.data?.reason || "").trim().slice(0, 300);
  const confirm = request.data?.confirm === true;
  if (!eventId || !fromUid) throw new HttpsError("invalid-argument", "Pick an event and a booking.");
  if (!toEmail) throw new HttpsError("invalid-argument", "That doesn't look like a valid email address.");

  const db = getFirestore();
  const auth = getAuth();
  const eventRef = db.collection("events").doc(eventId);
  const fromBookingRef = eventRef.collection("bookings").doc(fromUid);
  const [eventSnap, bookingSnap] = await Promise.all([eventRef.get(), fromBookingRef.get()]);
  if (!eventSnap.exists) throw new HttpsError("not-found", "That event doesn't exist.");
  const eventData = eventSnap.data();
  const booking = bookingSnap.exists ? bookingSnap.data() : null;
  // Who may move: the admin, or this event's verified organizer. The flag is
  // read from the organizer's own owners doc, never from the event or client.
  const callerOwnerSnap = callerUid === ADMIN_UID ? null : await db.collection("owners").doc(callerUid).get();
  const access = moveAccess({ callerUid, adminUid: ADMIN_UID, eventData, ownerData: callerOwnerSnap?.exists ? callerOwnerSnap.data() : null });
  if (!access.ok) throw new HttpsError("permission-denied", access.reason);
  const isOrganizer = access.role === "organizer";
  if (isOrganizer && !reason) throw new HttpsError("invalid-argument", "Add a reason for the move.");
  const organizerName = isOrganizer ? (eventData.hostName || callerOwnerSnap.data()?.organizerName || null) : null;
  const moveCounterRef = isOrganizer ? db.collection("organizerMoveCounts").doc(callerUid) : null;
  const today = new Date().toISOString().slice(0, 10);

  let fromUser = null;
  try { fromUser = await auth.getUser(fromUid); } catch { fromUser = null; }
  let toUser = null;
  try {
    toUser = await auth.getUserByEmail(toEmail);
  } catch (err) {
    if (err?.code !== "auth/user-not-found") {
      console.error("adminMoveBooking: getUserByEmail failed:", err);
      throw new HttpsError("unavailable", "Couldn't look up that email. Try again.");
    }
  }
  const toUid = toUser?.uid || null;
  const [fromProfileSnap, toProfileSnap, toBookingSnap] = await Promise.all([
    db.collection("users").doc(fromUid).get(),
    toUid ? db.collection("users").doc(toUid).get() : Promise.resolve(null),
    toUid ? eventRef.collection("bookings").doc(toUid).get() : Promise.resolve(null),
  ]);
  const toProfile = toProfileSnap?.exists ? toProfileSnap.data() : null;
  const plan = planBookingMove({ booking, fromUid, toUid, toAlreadyBooked: !!toBookingSnap?.exists, fromEmail: fromUser?.email || null, toEmail });
  const teamRole = (booking?.selections || []).map((s) => s.choiceLabel).filter(Boolean).join(" / ") || booking?.selectedChoiceLabel || null;

  const preview = {
    event: { id: eventId, title: eventData.title || null, date: eventData.date || null },
    booking: booking ? {
      callsign: booking.callsign || null,
      paid: booking.paid === true,
      paidExternally: booking.paidExternally === true,
      amountPaidCents: booking.amountPaidCents ?? null,
      teamRole,
    } : null,
    from: { uid: fromUid, email: fromUser?.email || null, callsign: fromProfileSnap.data()?.callsign || booking?.callsign || null },
    to: { email: toEmail, exists: !!toUid, uid: toUid, callsign: toProfile?.callsign || null },
    blockers: plan.blockers,
    warnings: plan.warnings,
  };
  if (!confirm) return { ok: true, preview };
  if (plan.blockers.length) throw new HttpsError("failed-precondition", plan.blockers[0]);

  let targetUid = toUid;
  let createdAccount = false;
  if (!targetUid) {
    try {
      const u = await auth.createUser({ email: toEmail, emailVerified: false, ...(newName ? { displayName: newName } : {}) });
      targetUid = u.uid;
      createdAccount = true;
    } catch (err) {
      console.error("adminMoveBooking: createUser failed:", err);
      throw new HttpsError("unavailable", "Couldn't create an account for that email.");
    }
  }
  const callsign = toProfile?.callsign || newName.split(" ")[0] || "Player";
  const now = new Date();
  const fromMirrorRef = db.collection("users").doc(fromUid).collection("bookings").doc(eventId);
  const toBookingRef = eventRef.collection("bookings").doc(targetUid);
  const toMirrorRef = db.collection("users").doc(targetUid).collection("bookings").doc(eventId);

  let code;
  try {
    code = await db.runTransaction(async (t) => {
      const fromRegRef = db.collection("events").doc(eventId).collection("registrations").doc(`${fromUid}_self`);
      const [b, m, tb, mc, fromReg] = await Promise.all([t.get(fromBookingRef), t.get(fromMirrorRef), t.get(toBookingRef), moveCounterRef ? t.get(moveCounterRef) : Promise.resolve(null), t.get(fromRegRef)]);
      const again = planBookingMove({ booking: b.exists ? b.data() : null, fromUid, toUid: targetUid, toAlreadyBooked: tb.exists });
      if (again.blockers.length) throw new HttpsError("failed-precondition", again.blockers[0]);
      let counterNext = null;
      if (moveCounterRef) {
        const n = nextMoveCount(mc?.exists ? mc.data() : null, today);
        if (!n.ok) throw new HttpsError("resource-exhausted", "You've reached today's limit for moving tickets. Try again tomorrow, or contact Atlas.");
        counterNext = n.next;
      }
      const newCode = await reserveBookingCode(t, db, eventId);
      const bd = b.data();
      const mirror = m.exists ? m.data() : {
        eventId,
        fieldId: eventData.fieldId ?? null,
        ...(eventData.hostOwnerId ? { hostOwnerId: eventData.hostOwnerId } : {}),
        eventTitle: eventData.title || null,
        fieldName: eventData.fieldName || null,
        date: eventData.date || null,
        endDate: eventData.endDate || null,
        bookedAt: bd.bookedAt || now,
        paid: bd.paid === true,
      };
      t.set(toBookingRef, buildMovedBooking(bd, { toUid: targetUid, callsign, avatarUrl: toProfile?.avatarUrl || null, teamId: toProfile?.teamId || null, fromUid, movedAt: now }));
      t.set(toMirrorRef, buildMovedMirror(mirror, { fromUid, movedAt: now }));
      t.delete(fromBookingRef);
      if (m.exists) t.delete(fromMirrorRef);
      // Registration answers (Phase B) travel with the ticket.
      if (fromReg.exists) {
        t.set(db.collection("events").doc(eventId).collection("registrations").doc(`${targetUid}_self`), { ...fromReg.data(), uid: targetUid, movedFrom: { uid: fromUid, at: now } });
        t.delete(fromRegRef);
      }
      t.delete(db.collection("bookingCodes").doc(bookingCodeDocId(eventId, fromUid)));
      writeBookingCode(t, db, { code: newCode, eventId, uid: targetUid, fieldId: eventData.fieldId ?? null, hostOwnerId: eventData.hostOwnerId || null, now });
      t.set(db.collection("movedBookings").doc(movedBookingId(eventId, fromUid)), {
        eventId, fromUid, toUid: targetUid, toEmail,
        stripeCheckoutSessionId: bd.stripeCheckoutSessionId || null,
        movedAt: now, movedBy: request.auth.uid, reason: reason || null,
      });
      t.set(db.collection("adminActions").doc(), {
        type: "moveBooking", eventId, fromUid, fromEmail: fromUser?.email || null,
        toUid: targetUid, toEmail, createdAccount, reason: reason || null,
        by: request.auth.uid, role: access.role, at: now,
      });
      if (moveCounterRef) t.set(moveCounterRef, counterNext);
      return newCode;
    });
  } catch (err) {
    if (createdAccount) console.warn(`adminMoveBooking: move failed after creating account ${targetUid} for ${toEmail}; the empty account is left in place.`);
    if (err instanceof HttpsError) throw err;
    console.error("adminMoveBooking: transaction failed:", err);
    throw new HttpsError("unavailable", "The move didn't go through. Nothing was changed.");
  }

  // Emails. A failure here doesn't undo the move; it's reported back.
  const emails = { to: "skipped", from: "skipped" };
  const resend = new Resend(resendApiKey.value());
  let passwordLink = null;
  if (createdAccount) {
    try { passwordLink = await atlasPasswordLink(toEmail); } catch (err) { console.error("adminMoveBooking: password link failed:", err); }
  }
  const eventTitle = eventData.title || "your event";
  try {
    const m = renderMovedToEmail({ eventTitle, eventDate: formatEventDateForEmail(eventData.date, eventData.endDate), teamRole, code, passwordLink });
    const { error } = await resend.emails.send({ from: BOOKING_EMAIL_FROM, to: toEmail, subject: m.subject, html: m.html });
    emails.to = error ? "failed" : "sent";
    if (error) console.error("adminMoveBooking: new-owner email failed:", error);
  } catch (err) { emails.to = "failed"; console.error("adminMoveBooking: new-owner email failed:", err); }
  if (fromUser?.email) {
    try {
      const m = renderMovedFromEmail({ eventTitle, toEmailMasked: maskMoveEmail(toEmail), organizerName });
      const { error } = await resend.emails.send({ from: ATLAS_EMAIL_FROM, to: fromUser.email, subject: m.subject, html: m.html });
      emails.from = error ? "failed" : "sent";
      if (error) console.error("adminMoveBooking: previous-holder email failed:", error);
    } catch (err) { emails.from = "failed"; console.error("adminMoveBooking: previous-holder email failed:", err); }
  }
  console.log(`adminMoveBooking (${access.role} ${callerUid}): ${eventId} ${fromUid} -> ${targetUid} (${toEmail})${createdAccount ? " [new account]" : ""}`);
  return { ok: true, toUid: targetUid, createdAccount, passwordLinkSent: !!passwordLink, emails };
});

// --- Verified organizers (2026-12-08) ------------------------------------------
// Admin-only. Sets owners/{uid}.organizerVerified (+ when / by whom). Clients
// can never write these keys (firestore.rules). Minimal version: the flag
// unlocks organizer ticket moves; the badge, "Major" label gating and copying
// hostVerified onto events come later (organizer verification scope).
export const adminSetOrganizerVerified = onCall({ invoker: "public" }, async (request) => {
  if (request.auth?.uid !== ADMIN_UID) throw new HttpsError("permission-denied", "Admin only.");
  const uid = String(request.data?.uid || "").trim();
  const verified = request.data?.verified === true;
  if (!uid) throw new HttpsError("invalid-argument", "Pick an organizer.");
  const db = getFirestore();
  const ref = db.collection("owners").doc(uid);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "That organizer account doesn't exist.");
  const now = new Date();
  await ref.update(verified
    ? { organizerVerified: true, organizerVerifiedAt: now, organizerVerifiedBy: request.auth.uid }
    : { organizerVerified: false, organizerVerifiedAt: null, organizerVerifiedBy: null });
  await db.collection("adminActions").add({ type: verified ? "verifyOrganizer" : "unverifyOrganizer", uid, by: request.auth.uid, at: now });
  console.log(`adminSetOrganizerVerified: ${uid} -> ${verified}`);
  return { ok: true, verified, at: verified ? now.toISOString() : null };
});

// Organizer handles cancellations itself (2026-12-18, RealSim): canceling an
// event issues no vouchers (cancelEventWithVouchers). Admin only.
export const adminSetNoCancelVouchers = onCall({ invoker: "public" }, async (request) => {
  if (request.auth?.uid !== ADMIN_UID) throw new HttpsError("permission-denied", "Admin only.");
  const uid = String(request.data?.uid || "").trim();
  const on = request.data?.on === true;
  if (!uid) throw new HttpsError("invalid-argument", "Pick an organizer.");
  const db = getFirestore();
  const ref = db.collection("owners").doc(uid);
  if (!(await ref.get()).exists) throw new HttpsError("not-found", "That organizer account doesn't exist.");
  const now = new Date();
  await ref.update({ noCancelVouchers: on });
  await db.collection("adminActions").add({ type: on ? "noCancelVouchersOn" : "noCancelVouchersOff", uid, by: request.auth.uid, at: now });
  return { ok: true, on };
});

// --- Owner / organizer deactivate, reactivate, delete (2026-12-13) ------------
// Admin-only, called from the admin portal's Owners section. Privacy section 5
// of the owner and organizer policies sends deactivation requests to support.
// - Deactivate: stamps owners/{uid}.deactivatedAt, disables the sign-in (one
//   login for every Atlas app, so a player account on the same email is
//   blocked too) and stops new bookings (ownerBookingsLive and the checkout
//   checks). Refused while the account has upcoming events.
// - Reactivate: undoes all of that.
// - Delete: unclaims their fields (same as the Field Owner app's Delete
//   Account), deletes owners/{uid} and everything under it, then deletes the
//   sign-in, unless the same login also has a player account, which is kept
//   and signed back in. Needs the account's email typed back. Booking,
//   payment and waiver records stay, as the policy says.
async function ownerUpcomingEvents(db, uid) {
  const fieldIds = (await db.collection("fields").where("ownerId", "==", uid).get()).docs.map((d) => d.id);
  const snaps = [await db.collection("events").where("hostOwnerId", "==", uid).get()];
  for (let i = 0; i < fieldIds.length; i += 30) {
    snaps.push(await db.collection("events").where("fieldId", "in", fieldIds.slice(i, i + 30)).get());
  }
  const seen = new Map();
  snaps.forEach((s) => s.docs.forEach((d) => seen.set(d.id, { id: d.id, ...d.data() })));
  return ownerAccounts.upcomingLiveEvents([...seen.values()], ownerAccounts.detroitToday());
}
async function adminOwnerTarget(request) {
  if (request.auth?.uid !== ADMIN_UID) throw new HttpsError("permission-denied", "Admin only.");
  const uid = String(request.data?.uid || "").trim();
  if (!uid) throw new HttpsError("invalid-argument", "Pick an account.");
  if (uid === ADMIN_UID) throw new HttpsError("failed-precondition", "That's your own admin account.");
  const db = getFirestore();
  const ref = db.collection("owners").doc(uid);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "That owner account doesn't exist.");
  return { db, uid, ref, owner: snap.data() || {} };
}
async function refuseIfUpcoming(db, uid, verb) {
  const upcoming = await ownerUpcomingEvents(db, uid);
  if (upcoming.length > 0) {
    const n = upcoming.length;
    throw new HttpsError("failed-precondition", `They have ${n} upcoming event${n === 1 ? "" : "s"}. Cancel ${n === 1 ? "it" : "them"} first (that issues vouchers to anyone who paid), then ${verb}.`, { upcoming: upcoming.map((e) => ({ id: e.id, title: e.title || "", date: e.date || "" })) });
  }
}

export const adminDeactivateOwner = onCall({ invoker: "public" }, async (request) => {
  const { db, uid, ref, owner } = await adminOwnerTarget(request);
  if (owner.deactivatedAt) return { ok: true, already: true };
  await refuseIfUpcoming(db, uid, "deactivate");
  const now = new Date();
  await ref.update({ deactivatedAt: now, deactivatedBy: request.auth.uid });
  try {
    await getAuth().updateUser(uid, { disabled: true });
    await getAuth().revokeRefreshTokens(uid);
  } catch (err) {
    if (err?.code !== "auth/user-not-found") {
      await ref.update({ deactivatedAt: null, deactivatedBy: null });
      throw new HttpsError("internal", "Couldn't turn off their sign-in, so nothing changed. Try again.");
    }
  }
  await db.collection("adminActions").add({ type: "deactivateOwner", uid, by: request.auth.uid, at: now });
  console.log(`adminDeactivateOwner: ${uid}`);
  return { ok: true, at: now.toISOString() };
});

export const adminReactivateOwner = onCall({ invoker: "public" }, async (request) => {
  const { db, uid, ref } = await adminOwnerTarget(request);
  try {
    await getAuth().updateUser(uid, { disabled: false });
  } catch (err) {
    if (err?.code !== "auth/user-not-found") throw new HttpsError("internal", "Couldn't turn their sign-in back on. Try again.");
  }
  await ref.update({ deactivatedAt: null, deactivatedBy: null });
  const now = new Date();
  await db.collection("adminActions").add({ type: "reactivateOwner", uid, by: request.auth.uid, at: now });
  console.log(`adminReactivateOwner: ${uid}`);
  return { ok: true };
});

export const adminDeleteOwner = onCall({ invoker: "public", timeoutSeconds: 300 }, async (request) => {
  const { db, uid, ref, owner } = await adminOwnerTarget(request);
  let authEmail = null;
  try { authEmail = (await getAuth().getUser(uid)).email || null; } catch { /* sign-in already gone */ }
  const email = owner.email || authEmail;
  if (!email) throw new HttpsError("failed-precondition", "This account has no email on file, so it can't be confirmed here. Delete it in the Firebase console instead.");
  if (!ownerAccounts.emailsMatch(request.data?.confirmEmail, email)) {
    throw new HttpsError("invalid-argument", "The email you typed doesn't match this account.");
  }
  await refuseIfUpcoming(db, uid, "delete the account");

  const fields = await db.collection("fields").where("ownerId", "==", uid).get();
  await commitInChunks(db, fields.docs.map((d) => (b) => b.update(d.ref, ownerAccounts.FIELD_UNCLAIM)));
  await db.recursiveDelete(ref);

  const hasPlayer = (await db.collection("users").doc(uid).get()).exists;
  let signIn = "deleted";
  try {
    if (hasPlayer) {
      await getAuth().updateUser(uid, { disabled: false });
      signIn = "kept_for_player";
    } else {
      await getAuth().deleteUser(uid);
    }
  } catch (err) {
    if (err?.code === "auth/user-not-found") signIn = "already_gone";
    else signIn = "failed";
  }
  const now = new Date();
  await db.collection("adminActions").add({ type: "deleteOwner", uid, by: request.auth.uid, at: now, fieldsReleased: fields.size, signIn });
  console.log(`adminDeleteOwner: ${uid} fields=${fields.size} signIn=${signIn}`);
  return { ok: true, fieldsReleased: fields.size, signIn };
});

// --- Check-in by code (owner app, Manual Check-In) ----------------------------
// The field owner types the code a player (or a dropped-off child) gives at
// the gate. confirm:false only looks it up and returns the party so the owner
// can see who it is; confirm:true checks the booking in (method "code").
// Only the event's own owner (Major host, or the field's owner) can call this,
// and only for their event, so codes can't be guessed at scale.
export const checkInByCode = onCall({ invoker: "public" }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  const callerUid = request.auth.uid;
  const eventId = request.data?.eventId;
  if (typeof eventId !== "string" || !eventId) throw new HttpsError("invalid-argument", "Missing eventId.");
  const code = normalizeBookingCode(request.data?.code);
  if (!code) return { ok: false, reason: "bad-format" };

  const db = getFirestore();
  const eventRef = db.collection("events").doc(eventId);
  const eventSnap = await eventRef.get();
  if (!eventSnap.exists) throw new HttpsError("not-found", "Event not found.");
  const eventData = eventSnap.data();
  const { ownerId } = await resolveEventHost(db, eventData);
  // Who may check in (staff controls, 2026-11-29): the event's own owner
  // (unless the venue checks in), the linked venue's owner (when it checks
  // in), or a crew member assigned to this event with the Check-in job, on
  // the event's day. Same rules as firestore.rules canStaffAs/venueCanCheckIn.
  if (ownerId === callerUid && !organizerChecksIn(eventData)) {
    throw new HttpsError("permission-denied", "The venue checks players in at this event.");
  }
  let allowed = !!ownerId && ownerId === callerUid;
  if (!allowed && venueChecksIn(eventData)) {
    const venueSnap = await db.collection("fields").doc(eventData.venueFieldId).get();
    allowed = venueSnap.data()?.ownerId === callerUid;
  }
  if (!allowed) {
    const access = await staffAccessFor(db, eventId, eventData, callerUid, "checkIn");
    if (!access.ok) {
      if (access.reason === "closed") throw new HttpsError("failed-precondition", "Staff check-in only works on the event day.");
      throw new HttpsError("permission-denied", "You don't run this event.");
    }
  }

  const indexSnap = await db.collection("bookingCodeIndex").doc(bookingCodeIndexId(eventId, code)).get();
  if (!indexSnap.exists) return { ok: false, reason: "no-match" };
  const uid = indexSnap.data().uid;
  // The current code for this player's booking — an old code left behind by
  // a cancel + rebook no longer matches and is rejected.
  const [codeSnap, bookingSnap] = await Promise.all([
    db.collection("bookingCodes").doc(bookingCodeDocId(eventId, uid)).get(),
    eventRef.collection("bookings").doc(uid).get(),
  ]);
  if (!codeSnap.exists || codeSnap.data().code !== code || !bookingSnap.exists) return { ok: false, reason: "no-match" };
  const b = bookingSnap.data();
  const hasChildren = (b.attendeeCount || 1) > 1 || b.guardianPlaying === false;
  const needVenue = hasVenueWaiver(eventData);
  const [detailsSnap, sigSnap, venueSnap] = await Promise.all([
    hasChildren ? bookingSnap.ref.collection("attendeeDetails").get() : Promise.resolve(null),
    db.collection("waiverSignatures").doc(`${uid}_${eventId}`).get(),
    needVenue ? db.collection("waiverSignatures").doc(venueSigId(uid, eventId)).get() : Promise.resolve(null),
  ]);
  const attendees = detailsSnap ? detailsSnap.docs.map((d) => {
    const a = d.data();
    return {
      id: d.id, fullName: a.fullName || "", callsign: a.callsign || "", avatarUrl: a.avatarUrl || null, waiverSignatureId: a.waiverSignatureId || null,
      guardianName: a.guardianName || "", guardianPhone: a.guardianPhone || "", guardianPlaying: a.guardianPlaying !== false,
      needsGuardianOnSite: a.needsGuardianOnSite === true, fullFaceRequired: a.fullFaceRequired === true,
      venueWaiverSigned: needVenue ? !!a.venueWaiverSignatureId : null,
    };
  }) : [];
  const result = {
    uid,
    callsign: b.callsign || "Player",
    signedName: sigSnap.exists ? sigSnap.data().signedName || "" : "",
    waiverSigned: eventData.waiver ? sigSnap.exists : null,
    venueWaiverSigned: needVenue ? (venueSnap.exists && venueSnap.data()?.waiverKind === "venue") : null,
    paid: b.paid === true,
    attendees,
    guardianPlaying: b.guardianPlaying !== false,
  };
  if (b.checkedIn) return { ...result, ok: false, reason: "already-checked-in" };
  if (request.data?.confirm !== true) return { ...result, ok: true, preview: true };

  const now = new Date();
  const fields = { checkedIn: true, checkedInAt: now, checkInMethod: "code", checkedInBy: callerUid };
  // update, never set/merge on the mirror: creating a missing mirror doc
  // would fire sendBookingConfirmationEmail.
  const mirrorRef = db.collection("users").doc(uid).collection("bookings").doc(eventId);
  const mirrorSnap = await mirrorRef.get();
  const batch = db.batch();
  batch.update(bookingSnap.ref, fields);
  if (mirrorSnap.exists) batch.update(mirrorRef, fields);
  await batch.commit();
  return { ...result, ok: true, preview: false };
});

// ===========================================================================
// Field Staff Logins (2026-10-27)
// ===========================================================================
// A field owner invites staff by email (owners app → Settings → Staff). The
// invite lives at fields/{fieldId}/staffInvites/{inviteId} until the invitee
// signs in to the owners app with that VERIFIED email, when
// acceptStaffInvites turns it into fields/{fieldId}/staff/{uid}. Staff can
// only check players in, around the event day (see firestore.rules).
// Cap: 20 per field, counting pending invites. Invites never expire.
// Scope: project doc claude/atlas-staff-logins-scope.md.

function staffHttpsMessage(code, message) {
  return new HttpsError(code, message);
}

function crewAppFor(kind) {
  return kind === "organizer"
    ? { url: MAJOR_APP_URL, name: "Atlas Major" }
    : { url: OWNER_APP_URL, name: "Atlas Owners" };
}

// ── Sign-in codes (2026-11-29) ──────────────────────────────────────────
// Crew (and anyone) can sign in to the Owners app / Atlas Major with a
// 6-digit code emailed to them: no password, works inside installed iPhone
// apps (email links open in Safari, which keeps a separate login). Codes
// live hashed in server-only signInCodes/{sha256(email)}; 5 wrong tries
// burn a code; one new code per address per minute, 20 per day. A crew
// invite carries a 7-day code; "Email me a code" codes last 15 minutes.
// verifySignInCode returns a Firebase custom token (needs the functions
// service account to hold Service Account Token Creator on itself).
const SIGN_IN_CODE_TTL_MS = 15 * 60 * 1000;
const INVITE_CODE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const signInCodeDocId = (email) => createHash("sha256").update(email).digest("hex");
const signInCodeHash = (email, code) => createHash("sha256").update(`${email}|${code}`).digest("hex");

// Issues a fresh code for this address (replacing any older one).
// Returns { code } or { throttled: true } / { capped: true }.
async function issueSignInCode(db, email, ttlMs) {
  const ref = db.collection("signInCodes").doc(signInCodeDocId(email));
  const nowMs = Date.now();
  const dayKey = new Date(nowMs).toISOString().slice(0, 10);
  const code = String(randomInt(0, 1000000)).padStart(6, "0");
  return db.runTransaction(async (t) => {
    const s = await t.get(ref);
    const d = s.data() || {};
    if (typeof d.issuedAtMs === "number" && nowMs - d.issuedAtMs < 60 * 1000) return { throttled: true };
    const dayCount = d.dayKey === dayKey ? (d.dayCount || 0) : 0;
    if (dayCount >= 20) return { capped: true };
    t.set(ref, { codeHash: signInCodeHash(email, code), expiresAtMs: nowMs + ttlMs, attempts: 0, issuedAtMs: nowMs, dayKey, dayCount: dayCount + 1 });
    return { code };
  });
}

async function sendStaffInviteEmail({ toEmail, staffName, inviterName, crewName, kind }) {
  const app = crewAppFor(kind);
  const issued = await issueSignInCode(getFirestore(), toEmail, INVITE_CODE_TTL_MS);
  const codeHtml = issued.code
    ? `<p style="margin:16px 0 0; font-size:15px; line-height:1.65; color:#2A2E33;">Your sign-in code:</p><p style="margin:6px 0 0; font-family:'IBM Plex Mono','Courier New',monospace; font-size:32px; font-weight:700; letter-spacing:0.25em; color:#002C48;">${issued.code}</p><p style="margin:6px 0 0; font-size:13px; line-height:1.6; color:#686C72;">Good for 7 days. Open ${escapeHtml(app.name)}, tap <b>Sign in with a code</b>, and enter your email and this code.</p>`
    : "";
  const html = fillTemplate(staffInviteTemplate, {
    "[SIGN IN CODE]": codeHtml,
    "[STAFF NAME]": escapeHtml(staffName || "there"),
    "[INVITER NAME]": escapeHtml(inviterName || "The owner"),
    "[FIELD NAME]": escapeHtml(crewName || "their crew"),
    "[STAFF EMAIL]": escapeHtml(toEmail),
    "[APP NAME]": escapeHtml(app.name),
    "[APP_LINK]": escapeHtml(app.url),
  });
  const resend = new Resend(resendApiKey.value());
  const { error } = await resend.emails.send({
    from: ATLAS_EMAIL_FROM,
    to: toEmail,
    subject: `You've been added to the crew at ${crewName || "an Atlas event"}`,
    html,
  });
  if (error) throw new Error(JSON.stringify(error));
}

// Staff controls (2026-11-29): a crew list belongs to a field
// (fields/{id}/staff, owners app) or to an organizer (owners/{uid}/staff,
// Major app). { scope: { kind, id } }, or the older { fieldId }.
function crewScopeFromRequest(data) {
  const s = data?.scope;
  if (s && (s.kind === "field" || s.kind === "organizer") && typeof s.id === "string" && s.id) return { kind: s.kind, id: s.id };
  if (typeof data?.fieldId === "string" && data.fieldId) return { kind: "field", id: data.fieldId };
  return null;
}

// The crew list's parent doc, checked against the caller. Throws if the
// caller doesn't own that crew.
async function loadOwnCrew(db, scope, uid) {
  if (scope.kind === "field") {
    const ref = db.collection("fields").doc(scope.id);
    const snap = await ref.get();
    if (!snap.exists || snap.data().ownerId !== uid) throw staffHttpsMessage("permission-denied", "Only this field's owner can manage its crew.");
    return { ref, name: snap.data().name || "your field" };
  }
  const ref = db.collection("owners").doc(scope.id);
  const snap = await ref.get();
  if (scope.id !== uid || !snap.exists || snap.data().accountRoles?.organizer !== true) {
    throw staffHttpsMessage("permission-denied", "Only this organizer can manage their crew.");
  }
  const d = snap.data();
  return { ref, name: d.organizerName || d.name || "your events" };
}

// { scope | fieldId, name, email }            → new invite
// { scope | fieldId, resendInviteId }         → resend a pending invite's email
// Returns { ok, inviteId, emailSent, throttled? }. An invite is saved even if
// the email fails (emailSent:false) so the owner can tap Resend.
export const inviteStaff = onCall(
  { invoker: "public", secrets: [resendApiKey] },
  async (request) => {
    if (!request.auth) throw staffHttpsMessage("unauthenticated", "Must be signed in.");
    const uid = request.auth.uid;
    const scope = crewScopeFromRequest(request.data);
    if (!scope) throw staffHttpsMessage("invalid-argument", "Missing crew.");

    const db = getFirestore();
    const crew = await loadOwnCrew(db, scope, uid);
    const crewRef = crew.ref;
    const crewName = crew.name;
    const [ownerAuth, ownerSnap] = await Promise.all([getAuth().getUser(uid), db.collection("owners").doc(uid).get()]);
    const inviterName = ownerSnap.data()?.name || ownerAuth.displayName || "The owner";
    const nowMs = Date.now();

    let inviteRef;
    let invite;

    if (typeof request.data?.resendInviteId === "string" && request.data.resendInviteId) {
      inviteRef = crewRef.collection("staffInvites").doc(request.data.resendInviteId);
      const outcome = await db.runTransaction(async (t) => {
        const s = await t.get(inviteRef);
        if (!s.exists || s.data().status !== "pending") return { missing: true };
        const last = s.data().lastSentAtMs;
        if (typeof last === "number" && nowMs - last < STAFF_INVITE_COOLDOWN_MS) return { throttled: true };
        t.update(inviteRef, { lastSentAtMs: nowMs });
        return { invite: s.data() };
      });
      if (outcome.missing) throw staffHttpsMessage("not-found", "That invite is no longer pending.");
      if (outcome.throttled) return { ok: true, inviteId: inviteRef.id, emailSent: false, throttled: true };
      invite = outcome.invite;
    } else {
      const name = cleanStaffName(request.data?.name);
      const emailLower = normalizeStaffEmail(request.data?.email);
      if (!name) throw staffHttpsMessage("invalid-argument", "Add the crew member's name.");
      if (!isValidEmail(emailLower)) throw staffHttpsMessage("invalid-argument", "That email address doesn't look right.");
      if (emailLower === normalizeStaffEmail(ownerAuth.email)) {
        throw staffHttpsMessage("invalid-argument", "That's your own email — you already have full access.");
      }
      inviteRef = crewRef.collection("staffInvites").doc();
      invite = {
        name,
        emailLower,
        crewKind: scope.kind,
        crewId: scope.id,
        crewName,
        ...(scope.kind === "field" ? { fieldId: scope.id, fieldName: crewName } : {}),
        invitedBy: uid,
        invitedByName: inviterName,
        createdAt: FieldValue.serverTimestamp(),
        status: "pending",
        lastSentAtMs: nowMs,
      };
      await db.runTransaction(async (t) => {
        const [staffSnap, pendingSnap] = await Promise.all([
          t.get(crewRef.collection("staff")),
          t.get(crewRef.collection("staffInvites").where("status", "==", "pending")),
        ]);
        if (staffSnap.docs.some((d) => normalizeStaffEmail(d.data().email) === emailLower)) {
          throw staffHttpsMessage("already-exists", "That person is already on your crew.");
        }
        if (pendingSnap.docs.some((d) => d.data().emailLower === emailLower)) {
          throw staffHttpsMessage("already-exists", "That email already has a pending invite. Tap Resend on it instead.");
        }
        if (staffSnap.size + pendingSnap.size >= STAFF_CAP) {
          throw staffHttpsMessage("resource-exhausted", `${STAFF_CAP} of ${STAFF_CAP} on your crew. Remove someone to add another.`);
        }
        t.set(inviteRef, invite);
      });
    }

    try {
      await sendStaffInviteEmail({ toEmail: invite.emailLower, staffName: invite.name, inviterName, crewName, kind: scope.kind });
      return { ok: true, inviteId: inviteRef.id, emailSent: true };
    } catch (err) {
      console.error(`inviteStaff: email failed for ${scope.kind}/${scope.id}/${inviteRef.id}:`, err);
      // Let the owner retry right away instead of waiting out the cooldown.
      await inviteRef.update({ lastSentAtMs: FieldValue.delete() }).catch(() => {});
      return { ok: true, inviteId: inviteRef.id, emailSent: false };
    }
  }
);

// Called by the owners app and the Major app on every sign-in. Finds pending
// invites for the caller's email (field and organizer crews alike); if there
// are any and the email isn't verified yet, sends a branded verification link
// (60s cooldown) and returns { status: "verify" }. Once verified, turns each
// invite into a crew doc. { status: "none" } means no pending invites.
// data.sendVerification === false → check only, never send.
export const acceptStaffInvites = onCall(
  { invoker: "public", secrets: [resendApiKey] },
  async (request) => {
    if (!request.auth) throw staffHttpsMessage("unauthenticated", "Must be signed in.");
    const uid = request.auth.uid;
    const authUser = await getAuth().getUser(uid);
    const emailLower = normalizeStaffEmail(authUser.email);
    if (!emailLower) return { status: "none" };

    const db = getFirestore();
    const snap = await db.collectionGroup("staffInvites").where("emailLower", "==", emailLower).get();
    const pending = snap.docs.filter((d) => d.data().status === "pending");
    if (pending.length === 0) return { status: "none" };

    if (!authUser.emailVerified) {
      if (request.data?.sendVerification === false) return { status: "verify", email: authUser.email, sent: false };
      const sendRef = db.collection("emailSends").doc(`staffVerify_${uid}`);
      const nowMs = Date.now();
      const allowed = await db.runTransaction(async (t) => {
        const s = await t.get(sendRef);
        const last = s.data()?.sentAtMs;
        if (typeof last === "number" && nowMs - last < STAFF_VERIFY_COOLDOWN_MS) return false;
        t.set(sendRef, { uid, sentAtMs: nowMs, sendCount: FieldValue.increment(1) }, { merge: true });
        return true;
      });
      if (!allowed) return { status: "verify", email: authUser.email, sent: false, throttled: true };
      try {
        const first = pending[0].data();
        const appUrl = crewAppFor(first.crewKind || "field").url;
        let verifyLink;
        try {
          verifyLink = await getAuth().generateEmailVerificationLink(authUser.email, { url: appUrl });
        } catch (err) {
          if (err?.code !== "auth/unauthorized-continue-uri" && err?.code !== "auth/invalid-continue-uri") throw err;
          verifyLink = await getAuth().generateEmailVerificationLink(authUser.email);
        }
        const html = fillTemplate(staffVerifyEmailTemplate, {
          "[VERIFY_LINK]": escapeHtml(verifyLink),
          "[STAFF NAME]": escapeHtml(first.name || authUser.displayName || "there"),
          "[FIELD NAME]": escapeHtml(first.crewName || first.fieldName || "your crew"),
        });
        const resend = new Resend(resendApiKey.value());
        const { error } = await resend.emails.send({
          from: ATLAS_EMAIL_FROM,
          to: authUser.email,
          subject: "Confirm your email to join the crew on Atlas",
          html,
        });
        if (error) throw new Error(JSON.stringify(error));
        return { status: "verify", email: authUser.email, sent: true };
      } catch (err) {
        console.error(`acceptStaffInvites: verification email failed for ${uid}:`, err);
        await sendRef.update({ sentAtMs: FieldValue.delete() }).catch(() => {});
        return { status: "verify", email: authUser.email, sent: false };
      }
    }

    const accepted = [];
    for (const inviteDoc of pending) {
      const crewRef = inviteDoc.ref.parent.parent;
      const kind = crewRef.parent.id === "owners" ? "organizer" : "field";
      try {
        const result = await db.runTransaction(async (t) => {
          const [fresh, crewSnap, staffSnap] = await Promise.all([
            t.get(inviteDoc.ref),
            t.get(crewRef),
            t.get(crewRef.collection("staff")),
          ]);
          if (!fresh.exists || fresh.data().status !== "pending") return null;
          if (!crewSnap.exists) return null;
          if (kind === "field" ? crewSnap.data().ownerId === uid : crewRef.id === uid) return null;
          const inv = fresh.data();
          const crewName = kind === "field"
            ? crewSnap.data().name || inv.crewName || inv.fieldName || ""
            : crewSnap.data().organizerName || crewSnap.data().name || inv.crewName || "";
          const staffRef = crewRef.collection("staff").doc(uid);
          const already = staffSnap.docs.some((d) => d.id === uid);
          // Defensive only: inviteStaff already counted this invite toward
          // the cap, so accepting it never pushes a crew past 20.
          if (!already && staffSnap.size >= STAFF_CAP) return null;
          if (!already) {
            t.set(staffRef, {
              uid,
              name: inv.name || authUser.displayName || emailLower.split("@")[0],
              email: authUser.email,
              crewKind: kind,
              crewId: crewRef.id,
              crewName,
              ...(kind === "field" ? { fieldId: crewRef.id, fieldName: crewName } : {}),
              // Part-timers are the default (decision 25); all jobs on (15).
              permanent: false,
              defaultPermissions: cleanPermissions(null, true),
              addedAt: FieldValue.serverTimestamp(),
              invitedBy: inv.invitedBy || null,
              agreementVersion: null,
            });
          }
          t.update(inviteDoc.ref, { status: "accepted", acceptedUid: uid, acceptedAt: FieldValue.serverTimestamp() });
          return { kind, id: crewRef.id, name: crewName };
        });
        if (result) accepted.push(result);
      } catch (err) {
        console.error(`acceptStaffInvites: couldn't accept ${inviteDoc.ref.path} for ${uid}:`, err);
      }
    }
    return { status: "accepted", crews: accepted, fields: accepted.filter((c) => c.kind === "field").map((c) => ({ fieldId: c.id, fieldName: c.name })) };
  }
);

// ===========================================================================
// Staff controls: crew assignments (2026-11-29)
// ===========================================================================
// events/{eventId}/staffAssignments/{uid} says who works an event and which
// jobs they have. Owners write them (rules); the triggers below keep the
// rest in step: the event's day-of window, permanent crew on new events,
// cleanup on cancel or crew removal, the event's staffSummary for Needs
// Attention, and the emails. Pure logic lives in functions/staff.js.
// Scope: project doc claude/atlas-major-staff-scope.md.

async function staffAccessFor(db, eventId, eventData, uid, job) {
  const aSnap = await db.collection("events").doc(eventId).collection("staffAssignments").doc(uid).get();
  if (!aSnap.exists) return { ok: false, reason: "not-assigned" };
  const a = aSnap.data();
  const segs = crewCollectionPath(a.crewScope);
  const crewSnap = segs ? await db.collection(segs[0]).doc(segs[1]).collection("staff").doc(uid).get() : null;
  return staffAccess({
    ev: eventData,
    assignment: a,
    crew: crewSnap?.exists ? crewSnap.data() : null,
    job,
    venueChecksIn: venueChecksIn(eventData),
    organizerChecksIn: organizerChecksIn(eventData),
  });
}

async function crewDocsFor(db, assignments) {
  const refs = [];
  const uids = [];
  for (const a of assignments) {
    const segs = crewCollectionPath(a.crewScope);
    if (!segs || a.removed === true || a.declined) continue;
    refs.push(db.collection(segs[0]).doc(segs[1]).collection("staff").doc(a.uid));
    uids.push(a.uid);
  }
  const out = {};
  if (refs.length === 0) return out;
  const snaps = await db.getAll(...refs);
  snaps.forEach((s, i) => { out[uids[i]] = s.exists ? s.data() : null; });
  return out;
}

async function refreshStaffSummary(db, eventRef) {
  const [evSnap, aSnap] = await Promise.all([eventRef.get(), eventRef.collection("staffAssignments").get()]);
  if (!evSnap.exists) return;
  const ev = evSnap.data();
  if (ev.canceled === true || ev.deleted === true) return;
  const assignments = aSnap.docs.map((d) => ({ uid: d.id, ...d.data() }));
  const summary = computeStaffSummary(assignments, await crewDocsFor(db, assignments));
  const updates = {};
  if (!sameSummary(summary, ev.staffSummary)) updates.staffSummary = summary;
  if (summary.assigned > 0 && ev.staffNotNeeded === true) updates.staffNotNeeded = FieldValue.delete();
  if (Object.keys(updates).length) await eventRef.update(updates);
}

function permanentAssignment(uid, crew, scope) {
  return {
    uid,
    name: crew.name || "Staff",
    crewScope: scope,
    permissions: cleanPermissions(crew.defaultPermissions, true),
    source: "permanent",
    assignedBy: "system",
    updatedBy: "system",
    updatedAt: FieldValue.serverTimestamp(),
  };
}

async function staffWindowStamp(db, ev) {
  let fieldData = null;
  if (!ev.venueState && ev.fieldId) {
    const f = await db.collection("fields").doc(ev.fieldId).get();
    fieldData = f.exists ? f.data() : null;
  }
  const w = staffWindowFor(ev.date, ev.endDate, timeZoneForState(eventStateOf(ev, fieldData)));
  return w ? { startAt: Timestamp.fromMillis(w.startMs), endAt: Timestamp.fromMillis(w.endMs) } : null;
}

function sameWindow(a, b) {
  const ms = (t) => (t?.toMillis ? t.toMillis() : null);
  return !!a && !!b && ms(a.startAt) === ms(b.startAt) && ms(a.endAt) === ms(b.endAt);
}

function eventWindowStartMs(ev) {
  return ev?.staffWindow?.startAt?.toMillis ? ev.staffWindow.startAt.toMillis() : null;
}

// Upcoming events of a crew that haven't started (decision 22).
async function upcomingEventsForCrew(db, scope, nowMs = Date.now()) {
  const q = scope.kind === "field"
    ? db.collection("events").where("fieldId", "==", scope.id)
    : db.collection("events").where("hostOwnerId", "==", scope.id);
  const snap = await q.get();
  return snap.docs.filter((d) => {
    const ev = d.data();
    if (ev.canceled === true || ev.deleted === true) return false;
    if (scope.kind === "field" && ev.hostOwnerId) return false;
    const start = eventWindowStartMs(ev);
    if (start !== null) return start > nowMs;
    return typeof ev.date === "string" && ev.date > new Date(nowMs).toISOString().slice(0, 10);
  });
}

async function sendStaffNotice({ to, staffName, subject, headline, preview, bodyHtml, buttonText, appUrl, footnote = "", eyebrow = "Atlas Crew" }) {
  const html = fillTemplate(staffNoticeTemplate, {
    "[EYEBROW]": escapeHtml(eyebrow),
    "[STAFF NAME]": escapeHtml(staffName || "there"),
    "[HEADLINE]": escapeHtml(headline),
    "[PREVIEW]": escapeHtml(preview || headline),
    "[BODY_HTML]": bodyHtml,
    "[BUTTON_TEXT]": escapeHtml(buttonText),
    "[APP_LINK]": escapeHtml(appUrl),
    "[FOOTNOTE]": escapeHtml(footnote),
  });
  const resend = new Resend(resendApiKey.value());
  const { error } = await resend.emails.send({ from: ATLAS_EMAIL_FROM, to, subject, html });
  if (error) throw new Error(JSON.stringify(error));
}

const P = (s) => `<p style="margin:0 0 16px; font-size:15px; line-height:1.65; color:#2A2E33;">${s}</p>`;

async function crewOwnerContact(db, scope) {
  if (scope.kind === "organizer") {
    const [u, o] = await Promise.all([getAuth().getUser(scope.id).catch(() => null), db.collection("owners").doc(scope.id).get()]);
    return { email: u?.email || null, name: o.data()?.name || u?.displayName || "" };
  }
  const f = await db.collection("fields").doc(scope.id).get();
  const ownerUid = f.data()?.ownerId;
  if (!ownerUid) return { email: null, name: "" };
  const [u, o] = await Promise.all([getAuth().getUser(ownerUid).catch(() => null), db.collection("owners").doc(ownerUid).get()]);
  return { email: u?.email || null, name: o.data()?.name || u?.displayName || "" };
}

// Event writes: day-of window, permanent crew on new events, cleanup on
// cancel/delete. Writes back to the event only when something changed, so
// its own update doesn't loop.
export const staffOnEventWritten = onDocumentWritten("events/{eventId}", async (event) => {
  const db = getFirestore();
  const eventId = event.params.eventId;
  const eventRef = db.collection("events").doc(eventId);
  const before = event.data?.before?.exists ? event.data.before.data() : null;
  const after = event.data?.after?.exists ? event.data.after.data() : null;

  const gone = (ev) => !ev || ev.canceled === true || ev.deleted === true;
  if (gone(after)) {
    if (!before || gone(before)) return;
    const snap = await eventRef.collection("staffAssignments").get();
    if (snap.empty) return;
    const batch = db.batch();
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    return;
  }

  const updates = {};
  const windowInputsChanged = !before
    || before.date !== after.date || before.endDate !== after.endDate
    || before.venueState !== after.venueState || before.fieldId !== after.fieldId;
  if (windowInputsChanged || !after.staffWindow) {
    const w = await staffWindowStamp(db, after);
    if (w && !sameWindow(w, after.staffWindow)) updates.staffWindow = w;
  }

  if (!before) {
    // A duplicated event can carry the original's summary; start fresh.
    if (after.staffSummary) updates.staffSummary = FieldValue.delete();
    const scope = eventOwnCrewScope(after);
    const segs = crewCollectionPath(scope);
    if (segs) {
      const crewSnap = await db.collection(segs[0]).doc(segs[1]).collection("staff").where("permanent", "==", true).get();
      if (!crewSnap.empty) {
        const batch = db.batch();
        crewSnap.docs.forEach((d) => batch.set(eventRef.collection("staffAssignments").doc(d.id), permanentAssignment(d.id, d.data(), scope)));
        await batch.commit();
      }
    }
  }

  if (Object.keys(updates).length) await eventRef.update(updates);
});

// Assignment writes: refresh the event's staffSummary, then email the
// person who needs to know (decision 23, 27).
export const staffOnAssignmentWritten = onDocumentWritten(
  { document: "events/{eventId}/staffAssignments/{uid}", secrets: [resendApiKey] },
  async (event) => {
    const db = getFirestore();
    const { eventId, uid } = event.params;
    const eventRef = db.collection("events").doc(eventId);
    const before = event.data?.before?.exists ? event.data.before.data() : null;
    const after = event.data?.after?.exists ? event.data.after.data() : null;
    await refreshStaffSummary(db, eventRef);

    const change = assignmentChange(before, after ? { uid, ...after } : null);
    if (!change) return;
    const evSnap = await eventRef.get();
    if (!evSnap.exists) return;
    const ev = evSnap.data();
    if (ev.draft === true || ev.canceled === true || ev.deleted === true) return;
    const endMs = ev.staffWindow?.endAt?.toMillis ? ev.staffWindow.endAt.toMillis() : null;
    if (endMs !== null && endMs <= Date.now()) return;
    const scope = after.crewScope || {};
    const app = crewAppFor(scope.kind);
    const when = formatEventDateForEmail(ev.date, ev.endDate);
    const title = ev.title || "an event";
    try {
      if (change === "declined") {
        const owner = await crewOwnerContact(db, scope);
        if (!owner.email) return;
        const note = String(after.declined?.note || "").trim();
        await sendStaffNotice({
          to: owner.email,
          staffName: owner.name,
          subject: `${after.name || "A crew member"} can't make it to ${title}`,
          headline: `${after.name || "A crew member"} can't make it`,
          bodyHtml: P(`<b>${escapeHtml(after.name || "A crew member")}</b> can't work <b>${escapeHtml(title)}</b> on ${escapeHtml(when)}.`)
            + (note ? P(`Their note: &ldquo;${escapeHtml(note)}&rdquo;`) : "")
            + P("Their access to this event is off. You can put someone else on, or put them back, from the event's Staff tab."),
          buttonText: `Open ${app.name}`,
          appUrl: app.url,
        });
        return;
      }
      const segs = crewCollectionPath(scope);
      const crewSnap = segs ? await db.collection(segs[0]).doc(segs[1]).collection("staff").doc(uid).get() : null;
      const to = crewSnap?.data()?.email;
      if (!to) return;
      const jobs = jobsLabel(after.permissions);
      await sendStaffNotice({
        to,
        staffName: after.name,
        subject: change === "added" ? `You're on crew for ${title}` : `Your jobs changed for ${title}`,
        headline: change === "added" ? `You're on crew for ${title}` : `New jobs for ${title}`,
        bodyHtml: P(change === "added"
          ? `You're working <b>${escapeHtml(title)}</b> on ${escapeHtml(when)}.`
          : `Your jobs for <b>${escapeHtml(title)}</b> on ${escapeHtml(when)} changed.`)
          + P(`Your jobs: <b>${escapeHtml(jobs)}</b>.`)
          + P(`Sign in to ${escapeHtml(app.name)} on the day and the event will be waiting for you. Can't make it? Tap Can't Make It on the event so they know.`),
        buttonText: `Open ${app.name}`,
        appUrl: app.url,
      });
    } catch (err) {
      console.error(`staffOnAssignmentWritten: email failed for ${eventId}/${uid}:`, err);
    }
  }
);

// Crew-list writes (fields/{id}/staff/{uid} and owners/{id}/staff/{uid}).
export const staffOnCrewWritten = onDocumentWritten(
  { document: "{crewColl}/{crewId}/staff/{uid}", secrets: [resendApiKey] },
  async (event) => {
    const { crewColl, crewId, uid } = event.params;
    if (crewColl !== "fields" && crewColl !== "owners") return;
    const db = getFirestore();
    const scope = { kind: crewColl === "fields" ? "field" : "organizer", id: crewId };
    const before = event.data?.before?.exists ? event.data.before.data() : null;
    const after = event.data?.after?.exists ? event.data.after.data() : null;
    const mine = async () => {
      const snap = await db.collectionGroup("staffAssignments").where("uid", "==", uid).get();
      return snap.docs.filter((d) => d.data().crewScope?.kind === scope.kind && d.data().crewScope?.id === scope.id);
    };

    // Removed from the crew: their access already ended (rules check the
    // crew doc); clear their assignments.
    if (!after) {
      const docs = await mine();
      for (let i = 0; i < docs.length; i += 400) {
        const batch = db.batch();
        docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
      return;
    }

    // Agreement signed (or re-signed): "not ready" flags change.
    if (before && before.agreementVersion !== after.agreementVersion) {
      for (const d of await mine()) await refreshStaffSummary(db, d.ref.parent.parent);
    }

    // Made permanent (decision 22, 23).
    if (after.permanent === true && before?.permanent !== true) {
      const events = await upcomingEventsForCrew(db, scope);
      for (const evDoc of events) {
        const aRef = evDoc.ref.collection("staffAssignments").doc(uid);
        await db.runTransaction(async (t) => {
          const s = await t.get(aRef);
          if (s.exists) return; // already on, taken off, or can't make it
          t.set(aRef, permanentAssignment(uid, after, scope));
        });
      }
      const sendRef = db.collection("emailSends").doc(`staffPermanent_${crewColl}_${crewId}_${uid}`);
      const nowMs = Date.now();
      const allowed = await db.runTransaction(async (t) => {
        const s = await t.get(sendRef);
        const last = s.data()?.sentAtMs;
        if (typeof last === "number" && nowMs - last < 60 * 60 * 1000) return false;
        t.set(sendRef, { uid, sentAtMs: nowMs }, { merge: true });
        return true;
      });
      if (allowed && after.email) {
        const app = crewAppFor(scope.kind);
        const crewName = after.crewName || after.fieldName || "your crew";
        try {
          await sendStaffNotice({
            to: after.email,
            staffName: after.name,
            subject: `You're on crew for every ${crewName} event`,
            headline: `You're on every ${crewName} event`,
            bodyHtml: P(`You're now a regular on the <b>${escapeHtml(crewName)}</b> crew, so you'll be put on every new event automatically.`)
              + P(`Your usual jobs: <b>${escapeHtml(jobsLabel(after.defaultPermissions))}</b>. They can change your jobs for any one event.`)
              + P(`Can't work one? Open it in ${escapeHtml(app.name)} and tap Can't Make It.`),
            buttonText: `Open ${app.name}`,
            appUrl: app.url,
          });
        } catch (err) {
          console.error(`staffOnCrewWritten: permanent email failed for ${crewColl}/${crewId}/${uid}:`, err);
        }
      }
    }
  }
);

// "Email me a code" on the Owners app / Atlas Major login screen. Never
// says whether an account exists (a new address gets one on first sign-in).
export const sendSignInCode = onCall({ invoker: "public", secrets: [resendApiKey] }, async (request) => {
  const email = normalizeStaffEmail(request.data?.email);
  if (!isValidEmail(email)) throw new HttpsError("invalid-argument", "That doesn't look like a valid email address.");
  const app = request.data?.app === "major" ? crewAppFor("organizer") : crewAppFor("field");
  const issued = await issueSignInCode(getFirestore(), email, SIGN_IN_CODE_TTL_MS);
  if (issued.throttled) return { ok: true, throttled: true };
  if (issued.capped) throw new HttpsError("resource-exhausted", "Too many codes today for that address. Try again tomorrow, or use Continue with Google.");
  try {
    await sendStaffNotice({
      to: email,
      staffName: "",
      eyebrow: app.name,
      subject: `${issued.code} is your ${app.name} sign-in code`,
      headline: `Your sign-in code`,
      preview: `${issued.code} is your ${app.name} sign-in code. It works for 15 minutes.`,
      bodyHtml: P(`Enter this code in <b>${escapeHtml(app.name)}</b> to sign in. It works for 15 minutes.`)
        + `<p style="margin:0 0 16px; font-family:'IBM Plex Mono','Courier New',monospace; font-size:32px; font-weight:700; letter-spacing:0.25em; color:#002C48;">${issued.code}</p>`,
      buttonText: `Open ${app.name}`,
      appUrl: app.url,
      footnote: "Didn't ask for this? You can ignore it. Nobody can sign in without this code.",
    });
  } catch (err) {
    console.error("sendSignInCode: email failed:", err);
    await getFirestore().collection("signInCodes").doc(signInCodeDocId(email)).update({ issuedAtMs: FieldValue.delete() }).catch(() => {});
    throw new HttpsError("unavailable", "Couldn't send the email. Try again in a minute.");
  }
  return { ok: true };
});

// { email, code } → { token } (Firebase custom token). Creates the account
// on first sign-in; the code proves the address, so it's marked verified.
export const verifySignInCode = onCall({ invoker: "public" }, async (request) => {
  const email = normalizeStaffEmail(request.data?.email);
  const code = String(request.data?.code ?? "").replace(/\D/g, "");
  if (!isValidEmail(email) || code.length !== 6) throw new HttpsError("invalid-argument", "Enter your email and the 6-digit code.");
  const db = getFirestore();
  const ref = db.collection("signInCodes").doc(signInCodeDocId(email));
  const ok = await db.runTransaction(async (t) => {
    const s = await t.get(ref);
    if (!s.exists) return false;
    const d = s.data();
    if (!d.codeHash || typeof d.expiresAtMs !== "number" || d.expiresAtMs < Date.now() || (d.attempts || 0) >= 5) return false;
    const given = Buffer.from(signInCodeHash(email, code), "hex");
    const want = Buffer.from(d.codeHash, "hex");
    if (given.length === want.length && timingSafeEqual(given, want)) {
      t.update(ref, { codeHash: FieldValue.delete(), expiresAtMs: FieldValue.delete(), attempts: 0 });
      return true;
    }
    t.update(ref, { attempts: (d.attempts || 0) + 1 });
    return false;
  });
  if (!ok) throw new HttpsError("permission-denied", "That code isn't right or has expired. Check it, or send yourself a new one.");
  let user;
  try {
    user = await getAuth().getUserByEmail(email);
    if (!user.emailVerified) user = await getAuth().updateUser(user.uid, { emailVerified: true });
  } catch (err) {
    if (err?.code !== "auth/user-not-found") throw err;
    user = await getAuth().createUser({ email, emailVerified: true });
  }
  if (user.disabled) throw new HttpsError("permission-denied", "This account is disabled.");
  try {
    return { token: await getAuth().createCustomToken(user.uid) };
  } catch (err) {
    console.error("verifySignInCode: createCustomToken failed (grant Service Account Token Creator):", err);
    throw new HttpsError("internal", "Sign-in with a code isn't fully set up yet. Use your password or Continue with Google for now.");
  }
});

// Pack List check (decision 30). Staff with the Pack List job on the event's
// day (or the event's own organizer) read a party's lists and record
// Passed / Missing items per person. Server-side only, so the check record
// can't be forged; player ticks stay player-written.
async function packCheckContext(db, request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  const callerUid = request.auth.uid;
  const eventId = request.data?.eventId;
  const bookingUid = request.data?.uid;
  if (typeof eventId !== "string" || !eventId || typeof bookingUid !== "string" || !bookingUid) {
    throw new HttpsError("invalid-argument", "Missing event or player.");
  }
  const eventRef = db.collection("events").doc(eventId);
  const evSnap = await eventRef.get();
  if (!evSnap.exists) throw new HttpsError("not-found", "Event not found.");
  const ev = evSnap.data();
  if (!hasPackingList(ev)) throw new HttpsError("failed-precondition", "This event has no packing list.");
  const isHost = ev.hostOwnerId && ev.hostOwnerId === callerUid;
  if (!isHost) {
    const access = await staffAccessFor(db, eventId, ev, callerUid, "packCheck");
    if (!access.ok) {
      throw new HttpsError(access.reason === "closed" ? "failed-precondition" : "permission-denied",
        access.reason === "closed" ? "Pack List checks only work on the event day." : "You don't have the Pack List job at this event.");
    }
  }
  const bookingSnap = await eventRef.collection("bookings").doc(bookingUid).get();
  if (!bookingSnap.exists) throw new HttpsError("not-found", "That player isn't booked.");
  const b = bookingSnap.data();
  const hasKids = (b.attendeeCount || 1) > 1 || b.guardianPlaying === false;
  const [detailsSnap, packSnap] = await Promise.all([
    hasKids ? bookingSnap.ref.collection("attendeeDetails").get() : Promise.resolve(null),
    eventRef.collection("packing").doc(bookingUid).get(),
  ]);
  const kids = detailsSnap ? detailsSnap.docs.map((d) => ({ id: d.data().dependentId || d.id, name: d.data().callsign || d.data().fullName || "Child", fullName: d.data().fullName || "" })) : [];
  const keys = packingAttendeeKeys(b, kids.map((k) => k.id));
  const attendees = keys.map((key) => ({ key, name: key === "self" ? (b.callsign || "Player") : (kids.find((k) => k.id === key)?.name || "Child") }));
  return { eventRef, ev, bookingUid, booking: b, kids, attendees, pack: packSnap.exists ? packSnap.data() : {}, callerUid };
}

// 2026-12-18 rework: also returns what the staff screen's player header
// shows (real name, ticket/role per person, party size, check-in time). Real
// names come from the waiver signature (self) and child details, the same
// data crew already see at check-in.
export const getPackCheck = onCall(async (request) => {
  const db = getFirestore();
  const ctx = await packCheckContext(db, request);
  const b = ctx.booking;
  const sigSnap = ctx.attendees.some((a) => a.key === "self")
    ? await db.collection("waiverSignatures").doc(`${ctx.bookingUid}_${ctx.eventRef.id}`).get()
    : null;
  const picks = Array.isArray(b.attendeePicks) ? b.attendeePicks : [];
  const ticketOf = (key) => {
    const p = picks.find((x) => x.key === key);
    const sel = (p ? p.selections : picks.length ? [] : b.selections) || [];
    const labels = sel.map((s) => s?.choiceLabel).filter(Boolean);
    return labels.length ? labels.join(" · ") : (b.selectedChoiceLabel || "");
  };
  const checkedInAt = b.checkedInAt?.toDate ? b.checkedInAt.toDate().toISOString() : null;
  return {
    list: ctx.ev.packingList,
    attendees: ctx.attendees.map((a) => ({
      ...a,
      realName: a.key === "self" ? (sigSnap?.exists ? sigSnap.data().signedName || "" : "") : (ctx.kids.find((k) => k.id === a.key)?.fullName || ""),
      ticket: ticketOf(a.key),
    })),
    party: { callsign: b.callsign || "Player", size: ctx.attendees.length, checkedIn: b.checkedIn === true, checkedInAt },
    ticks: ctx.pack.attendees || {},
    staffCheck: ctx.pack.staffCheck || {},
  };
});

export const recordPackCheck = onCall(async (request) => {
  const db = getFirestore();
  const ctx = await packCheckContext(db, request);
  const key = request.data?.attendeeKey;
  if (!ctx.attendees.some((a) => a.key === key)) throw new HttpsError("invalid-argument", "That person isn't in this party.");
  const status = request.data?.status;
  if (status !== "passed" && status !== "missing") throw new HttpsError("invalid-argument", "Pick Passed or Missing items.");
  let missing;
  let verified = null;
  if (Array.isArray(request.data?.verified)) {
    // 2026-12-18 rework: staff send the required items they saw (green).
    // Missing is worked out here; Pass needs every required item.
    const out = packCheckOutcome(ctx.ev.packingList, request.data.verified.slice(0, 400));
    if (status === "passed" && !out.passed) throw new HttpsError("failed-precondition", "Check every required item before Pass.");
    if (status === "missing" && out.passed) throw new HttpsError("invalid-argument", "Every required item is checked. Tap Pass.");
    verified = out.verified;
    missing = out.missing;
  } else {
    // Older staff screens send the missing items instead.
    const itemIds = new Set(packingItems(ctx.ev.packingList).map((i) => i.id));
    missing = status === "missing"
      ? [...new Set((Array.isArray(request.data?.missing) ? request.data.missing : []).filter((id) => typeof id === "string" && itemIds.has(id)))].slice(0, 200)
      : [];
    if (status === "missing" && missing.length === 0) throw new HttpsError("invalid-argument", "Pick which items are missing.");
  }
  const caller = await getAuth().getUser(ctx.callerUid).catch(() => null);
  // merge:true deep-merges maps, so an old-style record clears any stale `verified`.
  const record = { status, missing, verified: verified || FieldValue.delete(), by: ctx.callerUid, byName: caller?.displayName || "", at: FieldValue.serverTimestamp() };
  await ctx.eventRef.collection("packing").doc(ctx.bookingUid).set({ uid: ctx.bookingUid, staffCheck: { [key]: record } }, { merge: true });
  return { ok: true };
});

// ===========================================================================
// In-app "Send Feedback" from the player Profile page (2026-10-25)
// ===========================================================================
// A title and a message, emailed as plain text to Michael's inbox (which
// forwards to his personal mail). Reply-To is the player's own Auth email,
// so hitting Reply answers them directly. A copy is also kept in the
// server-only playerFeedback collection, so nothing is lost if Resend fails
// and the admin portal can list it later. Signed-in players only; one send
// per minute per account (server-only emailSends doc, same pattern as the
// verification resend above).
const PLAYER_FEEDBACK_TO = "Michael@airsoftatlas.app";
const PLAYER_FEEDBACK_FROM = "Airsoft Atlas <feedback@airsoftatlas.app>";
const PLAYER_FEEDBACK_COOLDOWN_MS = 60 * 1000;
const PLAYER_FEEDBACK_MAX_TITLE = 120;
const PLAYER_FEEDBACK_MAX_MESSAGE = 5000;

export const submitPlayerFeedback = onCall(
  { invoker: "public", secrets: [resendApiKey] },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Sign in to send feedback.");
    }
    const uid = request.auth.uid;
    // Title goes into the subject line, so no line breaks.
    const title = String(request.data?.title ?? "").replace(/[\r\n]+/g, " ").trim();
    const message = String(request.data?.message ?? "").trim();
    if (!title || !message) {
      throw new HttpsError("invalid-argument", "Add a title and a message.");
    }
    if (title.length > PLAYER_FEEDBACK_MAX_TITLE || message.length > PLAYER_FEEDBACK_MAX_MESSAGE) {
      throw new HttpsError("invalid-argument", "That's a bit long — trim it down and try again.");
    }

    const db = getFirestore();
    const sendRef = db.collection("emailSends").doc(`playerFeedback_${uid}`);
    const now = Date.now();
    const allowed = await db.runTransaction(async (t) => {
      const s = await t.get(sendRef);
      const last = s.data()?.sentAtMs;
      if (typeof last === "number" && now - last < PLAYER_FEEDBACK_COOLDOWN_MS) return false;
      t.set(sendRef, { uid, sentAtMs: now, sendCount: FieldValue.increment(1) }, { merge: true });
      return true;
    });
    if (!allowed) {
      throw new HttpsError("resource-exhausted", "Give it a minute before sending more feedback.");
    }

    const [authUser, userSnap] = await Promise.all([
      getAuth().getUser(uid),
      db.collection("users").doc(uid).get(),
    ]);
    const email = String(authUser.email || "").trim();
    const callsign = userSnap.data()?.callsign || "";

    const feedbackRef = db.collection("playerFeedback").doc();
    await feedbackRef.set({
      uid,
      callsign,
      email,
      title,
      message,
      createdAt: FieldValue.serverTimestamp(),
      emailed: false,
    });

    const sentAt = new Date(now).toLocaleString("en-US", { timeZone: "America/Detroit", dateStyle: "medium", timeStyle: "short" });
    const text = [
      message,
      "",
      "---",
      `From: ${callsign || "(no callsign)"}`,
      `Email: ${email || "(none on file)"}`,
      `Account ID: ${uid}`,
      `Sent: ${sentAt} ET`,
    ].join("\n");

    try {
      const resend = new Resend(resendApiKey.value());
      const { error } = await resend.emails.send({
        from: PLAYER_FEEDBACK_FROM,
        to: PLAYER_FEEDBACK_TO,
        subject: `Atlas feedback: ${title}`,
        text,
        ...(email ? { replyTo: email } : {}),
      });
      if (error) throw new Error(JSON.stringify(error));
      await feedbackRef.update({ emailed: true });
    } catch (err) {
      // The copy in playerFeedback is already saved, so the player's
      // feedback isn't lost — don't make them resend it.
      console.error(`submitPlayerFeedback: Resend failed for ${uid} (${feedbackRef.id}):`, err);
      await feedbackRef.update({ emailError: String(err?.message || err).slice(0, 500) }).catch(() => {});
    }

    return { ok: true };
  }
);

// Profile copy sync (2026-10-27) — see profileSync.js. When a player changes
// their callsign or photo, push it onto every doc that keeps its own copy
// (team rosters, RSVPs, interested lists, requests, friend requests,
// upcoming bookings). Reads the profile fresh rather than trusting the
// event payload, so two quick edits landing out of order still end on the
// latest values. Writes never touch publicProfiles, so this can't re-fire
// itself; the only trigger on the docs it writes (sendTeamOfficerWelcomeEmail)
// returns early unless role changed.
export const syncProfileCopies = onDocumentUpdated("publicProfiles/{uid}", async (event) => {
  const before = event.data?.before?.data() || {};
  const after = event.data?.after?.data() || {};
  if (!profileChanged(before, after)) return;
  const { uid } = event.params;
  const db = getFirestore();
  const fresh = await db.collection("publicProfiles").doc(uid).get();
  if (!fresh.exists) return;
  const updates = await collectProfileCopyUpdates(db, uid, fresh.data(), todayInDetroit());
  await applyProfileCopyUpdates(db, updates);
  console.log(`syncProfileCopies: ${uid} -> ${updates.length} copies updated`);
});

// Waiver signed after booking (Phase C4, 2026-12-10): copy a child's new
// signature onto their attendeeDetails record, which was booked without one
// (guest checkout, or a booking made before the waiver existed). Check-in,
// rosters and the owner apps all read the record. waiverBackfill.js.
export const onChildWaiverSigned = onDocumentCreated("waiverSignatures/{sigId}", async (event) => {
  const sig = event.data?.data();
  if (!sig?.dependentId || !sig.uid || !sig.eventId || sig.guardianAbsent === true) return;
  const db = getFirestore();
  const ref = db.collection("events").doc(sig.eventId).collection("bookings").doc(sig.uid).collection("attendeeDetails").doc(sig.dependentId);
  await db.runTransaction(async (t) => {
    const snap = await t.get(ref);
    const patch = attendeeWaiverPatch(event.params.sigId, sig, snap.exists ? snap.data() : null);
    if (patch) t.update(ref, patch);
  });
});

// ===========================================================================
// Child Patches + Graduation (2026-10-27)
// ===========================================================================
// A parent hands a child profile (18+ today) over to the child's own Atlas
// account. The parent names the child's email; the child gets a single-use
// link (14 days), signs in with that exact, verified email, and
// claimChildProfile moves the child profile's patches and checked-in games
// to their account, then locks the profile. Scope: project doc
// claude/atlas-child-patches-graduation-scope.md. Pure helpers + tests in
// childGraduation.js / childGraduation.test.mjs.
const PLAYER_APP_URL = "https://playerapp.airsoftatlas.app/";

function guardianDisplayName(profile) {
  return [profile?.firstName, profile?.lastName].filter(Boolean).join(" ") || profile?.callsign || "Your parent";
}

// { dependentId, email } → { ok, emailSent, emailMasked, expiresAtMs, throttled? }
export const startChildGraduation = onCall(
  { invoker: "public", secrets: [resendApiKey] },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
    const uid = request.auth.uid;
    const dependentId = request.data?.dependentId;
    if (!isValidDependentId(dependentId)) throw new HttpsError("invalid-argument", "Missing child profile.");
    const emailLower = normalizeStaffEmail(request.data?.email);
    if (!isValidEmail(emailLower)) throw new HttpsError("invalid-argument", "That email address doesn't look right.");

    const db = getFirestore();
    const userRef = db.collection("users").doc(uid);
    const depRef = userRef.collection("dependents").doc(dependentId);
    const statusRef = userRef.collection("childGraduations").doc(dependentId);
    const [authUser, profileSnap, depSnap] = await Promise.all([getAuth().getUser(uid), userRef.get(), depRef.get()]);
    if (!depSnap.exists) throw new HttpsError("not-found", "That child profile no longer exists.");
    const dep = depSnap.data();
    if (dep.graduatedAt) throw new HttpsError("failed-precondition", `${dep.callsign || "This profile"} has already moved to their own account.`);
    const age = ageOnDateServer(dep.dob, todayInDetroit());
    if (age === null || age < ADULT_AGE) {
      throw new HttpsError("failed-precondition", `${dep.callsign || "Your child"} can move to their own account on their 18th birthday.`);
    }
    if (emailLower === normalizeStaffEmail(authUser.email)) {
      throw new HttpsError("invalid-argument", "That's your own email. Use the email your child will sign in with.");
    }

    const nowMs = Date.now();
    const token = newGraduationToken();
    const tokenHash = hashGraduationToken(token);
    const expiresAtMs = nowMs + GRADUATION_TTL_MS;
    const outcome = await db.runTransaction(async (t) => {
      const s = await t.get(statusRef);
      const prev = s.exists ? s.data() : null;
      if (prev?.status === "pending" && prev.emailLower === emailLower
          && typeof prev.sentAtMs === "number" && nowMs - prev.sentAtMs < GRADUATION_RESEND_COOLDOWN_MS) {
        return { throttled: true, expiresAtMs: prev.expiresAtMs };
      }
      // A new send replaces any earlier link — only the newest one works.
      if (prev?.status === "pending" && prev.tokenHash) {
        t.set(db.collection("childGraduations").doc(prev.tokenHash), { status: "replaced", endedAtMs: nowMs }, { merge: true });
      }
      t.set(db.collection("childGraduations").doc(tokenHash), {
        guardianUid: uid,
        dependentId,
        emailLower,
        childCallsign: dep.callsign || "",
        createdAtMs: nowMs,
        expiresAtMs,
        status: "pending",
      });
      t.set(statusRef, { status: "pending", emailLower, tokenHash, createdAtMs: nowMs, expiresAtMs, sentAtMs: null });
      return { throttled: false };
    });
    if (outcome.throttled) {
      return { ok: true, emailSent: false, throttled: true, emailMasked: maskEmail(emailLower), expiresAtMs: outcome.expiresAtMs };
    }

    try {
      const html = fillTemplate(childGraduationTemplate, {
        "[CHILD CALLSIGN]": escapeHtml(dep.callsign || "there"),
        "[PARENT NAME]": escapeHtml(guardianDisplayName(profileSnap.data())),
        "[CHILD EMAIL]": escapeHtml(emailLower),
        "[EXPIRES]": escapeHtml(formatGraduationExpiry(expiresAtMs)),
        "[CLAIM_LINK]": escapeHtml(`${PLAYER_APP_URL}?graduate=${token}`),
      });
      const resend = new Resend(resendApiKey.value());
      const { error } = await resend.emails.send({
        from: ATLAS_EMAIL_FROM,
        to: emailLower,
        subject: `${dep.callsign ? dep.callsign + ", your" : "Your"} Atlas patches are ready for your own account`,
        html,
      });
      if (error) throw new Error(JSON.stringify(error));
      await statusRef.update({ sentAtMs: Date.now() }).catch(() => {});
      return { ok: true, emailSent: true, emailMasked: maskEmail(emailLower), expiresAtMs };
    } catch (err) {
      console.error(`startChildGraduation: email failed for ${uid}/${dependentId}:`, err);
      return { ok: true, emailSent: false, emailMasked: maskEmail(emailLower), expiresAtMs };
    }
  }
);

// { dependentId } → { ok }. Kills the pending link; the profile stays as is.
export const cancelChildGraduation = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  const uid = request.auth.uid;
  const dependentId = request.data?.dependentId;
  if (!isValidDependentId(dependentId)) throw new HttpsError("invalid-argument", "Missing child profile.");
  const db = getFirestore();
  const statusRef = db.collection("users").doc(uid).collection("childGraduations").doc(dependentId);
  await db.runTransaction(async (t) => {
    const s = await t.get(statusRef);
    if (!s.exists || s.data().status !== "pending") return;
    if (s.data().tokenHash) {
      t.set(db.collection("childGraduations").doc(s.data().tokenHash), { status: "canceled", endedAtMs: Date.now() }, { merge: true });
    }
    t.delete(statusRef);
  });
  return { ok: true };
});

function claimError(code, message, reason, extra = {}) {
  return new HttpsError(code, message, { reason, ...extra });
}

// { token } → { ok, childCallsign, patchesMoved, gamesMoved, skippedPatches, skippedGames }
// Errors carry details.reason: "invalid" | "used" | "expired" | "wrong-email"
// (details.emailMasked) | "verify" | "own-parent" | "too-young" | "too-large".
export const claimChildProfile = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in to claim your patches.");
  const uid = request.auth.uid;
  const token = request.data?.token;
  if (!isWellFormedToken(token)) throw claimError("invalid-argument", "That link isn't valid.", "invalid");
  const db = getFirestore();
  const tokRef = db.collection("childGraduations").doc(hashGraduationToken(token));

  // Cheap pre-checks outside the transaction, so a wrong account gets a
  // clear answer without the history reads. All of them are re-checked
  // inside the transaction below.
  const [authUser, preSnap] = await Promise.all([getAuth().getUser(uid), tokRef.get()]);
  if (!preSnap.exists) throw claimError("not-found", "That link isn't valid.", "invalid");
  const pre = preSnap.data();
  if (pre.status !== "pending") {
    throw claimError("failed-precondition", "This link has already been used or was replaced. Ask your parent to send a new one if you still need it.", "used");
  }
  if (Date.now() > pre.expiresAtMs) {
    throw claimError("deadline-exceeded", "This link has expired. Ask your parent to send a new one.", "expired");
  }
  if (normalizeStaffEmail(authUser.email) !== pre.emailLower) {
    throw claimError("permission-denied", `This link was sent to ${maskEmail(pre.emailLower)}. Sign in with that email to claim it.`, "wrong-email", { emailMasked: maskEmail(pre.emailLower) });
  }
  if (!authUser.emailVerified) {
    throw claimError("failed-precondition", "Confirm your email address first, then tap Claim again.", "verify");
  }
  if (uid === pre.guardianUid) {
    throw claimError("permission-denied", "This link is for your child's own account, not yours.", "own-parent");
  }

  const guardianUid = pre.guardianUid;
  const dependentId = pre.dependentId;
  const guardianRef = db.collection("users").doc(guardianUid);

  // The child's games: the parent's bookings that had children on them and
  // a private attendeeDetails doc for THIS child. Check-in state comes from
  // the event-side booking (the one the owner's scan writes).
  const guardianMirrors = await guardianRef.collection("bookings").get();
  const candidates = guardianMirrors.docs.filter((d) => mirrorHasChildren(d.data()));
  const history = (await Promise.all(candidates.map(async (m) => {
    const eventId = m.id;
    const bookingRef = db.collection("events").doc(eventId).collection("bookings").doc(guardianUid);
    const [att, booking] = await Promise.all([bookingRef.collection("attendeeDetails").doc(dependentId).get(), bookingRef.get()]);
    if (!att.exists || !booking.exists) return null;
    return { eventId, mirror: m.data(), eventBooking: booking.data() };
  }))).filter(Boolean);

  const userRef = db.collection("users").doc(uid);
  const depRef = guardianRef.collection("dependents").doc(dependentId);
  const statusRef = guardianRef.collection("childGraduations").doc(dependentId);
  const nowMs = Date.now();
  // Public Child Profiles: if the child was public, their team spots become
  // real memberships on the new account (keeping rank/roles), and the public
  // child profile goes away.
  const publicPtrRef = guardianRef.collection("childPublic").doc(dependentId);
  const publicPtr = await publicPtrRef.get();
  const publicId = publicPtr.exists ? publicPtr.data().publicId : null;
  // Trading cards (2026-11-09): a child keeps their earned rank when they move
  // to their own account (it becomes a floor; they keep climbing from there).
  const childRank = publicId ? (await db.collection("childPublicProfiles").doc(publicId).get()).data()?.cardTier || null : null;
  const keptRank = childRank && cards.rankIndex(childRank) > 0 && cards.rankIndex(childRank) <= cards.rankIndex("epic") ? childRank : null;

  const result = await db.runTransaction(async (t) => {
    const [tokSnap, depSnap, childPatchesSnap, myPatchesSnap, myBookingsSnap] = await Promise.all([
      t.get(tokRef),
      t.get(depRef),
      t.get(depRef.collection("childPatches")),
      t.get(userRef.collection("patches")),
      t.get(userRef.collection("bookings")),
    ]);
    const pub = publicId
      ? await Promise.all([
          t.get(db.collectionGroup("members").where("uid", "==", publicId)),
          t.get(db.collection("joinRequests").where("uid", "==", publicId)),
          t.get(db.collection("childPublicProfiles").doc(publicId).collection("publicPatches")),
          t.get(db.collectionGroup("members").where("uid", "==", uid)),
          t.get(userRef),
          t.get(db.collection("publicProfiles").doc(uid)),
        ])
      : null;
    const childTeamDocs = pub ? pub[0].docs : [];
    const teamSnaps = await Promise.all(childTeamDocs.map((d) => t.get(d.ref.parent.parent)));
    const tok = tokSnap.data();
    if (!tok || tok.status !== "pending") throw claimError("failed-precondition", "This link has already been used or was replaced.", "used");
    if (nowMs > tok.expiresAtMs) throw claimError("deadline-exceeded", "This link has expired. Ask your parent to send a new one.", "expired");
    if (!depSnap.exists) throw claimError("not-found", "This child profile no longer exists.", "invalid");
    const dep = depSnap.data();
    if (dep.graduatedAt) throw claimError("failed-precondition", "This profile has already moved to an account.", "used");
    const age = ageOnDateServer(dep.dob, todayInDetroit());
    if (age === null || age < ADULT_AGE) throw claimError("failed-precondition", "This profile can only move over once its owner is 18.", "too-young");

    const plan = planChildClaim({
      childPatches: childPatchesSnap.docs.map((d) => ({ id: d.id, data: d.data() })),
      existingPatchIds: new Set(myPatchesSnap.docs.map((d) => d.id)),
      history,
      existingBookingIds: new Set(myBookingsSnap.docs.map((d) => d.id)),
      inheritedAt: FieldValue.serverTimestamp(),
    });
    const writeCount = plan.patchCopies.length + plan.mirrorWrites.length + childPatchesSnap.size + 3
      + (pub ? childTeamDocs.length * 2 + pub[1].size + pub[2].size + 5 : 0);
    if (writeCount > GRADUATION_MAX_WRITES) {
      console.error(`claimChildProfile: ${writeCount} writes for ${guardianUid}/${dependentId} — over the single-transaction limit`);
      throw claimError("resource-exhausted", "This record is too large to move automatically. Reply to your email and we'll move it by hand.", "too-large");
    }

    for (const p of plan.patchCopies) t.set(userRef.collection("patches").doc(p.id), p.data);
    for (const w of plan.mirrorWrites) t.set(userRef.collection("bookings").doc(w.eventId), w.data);
    // Move, not copy (Michael, 2026-10-27): one canonical set of patches.
    childPatchesSnap.docs.forEach((d) => t.delete(d.ref));
    // Locks the profile: the rules' update allow-list (hasOnly) no longer
    // matches, and resolveAttendees refuses to book it.
    t.update(depRef, { graduatedAt: FieldValue.serverTimestamp(), graduatedToUid: uid });
    t.update(tokRef, { status: "claimed", claimedUid: uid, claimedAtMs: nowMs });
    t.set(statusRef, { status: "claimed", emailLower: tok.emailLower, claimedAtMs: nowMs });

    let teamsJoined = 0;
    if (pub) {
      const [, reqSnap, pubPatchSnap, myMembersSnap, mySnap, myPubSnap] = pub;
      const alreadyOn = new Set(myMembersSnap.docs.map((d) => d.ref.parent.parent.id));
      const me = { ...(myPubSnap.data() || {}), ...(mySnap.data() || {}) };
      let firstTeam = null;
      childTeamDocs.forEach((m, i) => {
        const teamRef = m.ref.parent.parent;
        if (!alreadyOn.has(teamRef.id) && teamSnaps[i].exists) {
          const cm = m.data();
          t.set(teamRef.collection("members").doc(uid), {
            uid,
            callsign: me.callsign || cm.callsign || "Player",
            avatarUrl: me.avatarUrl || null,
            role: "member",
            rankId: cm.rankId || null,
            roleIds: cm.roleIds || [],
            joinedAt: cm.joinedAt || FieldValue.serverTimestamp(),
          });
          teamsJoined += 1;
          if (!firstTeam) firstTeam = { teamId: teamRef.id, teamName: teamSnaps[i].data().name || "" };
        }
        t.delete(m.ref);
      });
      // Show the first carried-over team on their profile if they show none.
      if (firstTeam && !me.teamId) {
        t.set(userRef, firstTeam, { merge: true });
        t.set(db.collection("publicProfiles").doc(uid), firstTeam, { merge: true });
      }
      reqSnap.docs.forEach((d) => t.delete(d.ref));
      pubPatchSnap.docs.forEach((d) => t.delete(d.ref));
      if (keptRank) t.set(db.collection("publicProfiles").doc(uid), { rankFloor: keptRank }, { merge: true });
      t.delete(db.collection("childPublicProfiles").doc(publicId));
      t.delete(db.collection("childPublicLinks").doc(publicId));
      t.delete(publicPtrRef);
    }
    return { ...plan, childCallsign: dep.callsign || "", teamsJoined };
  });

  if (keptRank) await recomputeRank(db, "adult", uid).catch((err) => console.error("rank after claim failed:", err));
  return {
    ok: true,
    childCallsign: result.childCallsign,
    patchesMoved: result.patchCopies.length,
    gamesMoved: result.mirrorWrites.length,
    skippedPatches: result.skippedPatches,
    skippedGames: result.skippedGames,
    teamsJoined: result.teamsJoined,
  };
});

// ===========================================================================
// Public Child Profiles (2026-10-27)
// ===========================================================================
// A parent can turn a child profile into a public player profile: callsign,
// preset avatar, team and a mirror of the child's patches (no events, no
// bookings, no friends). The parent then joins the child to teams from the
// normal team page ("Who's joining?"). Scope: project doc
// claude/atlas-public-child-profiles-scope.md.
//   childPublicProfiles/{publicId}                public, functions-only
//   childPublicProfiles/{publicId}/publicPatches  public, functions-only
//   childPublicLinks/{publicId}                   server-only parent link
//   users/{uid}/childPublic/{depId}               parent-readable { publicId }
// Children's team writes all go through childTeamAction, so the members
// rules need no parent clause.
function newPublicChildId() {
  return "c" + randomBytes(12).toString("hex"); // no "_" — joinRequests ids are {teamId}_{publicId}
}

// What other players see of a child, in the same shape as an adult's
// (callsign + avatarUrl). The preset icon is never public: a set of icons
// only kids have would mark them as kids (Michael, 2026-10-28). No photo =
// the same initial circle as any adult without one.
function childPublicFields(dep) {
  return { callsign: dep.callsign || "Player", avatarUrl: dep.avatarUrl || null };
}

// A child's card photo (2026-11-26): set by setCardPhoto on the dependent doc,
// mirrored onto childPublicProfiles only (never onto roster/request copies).
function childCardFields(dep) {
  return { cardPhotoUrl: dep.cardPhotoUrl || null, cardPhotoAspect: dep.cardPhotoAspect || null, cardPhotoHiRes: dep.cardPhotoHiRes === true };
}
const sameChildCard = (a, b) => ["cardPhotoUrl", "cardPhotoAspect", "cardPhotoHiRes"].every((k) => (a?.[k] ?? null) === (b?.[k] ?? null));

function publicPatchFields(p) {
  return { name: p.name || "", imageUrl: p.imageUrl || null, details: p.details || null, addedAt: p.addedAt || null };
}

async function commitInChunks(db, ops) {
  for (let i = 0; i < ops.length; i += 400) {
    const batch = db.batch();
    ops.slice(i, i + 400).forEach((op) => op(batch));
    await batch.commit();
  }
}

// Turn a child profile back to private: leaves every team, drops pending
// join requests, deletes the public profile, patch mirror, link and pointer.
// Safe to call when the child isn't public. Returns how many teams it left.
async function makeChildPrivate(db, guardianUid, dependentId) {
  const ptrRef = db.collection("users").doc(guardianUid).collection("childPublic").doc(dependentId);
  const ptr = await ptrRef.get();
  if (!ptr.exists) return 0;
  const publicId = ptr.data().publicId;
  const profRef = db.collection("childPublicProfiles").doc(publicId);
  // Trading cards: pull every collected copy of this child's card first.
  await removeChildCardCopies(db, publicId);
  const [members, requests, patches] = await Promise.all([
    db.collectionGroup("members").where("uid", "==", publicId).get(),
    db.collection("joinRequests").where("uid", "==", publicId).get(),
    profRef.collection("publicPatches").get(),
  ]);
  const refs = [
    ...members.docs.map((d) => d.ref),
    ...requests.docs.map((d) => d.ref),
    ...patches.docs.map((d) => d.ref),
    profRef,
    ptrRef,
    db.collection("childPublicLinks").doc(publicId),
  ];
  await commitInChunks(db, refs.map((r) => (b) => b.delete(r)));
  return members.size;
}

// Parent or guardian consent for a child (legal review 2026-12-13, Privacy
// Policy section 6). Kept per child in cardConsents/{uid}/children/{depId}
// with an append-only history, like the adult likeness consent. Required
// before setChildProfilePublic makes a child public and before setCardPhoto
// saves a child's card photo. Text and hash: src/ChildConsent.jsx and
// cards.CHILD_CONSENT.
function childConsentRef(db, uid, dependentId) {
  return db.collection("cardConsents").doc(uid).collection("children").doc(dependentId);
}
async function hasChildConsent(db, uid, dependentId) {
  return cards.childConsentIsCurrent((await childConsentRef(db, uid, dependentId).get()).data());
}
const CHILD_CONSENT_NEEDED = "Please confirm your consent as this child's parent or guardian first.";

// From Jan 1, 2027 (Michael's call, 2026-12-13): a child who is public
// without current parent consent is made private. Runs daily so a child
// whose consent lapses later (a new consent version) is caught too. The
// guardian can confirm consent and make the child public again any time.
// Preview who it affects: scripts/report-children-without-consent.mjs.
export const privatizeChildrenWithoutConsent = onSchedule({ schedule: "every day 00:20", timeZone: "America/Detroit", timeoutSeconds: 540, memory: "512MiB" }, async () => {
  if (!cards.childConsentDeadlinePassed(Date.now())) return;
  const db = getFirestore();
  const links = await db.collection("childPublicLinks").get();
  let made = 0, failed = 0;
  for (const l of links.docs) {
    const { guardianUid, dependentId } = l.data() || {};
    if (!guardianUid || !dependentId) continue;
    try {
      if (await hasChildConsent(db, guardianUid, dependentId)) continue;
      await makeChildPrivate(db, guardianUid, dependentId);
      made += 1;
    } catch (err) {
      failed += 1;
      console.error(`privatizeChildrenWithoutConsent ${guardianUid}/${dependentId}:`, err?.message || err);
    }
  }
  console.log(`privatizeChildrenWithoutConsent: ${links.size} public, ${made} made private, ${failed} failed`);
});

export const setChildConsent = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  const uid = request.auth.uid;
  const { dependentId, version, termsHash } = request.data || {};
  if (!isValidDependentId(dependentId)) throw new HttpsError("invalid-argument", "Missing child profile.");
  if (cards.childConsentProblem({ version, termsHash })) {
    throw new HttpsError("failed-precondition", "These terms have been updated. Close and reopen Atlas, then try again.");
  }
  const db = getFirestore();
  const dep = await db.collection("users").doc(uid).collection("dependents").doc(dependentId).get();
  if (!dep.exists) throw new HttpsError("not-found", "That child profile no longer exists.");
  if (dep.data().graduatedAt) throw new HttpsError("failed-precondition", `${dep.data().callsign || "This profile"} has moved to their own account.`);
  const record = {
    guardianUid: uid, dependentId, choice: "in", version, termsSha256: termsHash,
    at: FieldValue.serverTimestamp(),
    userAgent: String(request.rawRequest?.headers?.["user-agent"] || "").slice(0, 300),
  };
  const ref = childConsentRef(db, uid, dependentId);
  await commitInChunks(db, [(b) => b.set(ref, record), (b) => b.set(ref.collection("history").doc(), record)]);
  return { ok: true };
});

// { dependentId, public: boolean } → { ok, public, publicId?, removedTeams? }
export const setChildProfilePublic = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  const uid = request.auth.uid;
  const dependentId = request.data?.dependentId;
  if (!isValidDependentId(dependentId)) throw new HttpsError("invalid-argument", "Missing child profile.");
  const makePublic = request.data?.public === true;
  const db = getFirestore();
  const depRef = db.collection("users").doc(uid).collection("dependents").doc(dependentId);
  const depSnap = await depRef.get();
  if (!makePublic) {
    const removedTeams = await makeChildPrivate(db, uid, dependentId);
    return { ok: true, public: false, removedTeams };
  }
  if (!depSnap.exists) throw new HttpsError("not-found", "That child profile no longer exists.");
  const dep = depSnap.data();
  if (dep.graduatedAt) throw new HttpsError("failed-precondition", `${dep.callsign || "This profile"} has moved to their own account.`);
  if (!(await hasChildConsent(db, uid, dependentId))) throw new HttpsError("failed-precondition", CHILD_CONSENT_NEEDED, { needsConsent: true });

  const ptrRef = db.collection("users").doc(uid).collection("childPublic").doc(dependentId);
  const publicId = await db.runTransaction(async (t) => {
    const ptr = await t.get(ptrRef);
    if (ptr.exists) return ptr.data().publicId; // already public — idempotent
    const id = newPublicChildId();
    t.set(db.collection("childPublicProfiles").doc(id), { ...childPublicFields(dep), ...childCardFields(dep), teamId: null, teamName: null, createdAt: FieldValue.serverTimestamp() });
    t.set(db.collection("childPublicLinks").doc(id), { guardianUid: uid, dependentId, createdAt: FieldValue.serverTimestamp() });
    t.set(ptrRef, { publicId: id, enabledAt: FieldValue.serverTimestamp() });
    return id;
  });
  // Mirror the patches the child already has (onChildPatchWritten keeps it
  // current from here on).
  const patches = await depRef.collection("childPatches").get();
  const pubPatches = db.collection("childPublicProfiles").doc(publicId).collection("publicPatches");
  await commitInChunks(db, patches.docs.map((p) => (b) => b.set(pubPatches.doc(p.id), publicPatchFields(p.data()))));
  // Trading cards: the child's serial (kept across off/on) and card stats.
  // Best-effort — a failure here must not undo making the profile public.
  try {
    await assignChildSerial(db, uid, dependentId, publicId);
    await refreshStatsFor(db, uid);
  } catch (err) {
    console.error("child card setup failed:", err);
  }
  return { ok: true, public: true, publicId };
});

// { dependentId, teamId, action: "join" | "cancel" | "leave" } → { ok, status }
// status: "member" | "pending" | "none". "join" follows the team's own rules:
// open team = member now; approval team = a join request officers see in
// their normal queue (approving it is the officer's ordinary approve).
export const childTeamAction = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  const uid = request.auth.uid;
  const { dependentId, teamId, action } = request.data || {};
  if (!isValidDependentId(dependentId)) throw new HttpsError("invalid-argument", "Missing child profile.");
  if (typeof teamId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(teamId)) throw new HttpsError("invalid-argument", "Missing team.");
  if (!["join", "cancel", "leave"].includes(action)) throw new HttpsError("invalid-argument", "Unknown action.");
  const db = getFirestore();
  const guardianRef = db.collection("users").doc(uid);
  const [ptr, depSnap] = await Promise.all([
    guardianRef.collection("childPublic").doc(dependentId).get(),
    guardianRef.collection("dependents").doc(dependentId).get(),
  ]);
  if (!depSnap.exists) throw new HttpsError("not-found", "That child profile no longer exists.");
  const dep = depSnap.data();
  if (!ptr.exists) throw new HttpsError("failed-precondition", `Turn on ${dep.callsign || "your child"}'s public profile first.`);
  const publicId = ptr.data().publicId;
  const teamRef = db.collection("teams").doc(teamId);
  const memberRef = teamRef.collection("members").doc(publicId);
  const reqRef = db.collection("joinRequests").doc(`${teamId}_${publicId}`);

  if (action === "leave") {
    await memberRef.delete();
    return { ok: true, status: "none" };
  }
  if (action === "cancel") {
    await db.runTransaction(async (t) => {
      const r = await t.get(reqRef);
      if (r.exists && r.data().approved !== true) t.delete(reqRef);
    });
    return { ok: true, status: "none" };
  }
  if (dep.graduatedAt) throw new HttpsError("failed-precondition", `${dep.callsign || "This profile"} has moved to their own account.`);
  const status = await db.runTransaction(async (t) => {
    const [teamSnap, memberSnap, reqSnap] = await Promise.all([t.get(teamRef), t.get(memberRef), t.get(reqRef)]);
    if (!teamSnap.exists) throw new HttpsError("not-found", "That team no longer exists.");
    if (memberSnap.exists) return "member";
    if (reqSnap.exists) return "pending";
    const fields = childPublicFields(dep);
    if ((teamSnap.data().joinPolicy || "open") === "approval") {
      t.set(reqRef, { teamId, uid: publicId, callsign: fields.callsign, avatarUrl: fields.avatarUrl, kind: "child", requestedAt: FieldValue.serverTimestamp(), approved: false });
      return "pending";
    }
    t.set(memberRef, { uid: publicId, callsign: fields.callsign, avatarUrl: fields.avatarUrl, kind: "child", role: "member", joinedAt: FieldValue.serverTimestamp() });
    return "member";
  });
  return { ok: true, status };
});

// Callsign/avatar edits flow to the public profile, team rosters and
// pending requests. A deleted child profile is made private (leaves teams).
export const onChildDependentWritten = onDocumentWritten("users/{uid}/dependents/{depId}", async (event) => {
  const { uid, depId } = event.params;
  const before = event.data?.before?.exists ? event.data.before.data() : null;
  const after = event.data?.after?.exists ? event.data.after.data() : null;
  const db = getFirestore();
  if (!after) {
    await makeChildPrivate(db, uid, depId);
    if (before?.avatarPath) await getStorage().bucket().file(before.avatarPath).delete().catch(() => {});
    if (before?.cardPhotoPath) await getStorage().bucket().file(before.cardPhotoPath).delete().catch(() => {});
    return;
  }
  if (after.graduatedAt) return; // claimChildProfile cleans up itself
  const profileSame = before && before.callsign === after.callsign && (before.avatarUrl || null) === (after.avatarUrl || null);
  const cardSame = before && sameChildCard(childCardFields(before), childCardFields(after));
  if (profileSame && cardSame) return;
  const ptr = await db.collection("users").doc(uid).collection("childPublic").doc(depId).get();
  if (!ptr.exists) return;
  const publicId = ptr.data().publicId;
  // avatarPreset: removed from anything written before photos (2026-10-28).
  const fields = { ...childPublicFields(after), avatarPreset: FieldValue.delete() };
  const [members, requests] = await Promise.all([
    db.collectionGroup("members").where("uid", "==", publicId).get(),
    db.collection("joinRequests").where("uid", "==", publicId).get(),
  ]);
  await commitInChunks(db, [
    (b) => b.set(db.collection("childPublicProfiles").doc(publicId), { ...fields, ...childCardFields(after) }, { merge: true }),
    ...(profileSame ? [] : members.docs.map((d) => (b) => b.update(d.ref, fields))),
    ...(profileSame ? [] : requests.docs.map((d) => (b) => b.update(d.ref, fields))),
  ]);
});

// Keeps the public patch mirror in step with the child's private patches.
export const onChildPatchWritten = onDocumentWritten("users/{uid}/dependents/{depId}/childPatches/{patchId}", async (event) => {
  const { uid, depId, patchId } = event.params;
  const db = getFirestore();
  const ptr = await db.collection("users").doc(uid).collection("childPublic").doc(depId).get();
  if (!ptr.exists) return;
  const profRef = db.collection("childPublicProfiles").doc(ptr.data().publicId);
  if (!(await profRef.get()).exists) return;
  const ref = profRef.collection("publicPatches").doc(patchId);
  if (event.data?.after?.exists) await ref.set(publicPatchFields(event.data.after.data()));
  else await ref.delete();
});

// Any write to a team member doc. For a public child (checked against the
// server-only link, not a client-set flag — an officer on an older app build
// approving a child's request writes a plain member doc):
//   • tags it kind:"child" and keeps role "member" (a child can't be an
//     officer: nobody can sign in as them)
//   • clears the approved join request
//   • recomputes which team the child's public profile shows (earliest joined)
export const onChildMemberWritten = onDocumentWritten("teams/{teamId}/members/{memberId}", async (event) => {
  const { teamId, memberId } = event.params;
  if (!/^c[0-9a-f]{24}$/.test(memberId)) return; // only public child ids; skips every adult write without a read
  const db = getFirestore();
  const link = await db.collection("childPublicLinks").doc(memberId).get();
  if (!link.exists) return;
  const after = event.data?.after?.exists ? event.data.after.data() : null;
  const profRef = db.collection("childPublicProfiles").doc(memberId);
  const prof = await profRef.get();
  if (after) {
    const fixes = {};
    if (after.kind !== "child") fixes.kind = "child";
    if (after.role !== "member") fixes.role = "member";
    if (after.avatarUrl === undefined && prof.exists) fixes.avatarUrl = prof.data().avatarUrl || null;
    if ("avatarPreset" in after) fixes.avatarPreset = FieldValue.delete();
    if (Object.keys(fixes).length) await event.data.after.ref.update(fixes);
    await db.collection("joinRequests").doc(`${teamId}_${memberId}`).delete().catch(() => {});
  }
  if (!prof.exists) return;
  const memberships = await db.collectionGroup("members").where("uid", "==", memberId).get();
  const first = memberships.docs
    .map((d) => ({ teamId: d.ref.parent.parent.id, at: d.data().joinedAt?.toMillis?.() || 0 }))
    .sort((a, b) => a.at - b.at)[0];
  let display = { teamId: null, teamName: null };
  if (first) {
    const team = await db.collection("teams").doc(first.teamId).get();
    display = { teamId: first.teamId, teamName: team.data()?.name || "" };
  }
  const cur = prof.data();
  if (cur.teamId !== display.teamId || cur.teamName !== display.teamName) await profRef.update(display);
});

// ===========================================================================
// Child profile photos (2026-10-28)
// ===========================================================================
// { dependentId, imageBase64 } uploads (or { dependentId, imageBase64: null }
// removes) the child's photo. Done server-side so the file lives at
// childAvatars/{random}.{ext}: an avatars/{uid}/... path would put the
// parent's uid in every public image URL and tie the child to the parent.
// The app resizes to a small JPEG first (same helper as adult avatars).
const CHILD_AVATAR_MAX_BYTES = 2 * 1024 * 1024;

function sniffImageType(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { type: "image/jpeg", ext: "jpg" };
  if (buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return { type: "image/png", ext: "png" };
  if (buf.length > 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return { type: "image/webp", ext: "webp" };
  return null;
}

export const setChildAvatar = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  const uid = request.auth.uid;
  const dependentId = request.data?.dependentId;
  if (!isValidDependentId(dependentId)) throw new HttpsError("invalid-argument", "Missing child profile.");
  const raw = request.data?.imageBase64;
  const db = getFirestore();
  const depRef = db.collection("users").doc(uid).collection("dependents").doc(dependentId);
  const depSnap = await depRef.get();
  if (!depSnap.exists) throw new HttpsError("not-found", "That child profile no longer exists.");
  const dep = depSnap.data();
  if (dep.graduatedAt) throw new HttpsError("failed-precondition", `${dep.callsign || "This profile"} has moved to their own account.`);
  const bucket = getStorage().bucket();
  const oldPath = dep.avatarPath || null;

  if (raw === null) {
    await depRef.update({ avatarUrl: FieldValue.delete(), avatarPath: FieldValue.delete() });
    if (oldPath) await bucket.file(oldPath).delete().catch(() => {});
    return { ok: true, avatarUrl: null };
  }
  if (typeof raw !== "string" || raw.length === 0 || raw.length > Math.ceil(CHILD_AVATAR_MAX_BYTES * 4 / 3) + 8) {
    throw new HttpsError("invalid-argument", "That image is too large. Try a smaller one.");
  }
  const buf = Buffer.from(raw, "base64");
  if (buf.length === 0 || buf.length > CHILD_AVATAR_MAX_BYTES) throw new HttpsError("invalid-argument", "That image is too large. Try a smaller one.");
  const kind = sniffImageType(buf);
  if (!kind) throw new HttpsError("invalid-argument", "That file isn't a JPEG, PNG or WebP image.");

  const path = `childAvatars/${randomBytes(16).toString("hex")}.${kind.ext}`;
  const token = randomUUID();
  await bucket.file(path).save(buf, {
    resumable: false,
    contentType: kind.type,
    metadata: { cacheControl: "public, max-age=31536000", metadata: { firebaseStorageDownloadTokens: token } },
  });
  const avatarUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media&token=${token}`;
  await depRef.update({ avatarUrl, avatarPath: path });
  if (oldPath) await bucket.file(oldPath).delete().catch(() => {});
  return { ok: true, avatarUrl };
});

// ===========================================================================
// Team Bookings (2026-11-05) — scope: project doc
// claude/atlas-team-bookings-scope.md. Pure helpers + tests: teamTickets.js.
// ===========================================================================
// One player buys up to 20 tickets to a paid, non-Major event in one Stripe
// checkout, then hands them out. Collections (all written only here):
//   teamTicketDrafts/{draftId}   the recipient list for a checkout (Stripe
//                                metadata is too small to carry it). No reads.
//   teamTicketGroups/{sessionId} one per paid purchase. Buyer can read.
//   teamTickets/{ticketId}       one per ticket. Buyer + field owner read.
//   teamTicketHolders/{ticketId} who must claim / currently holds the ticket
//                                (the adult, or a child's guardian). Only that
//                                person can read it — it's the one place a
//                                public child's guardian is recorded, so the
//                                buyer never learns who the parent is.
// A claimed ticket becomes a normal booking under the recipient's uid (a
// child joins the guardian's booking), marked paidByTeamTicket. Seats are
// counted (bookedCount) when the tickets are bought; a ticket that turns into
// a voucher gives its seat back.
const TEAM_TICKET_LIVE = ["unassigned", "pending", "accepted"];
const teamTicketOfferTemplate = readFileSync(path.join(templatesDir, "team-ticket-offer.html"), "utf-8");

function rethrowTeamError(err) {
  if (err instanceof TeamTicketError) throw new HttpsError(err.code, err.message);
  throw err;
}

function eventStateOf(eventData, fieldData) {
  return eventData.venueState || stateFromCity(fieldData?.city);
}

// Child identity key, the same whichever way the child was picked (own child
// or public profile), without putting the guardian's uid on a doc the buyer
// can read.
function childKey(guardianUid, dependentId) {
  return `k:${createHash("sha256").update(`${guardianUid}/${dependentId}`).digest("hex").slice(0, 24)}`;
}

async function teamIdsOf(db, memberId) {
  const snap = await db.collectionGroup("members").where("uid", "==", memberId).get();
  return new Set(snap.docs.map((d) => d.ref.parent.parent.id));
}

// Turns a picked recipient into everything a ticket needs, or throws a
// player-facing HttpsError. Used at checkout (so the buyer hears about a bad
// pick before paying), at assignment, and — tolerantly — in the webhook.
async function resolveTeamRecipient(db, { buyerUid, buyerProfile, recipient, eventId, eventData, fieldData }) {
  let r = recipient;
  if (r.kind === "player" && r.uid === buyerUid) r = { kind: "self" };
  const youth = readYouthRules(fieldData);

  if (r.kind === "self" || r.kind === "player") {
    const uid = r.kind === "self" ? buyerUid : r.uid;
    const [userSnap, pubSnap, bookingSnap] = await Promise.all([
      db.collection("users").doc(uid).get(),
      db.collection("publicProfiles").doc(uid).get(),
      db.collection("events").doc(eventId).collection("bookings").doc(uid).get(),
    ]);
    if (!userSnap.exists) throw new HttpsError("not-found", "That player doesn't have an Atlas account.");
    const u = r.kind === "self" ? (buyerProfile || userSnap.data()) : userSnap.data();
    const p = pubSnap.exists ? pubSnap.data() : {};
    const callsign = p.callsign || u.callsign || "Player";
    if (bookingSnap.exists) {
      throw new HttpsError("already-exists", r.kind === "self" ? "You're already booked for this event." : `${callsign} is already booked for this event.`);
    }
    return {
      kind: "player",
      assigneeUid: uid,
      assigneePublicId: null,
      assigneeCallsign: callsign,
      assigneeAvatarUrl: p.avatarUrl || u.avatarUrl || null,
      assigneeKey: `u:${uid}`,
      holderUid: uid,
      dependentId: null,
    };
  }

  // A child: own child by dependent id, or a public profile by publicId.
  let guardianUid;
  let dependentId;
  let publicId = null;
  if (r.kind === "ownChild") {
    guardianUid = buyerUid;
    dependentId = r.dependentId;
    const ptr = await db.collection("users").doc(buyerUid).collection("childPublic").doc(dependentId).get();
    publicId = ptr.exists ? ptr.data().publicId || null : null;
  } else {
    const link = await db.collection("childPublicLinks").doc(r.publicId).get();
    if (!link.exists) throw new HttpsError("not-found", "That player's profile isn't available.");
    guardianUid = link.data().guardianUid;
    dependentId = link.data().dependentId;
    publicId = r.publicId;
    if (guardianUid !== buyerUid) {
      // Teammates only (decided 2026-10-30): the buyer has to share a team
      // with the child, checked here on the server every time.
      const [mine, theirs] = await Promise.all([teamIdsOf(db, buyerUid), teamIdsOf(db, publicId)]);
      if (![...theirs].some((id) => mine.has(id))) {
        throw new HttpsError("permission-denied", "You can only buy tickets for kids on one of your teams.");
      }
    }
  }
  const [depSnap, pubSnap, guardianBooking] = await Promise.all([
    db.collection("users").doc(guardianUid).collection("dependents").doc(dependentId).get(),
    publicId ? db.collection("childPublicProfiles").doc(publicId).get() : Promise.resolve(null),
    db.collection("events").doc(eventId).collection("bookings").doc(guardianUid).get(),
  ]);
  if (!depSnap.exists) throw new HttpsError("not-found", "That child profile no longer exists.");
  const d = depSnap.data();
  const callsign = (pubSnap?.exists ? pubSnap.data().callsign : null) || d.callsign || "Player";
  if (d.graduatedAt) throw new HttpsError("failed-precondition", `${callsign} has their own Atlas account now — pick that account instead.`);
  const age = ageOnDateServer(d.dob, eventData.date);
  if (age === null) throw new HttpsError("failed-precondition", `${callsign}'s profile is missing a birthdate.`);
  if (age >= ADULT_AGE) throw new HttpsError("failed-precondition", `${callsign} turns 18 by this event and needs their own account.`);
  // Guardian-band children can be bought a ticket; the guardian-on-site and
  // full-face ticks are collected when the guardian claims it.
  if (childYouthStatus(age, youth).blocked) throw new HttpsError("failed-precondition", blockedMessage(callsign, youth));
  if (guardianBooking.exists) {
    const att = await guardianBooking.ref.collection("attendeeDetails").doc(dependentId).get();
    if (att.exists) throw new HttpsError("already-exists", `${callsign} is already booked for this event.`);
  }
  return {
    kind: "child",
    assigneeUid: null,
    assigneePublicId: publicId,
    assigneeCallsign: callsign,
    assigneeAvatarUrl: (pubSnap?.exists ? pubSnap.data().avatarUrl : null) || d.avatarUrl || null,
    assigneeKey: childKey(guardianUid, dependentId),
    holderUid: guardianUid,
    dependentId,
  };
}

// Refuses a person who already holds a live ticket to this event.
async function assertNoLiveTicket(db, eventId, assigneeKey, exceptTicketId = null) {
  const snap = await db.collection("teamTickets").where("eventId", "==", eventId).where("assigneeKey", "==", assigneeKey).get();
  const clash = snap.docs.find((d) => d.id !== exceptTicketId && ["pending", "accepted"].includes(d.data().status));
  if (clash) throw new HttpsError("already-exists", `${clash.data().assigneeCallsign || "That player"} already has a ticket to this event.`);
}

function ticketAssignmentFields(a, deadline, now) {
  return {
    status: "pending",
    assigneeKind: a.kind,
    assigneeUid: a.assigneeUid,
    assigneePublicId: a.assigneePublicId,
    assigneeCallsign: a.assigneeCallsign,
    assigneeAvatarUrl: a.assigneeAvatarUrl,
    assigneeKey: a.assigneeKey,
    assignedAt: now,
    deadlineAt: deadline,
  };
}

function holderDocFor(ticketId, ticket, a, deadline, now) {
  return {
    holderUid: a.holderUid,
    ticketId,
    status: "pending",
    kind: a.kind,
    dependentId: a.dependentId,
    assigneeCallsign: a.assigneeCallsign,
    eventId: ticket.eventId,
    fieldId: ticket.fieldId ?? null,
    eventTitle: ticket.eventTitle || null,
    fieldName: ticket.fieldName || null,
    eventDate: ticket.eventDate || null,
    buyerUid: ticket.buyerUid,
    buyerCallsign: ticket.buyerCallsign || "A player",
    selfPurchase: a.holderUid === ticket.buyerUid,
    deadlineAt: deadline,
    createdAt: now,
  };
}

const UNASSIGN_FIELDS = {
  status: "unassigned",
  assigneeKind: null,
  assigneeUid: null,
  assigneePublicId: null,
  assigneeCallsign: null,
  assigneeAvatarUrl: null,
  assigneeKey: null,
  assignedAt: null,
  deadlineAt: FieldValue.delete(),
};

async function voucherExpiryFor(db, ticket, now) {
  let days = 365;
  if (ticket.fieldId) {
    const field = (await db.collection("fields").doc(ticket.fieldId).get()).data() || {};
    if (field.ownerId) {
      const saved = (await db.collection("owners").doc(field.ownerId).get()).data()?.voucherExpirationDays;
      if (Number.isInteger(saved) && saved >= 1 && saved <= 3650) days = saved;
    }
  }
  return new Date(now.getTime() + days * 86400000);
}

// A dollar voucher for the ticket price (never the fee), for the buyer.
// Field-scoped like every voucher; givable whole (source: "teamTicket").
function teamTicketVoucherData(ticketId, ticket, expiresAt, now) {
  return {
    fieldId: ticket.fieldId ?? null,
    fieldName: ticket.fieldName || null,
    amountCents: ticket.entryPriceCents,
    originalAmountCents: ticket.entryPriceCents,
    status: "active",
    source: "teamTicket",
    teamTicketId: ticketId,
    sourceEventId: ticket.eventId,
    sourceEventTitle: ticket.eventTitle || null,
    issuedAt: now,
    expiresAt,
    redeemedAt: null,
    redeemedEventId: null,
    redeemedEventTitle: null,
  };
}

function teamNotice(fields) {
  return { ...fields, createdAt: new Date(), acknowledged: false };
}

function formatDeadlineForEmail(deadline, tz) {
  try {
    return deadline.toLocaleString("en-US", { timeZone: tz || "America/Detroit", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  } catch {
    return deadline.toUTCString();
  }
}

// "Rogue bought you a ticket — sign the waiver within 5 days to claim it."
// Never sent to the buyer about their own ticket.
async function sendTeamTicketOfferEmail(db, { holderUid, ticket, assignment, deadline, tz }) {
  if (!holderUid || holderUid === ticket.buyerUid) return;
  const profile = (await db.collection("users").doc(holderUid).get()).data() || {};
  if (!profile.email) return;
  const isChild = assignment.kind === "child";
  const buyer = ticket.buyerCallsign || "A player";
  const who = isChild ? assignment.assigneeCallsign : "you";
  const eventSnap = await db.collection("events").doc(ticket.eventId).get();
  const eventData = eventSnap.data() || {};
  const html = fillTemplate(teamTicketOfferTemplate, {
    "[HEADLINE]": escapeHtml(`${buyer} bought ${who} a ticket.`),
    "[INTRO_LINE]": isChild
      ? `Hey ${escapeHtml(profile.callsign || "there")} &mdash; ${escapeHtml(buyer)} bought <b>${escapeHtml(assignment.assigneeCallsign)}</b> a ticket to ${escapeHtml(ticket.eventTitle || "an event")} at ${escapeHtml(ticket.fieldName || "the field")}. To claim it, open Atlas and sign the guardian waiver for ${escapeHtml(assignment.assigneeCallsign)}. Can&rsquo;t make it? You can decline it in the app.`
      : `Hey ${escapeHtml(profile.callsign || "there")} &mdash; ${escapeHtml(buyer)} bought you a ticket to ${escapeHtml(ticket.eventTitle || "an event")} at ${escapeHtml(ticket.fieldName || "the field")}. To claim it, open Atlas and sign the field&rsquo;s waiver. Can&rsquo;t make it? You can decline it in the app.`,
    "[FIELD NAME]": escapeHtml(ticket.fieldName || "the field"),
    "[EVENT NAME]": escapeHtml(ticket.eventTitle || "the event"),
    "[EVENT DATE], [START TIME]": escapeHtml([formatEventDateForEmail(eventData.date || ticket.eventDate, eventData.endDate), formatTimeStrForEmail(eventData.startTime)].filter(Boolean).join(", ")),
    "[DEADLINE]": escapeHtml(formatDeadlineForEmail(deadline, tz)),
    "[CLAIM_URL]": `https://playerapp.airsoftatlas.app/?event=${encodeURIComponent(ticket.eventId)}`,
  });
  try {
    const resend = new Resend(resendApiKey.value());
    const { error } = await resend.emails.send({
      from: BOOKING_EMAIL_FROM,
      to: profile.email,
      subject: isChild ? `${buyer} bought ${assignment.assigneeCallsign} a ticket to ${ticket.eventTitle || "an event"}` : `${buyer} bought you a ticket to ${ticket.eventTitle || "an event"}`,
      html,
    });
    if (error) console.error("sendTeamTicketOfferEmail: Resend error:", error);
  } catch (err) {
    console.error("sendTeamTicketOfferEmail failed:", err);
  }
}

// --- Checkout --------------------------------------------------------------
export const createTeamTicketCheckout = onCall(
  { secrets: [stripeSecretKey], invoker: "public" },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in to buy tickets.");
    const uid = request.auth.uid;
    const eventId = request.data?.eventId;
    if (!eventId || typeof eventId !== "string") throw new HttpsError("invalid-argument", "Missing eventId.");
    let purchase;
    try {
      purchase = normalizeTeamPurchase({ quantity: request.data?.quantity, recipients: request.data?.recipients }, uid);
    } catch (err) {
      rethrowTeamError(err);
    }
    const db = getFirestore();
    const stripe = new Stripe(stripeSecretKey.value());
    const eventRef = db.collection("events").doc(eventId);
    const eventSnap = await eventRef.get();
    if (!eventSnap.exists) throw new HttpsError("not-found", "Event not found.");
    const eventData = eventSnap.data();
    if (eventData.canceled) throw new HttpsError("failed-precondition", "This event has been canceled.");
    if (isMajorEvent(eventData)) throw new HttpsError("failed-precondition", "Buying tickets for others isn't available for Major events yet.");
    const { fieldData, ownerId } = await resolveEventHost(db, eventData);
    assertSalesOpen(eventData, fieldData);
    if (!ownerId) throw new HttpsError("failed-precondition", "This field isn't set up to accept payments yet.");
    const ownerData = (await db.collection("owners").doc(ownerId).get()).data();
    if (ownerData?.deactivatedAt) throw new HttpsError("failed-precondition", "This host isn't taking bookings right now.");
    if (!ownerData?.payoutsEnabled || !ownerData?.stripeConnectAccountId) {
      throw new HttpsError("failed-precondition", "This field hasn't finished payment setup yet.");
    }
    const selectedChoiceId = typeof request.data?.selectedChoiceId === "string" ? request.data.selectedChoiceId : null;
    const { entryPriceCents, selectedChoice, resolved, priceTier } = resolveEntryPrice(eventData, selectedChoiceId, null, fieldData);
    if (resolved?.grouped) throw new HttpsError("failed-precondition", "Buying tickets for others isn't available for this event.");
    if (!entryPriceCents || entryPriceCents <= 0) {
      throw new HttpsError("failed-precondition", "Free events are one ticket per player — everyone books their own.");
    }

    // Every pick is checked now, so a bad one is fixed before paying.
    const buyerProfile = (await db.collection("users").doc(uid).get()).data() || {};
    const assignments = [];
    for (const r of purchase.recipients) {
      const a = await resolveTeamRecipient(db, { buyerUid: uid, buyerProfile, recipient: r, eventId, eventData, fieldData });
      await assertNoLiveTicket(db, eventId, a.assigneeKey);
      assignments.push(a);
    }
    if (new Set(assignments.map((a) => a.assigneeKey)).size !== assignments.length) {
      throw new HttpsError("invalid-argument", "The same person is picked twice.");
    }

    const perTicketFeeCents = computeStandardFee(entryPriceCents);
    const passFeeToPlayer = ownerData.feeModel !== "absorb";
    const { unitCents, totalCents, applicationFeeCents } = teamTicketTotals({ entryPriceCents, perTicketFeeCents, quantity: purchase.quantity, passFeeToPlayer });
    const draftId = teamDraftId({ buyerUid: uid, eventId, quantity: purchase.quantity, selectedChoiceId, priceTier, recipients: purchase.recipients });
    await db.collection("teamTicketDrafts").doc(draftId).set({
      buyerUid: uid,
      eventId,
      quantity: purchase.quantity,
      recipients: purchase.recipients,
      selectedChoiceId,
      createdAt: new Date(),
    });

    const placeName = eventData.fieldName || fieldData.name || "the field";
    const sessionParams = {
      mode: "payment",
      customer_email: request.auth.token?.email,
      line_items: [{
        price_data: {
          currency: "usd",
          product_data: {
            name: `${eventData.title} — tickets for others`,
            description: selectedChoice ? `Entry to ${eventData.title} at ${placeName} — ${selectedChoice.label}` : `Entry to ${eventData.title} at ${placeName}`,
          },
          unit_amount: unitCents,
        },
        quantity: purchase.quantity,
      }],
      payment_intent_data: {
        application_fee_amount: applicationFeeCents,
        transfer_data: { destination: ownerData.stripeConnectAccountId },
      },
      metadata: {
        kind: "teamTickets",
        firebaseUid: uid,
        eventId,
        ...(eventData.fieldId ? { fieldId: eventData.fieldId } : {}),
        quantity: String(purchase.quantity),
        entryPriceCents: String(entryPriceCents),
        perTicketFeeCents: String(perTicketFeeCents),
        bookingFeeCents: String(applicationFeeCents),
        passFeeToPlayer: passFeeToPlayer ? "true" : "false",
        expectedTotalCents: String(totalCents),
        draftId,
        ...(priceTier ? { priceTier } : {}),
        ...(selectedChoice ? { selectedChoiceLabel: String(selectedChoice.label).slice(0, 450) } : {}),
      },
      success_url: "https://playerapp.airsoftatlas.app/?booking=success&teamTickets=1",
      cancel_url: "https://playerapp.airsoftatlas.app/?booking=cancelled",
    };
    // Same prepay cutoff as createBookingCheckout.
    if (priceTier === "prepay") {
      const cutoffMs = dayOfPriceStartMs(eventData, eventStateOf(eventData, fieldData));
      const nowMs = Date.now();
      if (cutoffMs != null && cutoffMs < nowMs + 24 * 3600 * 1000) {
        sessionParams.expires_at = Math.floor(Math.max(cutoffMs, nowMs + 31 * 60 * 1000) / 1000);
      }
    }
    clampExpiryToSalesCutoff(sessionParams, eventData, fieldData);
    const idempotencyKey = `team-checkout:${draftId}`;
    let session;
    try {
      session = await stripe.checkout.sessions.create(sessionParams, { idempotencyKey });
    } catch (err) {
      if (err.type !== "StripeIdempotencyError") throw err;
      session = await stripe.checkout.sessions.create(sessionParams, { idempotencyKey: `${idempotencyKey}:retry:${Date.now()}` });
    }
    return { url: session.url };
  }
);

// --- Webhook: payment confirmed -> group + tickets --------------------------
async function handleTeamTicketsPaid(db, session) {
  const m = session.metadata || {};
  const uid = m.firebaseUid;
  const eventId = m.eventId;
  const quantity = Number(m.quantity);
  const entryPriceCents = Number(m.entryPriceCents);
  const perTicketFeeCents = Number(m.perTicketFeeCents);
  const passFeeToPlayer = m.passFeeToPlayer === "true";
  if (!uid || !eventId || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_TEAM_TICKETS || !(entryPriceCents > 0)) {
    console.error(`teamTickets webhook: bad metadata on session ${session.id}`);
    await recordPaymentIssue(db, session, { kind: "teamTickets", reason: "bad_metadata" });
    return;
  }
  // Payment data is untrusted until it adds up (project rule).
  const { totalCents, applicationFeeCents } = teamTicketTotals({ entryPriceCents, perTicketFeeCents, quantity, passFeeToPlayer });
  if (totalCents !== session.amount_total) {
    console.error(`teamTickets webhook: amount mismatch for session ${session.id} (uid ${uid}, event ${eventId}) — expected ${totalCents}, Stripe charged ${session.amount_total}. NO tickets created; needs manual review.`);
    await recordPaymentIssue(db, session, { kind: "teamTickets", reason: "amount_mismatch", expectedCents: totalCents });
    return;
  }
  const groupRef = db.collection("teamTicketGroups").doc(session.id);
  if ((await groupRef.get()).exists) return; // a retried webhook

  const eventRef = db.collection("events").doc(eventId);
  const eventData = (await eventRef.get()).data() || {};
  const { fieldData } = await resolveEventHost(db, eventData);
  const state = eventStateOf(eventData, fieldData);
  const closeMs = eventCloseMs(eventData, state);
  const buyerProfile = (await db.collection("users").doc(uid).get()).data() || {};
  const draft = m.draftId ? (await db.collection("teamTicketDrafts").doc(m.draftId).get()).data() : null;
  const picks = Array.isArray(draft?.recipients) ? draft.recipients.slice(0, quantity) : [];

  // Money is already taken, so a pick that's no longer valid (booked
  // themselves meanwhile, left the team) just stays unassigned for the
  // buyer to hand out — never a failure.
  const assignments = [];
  const seen = new Set();
  for (const r of picks) {
    try {
      const a = await resolveTeamRecipient(db, { buyerUid: uid, buyerProfile, recipient: r, eventId, eventData, fieldData });
      await assertNoLiveTicket(db, eventId, a.assigneeKey);
      if (seen.has(a.assigneeKey)) continue;
      seen.add(a.assigneeKey);
      assignments.push(a);
    } catch (err) {
      console.warn(`teamTickets webhook: pick not assigned (${session.id}):`, err?.message || err);
    }
  }

  const now = new Date();
  const deadline = new Date(acceptDeadlineMs(now.getTime(), closeMs));
  const voucherAfterAt = closeMs != null ? new Date(closeMs) : null;
  const base = {
    groupId: session.id,
    eventId,
    fieldId: eventData.fieldId ?? null,
    eventTitle: eventData.title || null,
    fieldName: eventData.fieldName || fieldData.name || null,
    eventDate: eventData.date || null,
    eventEndDate: eventData.endDate || null,
    buyerUid: uid,
    buyerCallsign: buyerProfile.callsign || "Player",
    entryPriceCents,
    perTicketFeeCents,
    passFeeToPlayer,
    priceTier: m.priceTier || null,
    selectedChoiceLabel: m.selectedChoiceLabel || null,
    acceptedAt: null,
    voucherId: null,
    createdAt: now,
    ...(voucherAfterAt ? { voucherAfterAt } : {}),
  };
  const ticketRefs = Array.from({ length: quantity }, () => db.collection("teamTickets").doc());
  const created = await db.runTransaction(async (t) => {
    const [groupSnap, freshEvent] = await Promise.all([t.get(groupRef), t.get(eventRef)]);
    if (groupSnap.exists) return null;
    t.set(groupRef, {
      buyerUid: uid,
      buyerCallsign: base.buyerCallsign,
      eventId,
      fieldId: base.fieldId,
      eventTitle: base.eventTitle,
      fieldName: base.fieldName,
      eventDate: base.eventDate,
      quantity,
      entryPriceCents,
      perTicketFeeCents,
      passFeeToPlayer,
      amountPaidCents: session.amount_total,
      bookingFeeCents: applicationFeeCents,
      priceTier: base.priceTier,
      selectedChoiceLabel: base.selectedChoiceLabel,
      stripeCheckoutSessionId: session.id,
      ticketIds: ticketRefs.map((r) => r.id),
      createdAt: now,
    });
    const out = [];
    ticketRefs.forEach((ref, i) => {
      const a = assignments[i];
      if (a) {
        t.set(ref, { ...base, ...ticketAssignmentFields(a, deadline, now) });
        t.set(db.collection("teamTicketHolders").doc(ref.id), holderDocFor(ref.id, base, a, deadline, now));
        out.push({ ticketId: ref.id, assignment: a });
      } else {
        t.set(ref, { ...base, status: "unassigned", assigneeKind: null, assigneeUid: null, assigneePublicId: null, assigneeCallsign: null, assigneeAvatarUrl: null, assigneeKey: null, assignedAt: null });
      }
    });
    t.update(eventRef, { bookedCount: (freshEvent.data()?.bookedCount || 0) + quantity });
    return out;
  });
  if (!created) return;
  const tz = timeZoneForState(state);
  for (const { ticketId, assignment } of created) {
    if (assignment.holderUid === uid) {
      // The buyer's own ticket (or their own child's): claim it straight away
      // when the waiver is already signed; otherwise it waits on their Home
      // screen like anyone else's.
      try {
        await acceptTeamTicketCore(db, ticketId, uid);
      } catch (err) {
        console.log(`teamTickets webhook: buyer's own ticket ${ticketId} left pending:`, err?.message || err);
      }
    } else {
      await sendTeamTicketOfferEmail(db, { holderUid: assignment.holderUid, ticket: base, assignment, deadline, tz });
    }
  }
}

// --- Claim ------------------------------------------------------------------
// Shared by acceptTeamTicket and the webhook (buyer's own ticket). Creates the
// recipient's booking (adult) or adds the child to the guardian's booking.
async function acceptTeamTicketCore(db, ticketId, callerUid, acks = {}) {
  const ticketRef = db.collection("teamTickets").doc(ticketId);
  const holderRef = db.collection("teamTicketHolders").doc(ticketId);
  const holder0 = await holderRef.get();
  if (!holder0.exists || holder0.data().holderUid !== callerUid) throw new HttpsError("not-found", "This ticket isn't waiting for you.");
  const h0 = holder0.data();
  const eventRef = db.collection("events").doc(h0.eventId);
  const eventData = (await eventRef.get()).data();
  if (!eventData) throw new HttpsError("not-found", "Event not found.");
  if (eventData.canceled) throw new HttpsError("failed-precondition", "This event has been canceled.");
  const { fieldData } = await resolveEventHost(db, eventData);
  assertEventStillOpen(eventData, fieldData);
  const eventId = h0.eventId;
  const bookingRef = eventRef.collection("bookings").doc(callerUid);
  const userBookingRef = db.collection("users").doc(callerUid).collection("bookings").doc(eventId);
  const isChild = h0.kind === "child";
  const depId = h0.dependentId;
  const youth = readYouthRules(fieldData);

  await db.runTransaction(async (t) => {
    const reads = [
      t.get(ticketRef),
      t.get(holderRef),
      t.get(bookingRef),
      t.get(db.collection("users").doc(callerUid)),
      eventData.waiver ? t.get(db.collection("waiverSignatures").doc(isChild ? `${callerUid}_${eventId}_${depId}` : `${callerUid}_${eventId}`)) : Promise.resolve(null),
      isChild ? t.get(db.collection("users").doc(callerUid).collection("dependents").doc(depId)) : Promise.resolve(null),
      isChild ? t.get(db.collection("waiverSignatures").doc(`${callerUid}_${eventId}_${depId}_absent`)) : Promise.resolve(null),
      isChild ? t.get(bookingRef.collection("attendeeDetails").doc(depId)) : Promise.resolve(null),
      hasVenueWaiver(eventData) ? t.get(db.collection("waiverSignatures").doc(venueSigId(callerUid, eventId, isChild ? depId : null))) : Promise.resolve(null),
    ];
    const [ticketSnap, holderSnap, bookingSnap, profileSnap, sigSnap, depSnap, absentSnap, attSnap, venueSnap] = await Promise.all(reads);
    if (!ticketSnap.exists || !holderSnap.exists) throw new HttpsError("not-found", "This ticket isn't waiting for you.");
    const ticket = ticketSnap.data();
    const holder = holderSnap.data();
    if (holder.holderUid !== callerUid || ticket.status !== "pending" || holder.status !== "pending") {
      throw new HttpsError("failed-precondition", "This ticket has already been claimed or handed back.");
    }
    const deadlineMs = ticket.deadlineAt?.toMillis?.() ?? 0;
    if (deadlineMs && deadlineMs < Date.now()) throw new HttpsError("failed-precondition", "The time to claim this ticket has run out — it went back to the buyer.");
    if (hasVenueWaiver(eventData) && !(venueSnap?.exists && venueSnap.data()?.waiverKind === "venue")) {
      throw new HttpsError("failed-precondition", "Sign the venue waiver first to claim this ticket.");
    }
    if (eventData.waiver && !sigSnap?.exists) throw new HttpsError("failed-precondition", "Sign the waiver first to claim this ticket.");
    const profileData = profileSnap.data() || {};
    const now = new Date();
    const perTicketPaid = ticket.entryPriceCents + (ticket.passFeeToPlayer ? ticket.perTicketFeeCents : 0);
    const moneyFields = {
      paid: true,
      paidByTeamTicket: true,
      teamTicketId: ticketId,
      purchasedBy: ticket.buyerUid,
      purchasedByCallsign: ticket.buyerCallsign || null,
      amountPaidCents: perTicketPaid,
      bookingFeeCents: ticket.perTicketFeeCents,
      entryPriceCents: ticket.entryPriceCents,
      priceTier: ticket.priceTier || null,
      selectedChoiceLabel: ticket.selectedChoiceLabel || null,
      selectedRentals: [],
    };

    if (!isChild) {
      if (bookingSnap.exists) throw new HttpsError("already-exists", "You're already booked for this event.");
      const checkInCode = await reserveBookingCode(t, db, eventId);
      writeBookingCode(t, db, { code: checkInCode, eventId, uid: callerUid, fieldId: eventData.fieldId ?? null, hostOwnerId: eventData.hostOwnerId || null, now });
      t.set(bookingRef, {
        uid: callerUid,
        fieldId: eventData.fieldId ?? null,
        teamId: profileData.teamId || null,
        callsign: profileData.callsign || "Player",
        avatarUrl: profileData.avatarUrl || null,
        bookedAt: now,
        ...moneyFields,
      });
      t.set(userBookingRef, {
        eventId,
        fieldId: eventData.fieldId ?? null,
        eventTitle: eventData.title || null,
        fieldName: eventData.fieldName || null,
        date: eventData.date || null,
        endDate: eventData.endDate || null,
        bookedAt: now,
        paid: true,
        paidByTeamTicket: true,
        purchasedByCallsign: ticket.buyerCallsign || null,
        selectedChoiceLabel: ticket.selectedChoiceLabel || null,
      });
    } else {
      if (!depSnap?.exists) throw new HttpsError("not-found", "That child profile no longer exists.");
      const d = depSnap.data();
      if (d.graduatedAt) throw new HttpsError("failed-precondition", `${d.callsign || "This child"} has their own Atlas account now.`);
      const age = ageOnDateServer(d.dob, eventData.date);
      if (age === null || age >= ADULT_AGE) throw new HttpsError("failed-precondition", `${d.callsign || "This child"} can't be booked as a child for this event.`);
      const youthStatus = childYouthStatus(age, youth);
      if (youthStatus.blocked) throw new HttpsError("failed-precondition", blockedMessage(d.callsign || "This child", youth));
      if (!hasValidPhone(profileData.phone)) {
        throw new HttpsError("failed-precondition", "Add a 10-digit phone number (with area code) in My Account first — the field needs a way to reach you.");
      }
      if (attSnap?.exists) throw new HttpsError("already-exists", `${d.callsign || "This child"} is already booked for this event.`);
      const existing = bookingSnap.exists ? bookingSnap.data() : null;
      const guardianPlaying = existing ? existing.guardianPlaying !== false : false;
      if (!guardianPlaying && absentSnap?.data()?.guardianAbsent !== true) {
        throw new HttpsError("failed-precondition", "Tick \"I'm not playing\" to confirm you're claiming this ticket for your child only.");
      }
      // Youth rules (2026-11-28): same ticks as a booking, at claim time.
      const onSite = guardianPlaying || acks.guardianOnSite === true || existing?.guardianOnSite === true;
      if (youthStatus.needsGuardian && !onSite) {
        throw new HttpsError("failed-precondition", `${d.callsign || "This child"} needs their legal guardian on site. Tick "I'll be on site for the whole event" to claim this ticket.`);
      }
      if (youthStatus.needsFullFace && acks.fullFaceAck !== true) {
        throw new HttpsError("failed-precondition", "Please confirm the full face protection requirement to claim this ticket.");
      }
      const prevCount = existing ? Math.max(guardianPlaying ? 1 : 0, existing.attendeeCount || 1) : 0;
      if (prevCount + 1 > MAX_ATTENDEES_PER_BOOKING) {
        throw new HttpsError("failed-precondition", `A booking can hold up to ${MAX_ATTENDEES_PER_BOOKING} people — ${d.callsign || "this child"} doesn't fit on yours.`);
      }
      const snapshot = {
        id: depId,
        guardianAbsentAckId: guardianPlaying ? null : (absentSnap?.exists ? absentSnap.id : null),
        fullName: d.fullName,
        callsign: d.callsign,
        dob: d.dob,
        avatar: d.avatar || null,
        avatarUrl: d.avatarUrl || null,
        waiverSignatureId: sigSnap?.exists ? sigSnap.id : null,
        waiverVersion: sigSnap?.data()?.waiverVersion || null,
        guardianNoticeVersion: sigSnap?.data()?.guardianNoticeVersion || null,
        venueWaiverSignatureId: venueSnap?.exists ? venueSnap.id : null,
        venueWaiverVersion: venueSnap?.data()?.waiverVersion || null,
        needsGuardian: youthStatus.needsGuardian,
        fullFace: youthStatus.needsFullFace,
      };
      // Reads (the check-in code reservation) must all happen before writes.
      const childCheckInCode = existing ? null : await reserveBookingCode(t, db, eventId);
      writeAttendeeDetails(t, bookingRef, callerUid, profileData, [snapshot], guardianPlaying);
      // Which ticket paid for this child — private (attendeeDetails), so a
      // later "can't make it" knows what to undo. (A second write to the
      // same doc in one transaction is applied in order.)
      t.set(bookingRef.collection("attendeeDetails").doc(depId), { teamTicketId: ticketId, purchasedBy: ticket.buyerUid, purchasedByCallsign: ticket.buyerCallsign || null }, { merge: true });
      if (existing) {
        const attendees = Array.isArray(existing.attendees) && existing.attendees.length > 0
          ? existing.attendees
          : (guardianPlaying ? [{ kind: "adult", callsign: existing.callsign || profileData.callsign || "Player" }] : []);
        const update = {
          attendees: [...attendees, {
            kind: "minor",
            callsign: d.callsign || "Child",
            ...(youthStatus.needsGuardian ? { guardianOnSite: true } : {}),
            ...(youthStatus.needsFullFace ? { fullFace: true } : {}),
          }],
          attendeeCount: prevCount + 1,
          ...(!guardianPlaying && youthStatus.needsGuardian ? { guardianOnSite: true } : {}),
          ...(youthStatus.needsFullFace ? { fullFaceAckVersion: FULL_FACE_ACK_VERSION } : {}),
        };
        t.update(bookingRef, { ...update, teamTicketChildCount: (existing.teamTicketChildCount || 0) + 1 });
        t.set(userBookingRef, update, { merge: true });
      } else {
        writeBookingCode(t, db, { code: childCheckInCode, eventId, uid: callerUid, fieldId: eventData.fieldId ?? null, hostOwnerId: eventData.hostOwnerId || null, now });
        t.set(bookingRef, {
          uid: callerUid,
          fieldId: eventData.fieldId ?? null,
          teamId: profileData.teamId || null,
          callsign: profileData.callsign || "Player",
          avatarUrl: profileData.avatarUrl || null,
          bookedAt: now,
          ...moneyFields,
          teamTicketChildCount: 1,
          ...attendeePublicFields(profileData, [snapshot], false),
        });
        t.set(userBookingRef, {
          eventId,
          fieldId: eventData.fieldId ?? null,
          eventTitle: eventData.title || null,
          fieldName: eventData.fieldName || null,
          date: eventData.date || null,
          endDate: eventData.endDate || null,
          bookedAt: now,
          paid: true,
          paidByTeamTicket: true,
          purchasedByCallsign: ticket.buyerCallsign || null,
          selectedChoiceLabel: ticket.selectedChoiceLabel || null,
          ...attendeePublicFields(profileData, [snapshot], false),
        });
      }
    }
    // Seats were counted at purchase — nothing to add to bookedCount.
    t.update(ticketRef, { status: "accepted", acceptedAt: now, deadlineAt: FieldValue.delete(), voucherAfterAt: FieldValue.delete() });
    t.update(holderRef, { status: "accepted", acceptedAt: now, deadlineAt: FieldValue.delete() });
  });
}

export const acceptTeamTicket = onCall({ invoker: "public" }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  const ticketId = request.data?.ticketId;
  if (typeof ticketId !== "string" || !ticketId) throw new HttpsError("invalid-argument", "Missing ticket.");
  await acceptTeamTicketCore(getFirestore(), ticketId, request.auth.uid, readYouthAcks(request.data));
  return { accepted: true };
});

// --- Hand back ----------------------------------------------------------------
// A pending ticket declined, or a claimed one given back ("can't make it"):
// either way it becomes a voucher for the buyer (decided 2026-10-30).
export const returnTeamTicket = onCall({ invoker: "public" }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  const uid = request.auth.uid;
  const ticketId = request.data?.ticketId;
  if (typeof ticketId !== "string" || !ticketId) throw new HttpsError("invalid-argument", "Missing ticket.");
  const db = getFirestore();
  const ticketRef = db.collection("teamTickets").doc(ticketId);
  const holderRef = db.collection("teamTicketHolders").doc(ticketId);
  const holder0 = await holderRef.get();
  if (!holder0.exists || holder0.data().holderUid !== uid) throw new HttpsError("not-found", "This ticket isn't yours to hand back.");
  const h0 = holder0.data();
  const eventRef = db.collection("events").doc(h0.eventId);
  const eventData = (await eventRef.get()).data() || {};
  if (eventData.canceled) throw new HttpsError("failed-precondition", "This event was canceled — the buyer already has a voucher.");
  const { fieldData } = await resolveEventHost(db, eventData);
  if (h0.status === "accepted") assertEventStillOpen(eventData, fieldData);
  const ticket0 = (await ticketRef.get()).data();
  if (!ticket0) throw new HttpsError("not-found", "Ticket not found.");
  const now = new Date();
  const expiresAt = await voucherExpiryFor(db, ticket0, now);
  const bookingRef = eventRef.collection("bookings").doc(uid);
  const userBookingRef = db.collection("users").doc(uid).collection("bookings").doc(h0.eventId);
  const isChild = h0.kind === "child";
  const voucherRef = db.collection("users").doc(ticket0.buyerUid).collection("vouchers").doc();

  const was = await db.runTransaction(async (t) => {
    const [ticketSnap, holderSnap, freshEvent, bookingSnap, attSnap] = await Promise.all([
      t.get(ticketRef),
      t.get(holderRef),
      t.get(eventRef),
      t.get(bookingRef),
      isChild ? t.get(bookingRef.collection("attendeeDetails").doc(h0.dependentId)) : Promise.resolve(null),
    ]);
    const ticket = ticketSnap.data();
    const holder = holderSnap.data();
    if (!ticket || !holder || holder.holderUid !== uid || !["pending", "accepted"].includes(ticket.status) || ticket.status !== holder.status) {
      throw new HttpsError("failed-precondition", "This ticket has already been handed back.");
    }
    if (ticket.status === "accepted") {
      if (!isChild) {
        if (bookingSnap.exists && bookingSnap.data().teamTicketId === ticketId) {
          t.delete(bookingRef);
          t.delete(userBookingRef);
        }
      } else if (bookingSnap.exists && attSnap?.exists && attSnap.data().teamTicketId === ticketId) {
        const b = bookingSnap.data();
        const callsign = attSnap.data().callsign;
        const attendees = Array.isArray(b.attendees) ? [...b.attendees] : [];
        const idx = attendees.findIndex((a) => a.kind === "minor" && a.callsign === callsign);
        if (idx >= 0) attendees.splice(idx, 1);
        const remaining = Math.max(0, (b.attendeeCount || 1) - 1);
        t.delete(attSnap.ref);
        if (remaining === 0) {
          t.delete(bookingRef);
          t.delete(userBookingRef);
        } else {
          const update = { attendees, attendeeCount: remaining };
          t.update(bookingRef, { ...update, teamTicketChildCount: Math.max(0, (b.teamTicketChildCount || 1) - 1) });
          t.set(userBookingRef, update, { merge: true });
        }
      }
    }
    t.set(voucherRef, teamTicketVoucherData(ticketId, ticket, expiresAt, now));
    t.update(ticketRef, { status: "vouchered", voucherId: voucherRef.id, voucheredAt: now, voucheredReason: ticket.status === "accepted" ? "given_back" : "declined", deadlineAt: FieldValue.delete(), voucherAfterAt: FieldValue.delete() });
    t.delete(holderRef);
    t.update(eventRef, { bookedCount: Math.max(0, (freshEvent.data()?.bookedCount || 0) - 1) });
    const who = ticket.assigneeCallsign || "A player";
    t.set(db.collection("users").doc(ticket.buyerUid).collection("cancellationNotices").doc(), teamNotice({
      type: "team_ticket_returned",
      title: ticket.status === "accepted" ? `${who} can't make it` : `${who} declined their ticket`,
      message: `The ticket you bought ${who} for "${ticket.eventTitle || "your event"}" is now a ${fmtUsd(ticket.entryPriceCents)} voucher for ${ticket.fieldName || "that field"}. You can use it yourself or give it to another player from your Profile.`,
      eventId: ticket.eventId,
      eventTitle: ticket.eventTitle || null,
      fieldId: ticket.fieldId ?? null,
      fieldName: ticket.fieldName || null,
      voucherId: voucherRef.id,
      voucherAmountCents: ticket.entryPriceCents,
    }));
    return ticket.status;
  });
  return { returned: true, was };
});

// --- Buyer: hand out / take back ---------------------------------------------
export const assignTeamTicket = onCall({ invoker: "public", secrets: [resendApiKey] }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  const uid = request.auth.uid;
  const ticketId = request.data?.ticketId;
  if (typeof ticketId !== "string" || !ticketId) throw new HttpsError("invalid-argument", "Missing ticket.");
  let recipient = null;
  if (request.data?.recipient != null) {
    try {
      recipient = normalizeRecipient(request.data.recipient);
    } catch (err) {
      rethrowTeamError(err);
    }
  }
  const db = getFirestore();
  const ticketRef = db.collection("teamTickets").doc(ticketId);
  const holderRef = db.collection("teamTicketHolders").doc(ticketId);
  const ticket0 = (await ticketRef.get()).data();
  if (!ticket0 || ticket0.buyerUid !== uid) throw new HttpsError("not-found", "Ticket not found.");
  if (!["unassigned", "pending"].includes(ticket0.status)) throw new HttpsError("failed-precondition", ticket0.status === "accepted" ? "This ticket has been claimed already." : "This ticket is now a voucher.");
  const eventData = (await db.collection("events").doc(ticket0.eventId).get()).data() || {};
  if (eventData.canceled) throw new HttpsError("failed-precondition", "This event has been canceled.");
  const { fieldData } = await resolveEventHost(db, eventData);
  assertEventStillOpen(eventData, fieldData);

  let assignment = null;
  if (recipient) {
    const buyerProfile = (await db.collection("users").doc(uid).get()).data() || {};
    assignment = await resolveTeamRecipient(db, { buyerUid: uid, buyerProfile, recipient, eventId: ticket0.eventId, eventData, fieldData });
    await assertNoLiveTicket(db, ticket0.eventId, assignment.assigneeKey, ticketId);
  }
  const state = eventStateOf(eventData, fieldData);
  const now = new Date();
  const deadline = new Date(acceptDeadlineMs(now.getTime(), eventCloseMs(eventData, state)));
  await db.runTransaction(async (t) => {
    const [ticketSnap, holderSnap] = await Promise.all([t.get(ticketRef), t.get(holderRef)]);
    const ticket = ticketSnap.data();
    if (!ticket || !["unassigned", "pending"].includes(ticket.status)) throw new HttpsError("failed-precondition", "This ticket changed — refresh and try again.");
    if (ticket.status === "pending" && holderSnap.exists && holderSnap.data().status !== "pending") {
      throw new HttpsError("failed-precondition", "This ticket has been claimed already.");
    }
    if (holderSnap.exists) t.delete(holderRef);
    if (assignment) {
      t.update(ticketRef, ticketAssignmentFields(assignment, deadline, now));
      t.set(holderRef, holderDocFor(ticketId, ticket, assignment, deadline, now));
    } else {
      t.update(ticketRef, UNASSIGN_FIELDS);
    }
  });
  if (assignment) await sendTeamTicketOfferEmail(db, { holderUid: assignment.holderUid, ticket: ticket0, assignment, deadline, tz: timeZoneForState(state) });
  return { status: assignment ? "pending" : "unassigned", deadlineAtMs: assignment ? deadline.getTime() : null };
});

// Callsign search for the "who's this ticket for" picker. Adults by callsign
// prefix (never by email — this is player-to-player, so it mustn't reveal
// whether an email has an account), the buyer's own children, and public
// child profiles on one of the buyer's teams. includeChildren:false for
// giving a voucher (a child can't hold one).
export const searchTeamTicketRecipients = onCall({ invoker: "public" }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  const uid = request.auth.uid;
  const q = String(request.data?.query || "").trim().slice(0, 40);
  const includeChildren = request.data?.includeChildren !== false;
  const db = getFirestore();
  const results = [];
  const lower = q.toLowerCase();
  if (q.length >= 2) {
    const ids = new Set();
    const snaps = await Promise.all(
      callsignVariants(q).map((v) => db.collection("publicProfiles").where("callsign", ">=", v).where("callsign", "<", v + "").limit(10).get())
    );
    for (const s of snaps) s.docs.forEach((d) => ids.add(d.id));
    ids.delete(uid);
    const list = [...ids].slice(0, 10);
    if (list.length) {
      const [userSnaps, profSnaps] = await Promise.all([
        db.getAll(...list.map((id) => db.collection("users").doc(id))),
        db.getAll(...list.map((id) => db.collection("publicProfiles").doc(id))),
      ]);
      list.forEach((id, i) => {
        if (!userSnaps[i].exists) return;
        const p = profSnaps[i].data() || {};
        results.push({ kind: "player", uid: id, callsign: p.callsign || "Player", avatarUrl: p.avatarUrl || null, teamName: p.teamName || null });
      });
    }
  }
  if (includeChildren) {
    const own = await db.collection("users").doc(uid).collection("dependents").get();
    own.docs.forEach((d) => {
      const c = d.data();
      if (c.graduatedAt) return;
      if (q && !String(c.callsign || "").toLowerCase().startsWith(lower)) return;
      results.push({ kind: "ownChild", dependentId: d.id, callsign: c.callsign || "Child", avatarUrl: c.avatarUrl || null, yourChild: true });
    });
    if (q.length >= 1) {
      const teamIds = [...(await teamIdsOf(db, uid))].slice(0, 20);
      const memberSnaps = await Promise.all(teamIds.map((tid) => db.collection("teams").doc(tid).collection("members").where("kind", "==", "child").get()));
      const seen = new Set();
      memberSnaps.forEach((s, i) => s.docs.forEach((d) => {
        const m = d.data();
        if (seen.has(d.id) || !String(m.callsign || "").toLowerCase().startsWith(lower)) return;
        seen.add(d.id);
        results.push({ kind: "child", publicId: d.id, callsign: m.callsign || "Player", avatarUrl: m.avatarUrl || null, teamId: teamIds[i] });
      }));
    }
  }
  results.sort((a, b) => String(a.callsign).localeCompare(String(b.callsign)));
  return { results: results.slice(0, 25) };
});

// --- Give a team-ticket voucher to another player -----------------------------
export const giveTeamTicketVoucher = onCall({ invoker: "public" }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  const uid = request.auth.uid;
  const voucherId = request.data?.voucherId;
  const toUid = request.data?.toUid;
  if (typeof voucherId !== "string" || !voucherId || typeof toUid !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(toUid)) {
    throw new HttpsError("invalid-argument", "Missing voucher or player.");
  }
  if (toUid === uid) throw new HttpsError("invalid-argument", "That's you — pick another player.");
  const db = getFirestore();
  const [toUser, toPub, me] = await Promise.all([
    db.collection("users").doc(toUid).get(),
    db.collection("publicProfiles").doc(toUid).get(),
    db.collection("users").doc(uid).get(),
  ]);
  if (!toUser.exists) throw new HttpsError("not-found", "That player doesn't have an Atlas account.");
  const toCallsign = toPub.data()?.callsign || toUser.data()?.callsign || "Player";
  const myCallsign = me.data()?.callsign || "A player";
  const fromRef = db.collection("users").doc(uid).collection("vouchers").doc(voucherId);
  const toRef = db.collection("users").doc(toUid).collection("vouchers").doc();
  await db.runTransaction(async (t) => {
    const snap = await t.get(fromRef);
    const v = snap.data();
    if (!v) throw new HttpsError("not-found", "Voucher not found.");
    if (v.source !== "teamTicket") throw new HttpsError("failed-precondition", "Only vouchers from tickets you bought for others can be given away.");
    if (v.status !== "active" || v.redeemedAt || v.amountCents !== v.originalAmountCents) throw new HttpsError("failed-precondition", "Only an unused voucher can be given away, and only whole.");
    if (v.expiresAt && v.expiresAt.toDate() < new Date()) throw new HttpsError("failed-precondition", "This voucher has expired.");
    const now = new Date();
    t.set(toRef, {
      ...v,
      issuedAt: now,
      givenByUid: uid,
      givenByCallsign: myCallsign,
      givenFromVoucherId: voucherId,
    });
    t.update(fromRef, { status: "given", givenToUid: toUid, givenToCallsign: toCallsign, givenAt: now, givenVoucherId: toRef.id });
    t.set(db.collection("users").doc(toUid).collection("cancellationNotices").doc(), teamNotice({
      type: "voucher_given",
      title: `${myCallsign} gave you a voucher`,
      message: `You've got a ${fmtUsd(v.amountCents)} voucher for ${v.fieldName || "a field"} — good for a future event there. It'll show up as an option when you book.`,
      fieldId: v.fieldId ?? null,
      fieldName: v.fieldName || null,
      voucherId: toRef.id,
      voucherAmountCents: v.amountCents,
    }));
  });
  return { given: true, toCallsign };
});

// --- Sweep: deadlines and after-the-event vouchers ------------------------------
// Every 15 minutes. (1) Tickets still not claimed when the event closes become
// vouchers for the buyer. (2) Pending tickets past their 5-day deadline go
// back to the buyer, unassigned. One notice per buyer per event for each.
// Single-field range queries only (voucherAfterAt / deadlineAt are deleted
// once they no longer apply), so no composite index is needed.
export const sweepTeamTickets = onSchedule(
  { schedule: "every 15 minutes", timeZone: "America/Detroit", timeoutSeconds: 300 },
  async () => {
    const db = getFirestore();
    const now = new Date();

    const due = await db.collection("teamTickets").where("voucherAfterAt", "<=", now).limit(300).get();
    const byEvent = new Map();
    for (const d of due.docs) {
      const tk = d.data();
      if (tk.status !== "unassigned" && tk.status !== "pending") continue;
      if (!byEvent.has(tk.eventId)) byEvent.set(tk.eventId, []);
      byEvent.get(tk.eventId).push(d);
    }
    for (const [eventId, docs] of byEvent) {
      const expiresAt = await voucherExpiryFor(db, docs[0].data(), now);
      const perBuyer = new Map();
      for (let i = 0; i < docs.length; i += 100) {
        const batch = db.batch();
        let freed = 0;
        for (const d of docs.slice(i, i + 100)) {
          const tk = d.data();
          const vRef = db.collection("users").doc(tk.buyerUid).collection("vouchers").doc();
          batch.set(vRef, teamTicketVoucherData(d.id, tk, expiresAt, now));
          batch.update(d.ref, { status: "vouchered", voucherId: vRef.id, voucheredAt: now, voucheredReason: "unclaimed", deadlineAt: FieldValue.delete(), voucherAfterAt: FieldValue.delete() });
          batch.delete(db.collection("teamTicketHolders").doc(d.id));
          freed += 1;
          const agg = perBuyer.get(tk.buyerUid) || { count: 0, cents: 0, tk };
          agg.count += 1;
          agg.cents += tk.entryPriceCents;
          perBuyer.set(tk.buyerUid, agg);
        }
        batch.update(db.collection("events").doc(eventId), { bookedCount: FieldValue.increment(-freed) });
        await batch.commit();
      }
      for (const [buyerUid, agg] of perBuyer) {
        await db.collection("users").doc(buyerUid).collection("cancellationNotices").add(teamNotice({
          type: "team_tickets_vouchered",
          title: agg.count === 1 ? "An unclaimed ticket is now a voucher" : `${agg.count} unclaimed tickets are now vouchers`,
          message: `Nobody claimed ${agg.count === 1 ? "one of the tickets" : `${agg.count} of the tickets`} you bought for "${agg.tk.eventTitle || "your event"}". You've got ${agg.count === 1 ? `a ${fmtUsd(agg.tk.entryPriceCents)} voucher` : `${agg.count} vouchers (${fmtUsd(agg.cents)} total)`} for ${agg.tk.fieldName || "that field"} — use them yourself or give them to other players from your Profile.`,
          eventId,
          eventTitle: agg.tk.eventTitle || null,
          fieldId: agg.tk.fieldId ?? null,
          fieldName: agg.tk.fieldName || null,
          voucherAmountCents: agg.cents,
        }));
      }
    }

    const lapsed = await db.collection("teamTickets").where("deadlineAt", "<=", now).limit(300).get();
    const lapsedPerBuyer = new Map();
    for (const d of lapsed.docs) {
      const ok = await db.runTransaction(async (t) => {
        const [snap, holder] = await Promise.all([t.get(d.ref), t.get(db.collection("teamTicketHolders").doc(d.id))]);
        const tk = snap.data();
        if (!tk || tk.status !== "pending") {
          if (tk && tk.deadlineAt) t.update(d.ref, { deadlineAt: FieldValue.delete() });
          return null;
        }
        if (holder.exists) t.delete(holder.ref);
        t.update(d.ref, UNASSIGN_FIELDS);
        return tk;
      });
      if (!ok) continue;
      const key = `${ok.buyerUid}|${ok.eventId}`;
      const agg = lapsedPerBuyer.get(key) || { names: [], tk: ok };
      agg.names.push(ok.assigneeCallsign || "A player");
      lapsedPerBuyer.set(key, agg);
    }
    for (const [key, agg] of lapsedPerBuyer) {
      const buyerUid = key.split("|")[0];
      await db.collection("users").doc(buyerUid).collection("cancellationNotices").add(teamNotice({
        type: "team_ticket_lapsed",
        title: agg.names.length === 1 ? "A ticket came back to you" : `${agg.names.length} tickets came back to you`,
        message: `${joinNames(agg.names)} didn't claim ${agg.names.length === 1 ? "the ticket" : "their tickets"} you bought for "${agg.tk.eventTitle || "your event"}" in time. ${agg.names.length === 1 ? "It's" : "They're"} yours to hand to someone else — open the event to reassign. Anything still unclaimed when the event ends becomes a voucher for you.`,
        eventId: agg.tk.eventId,
        eventTitle: agg.tk.eventTitle || null,
        fieldId: agg.tk.fieldId ?? null,
        fieldName: agg.tk.fieldName || null,
      }));
    }
  }
);

// ===========================================================================
// Player Trading Cards (2026-11-08) — helpers in cards.js, scope in project
// doc claude/atlas-trading-cards-scope.md. Open to every signed-in
// player since 2026-11-26 (was a beta gated by CARD_BETA_UIDS / cardBeta docs).
// ===========================================================================

const PLAYERS_COUNTER = "players";

// Was the beta check (code list or a cardBeta/{uid} doc). Since 2026-11-26
// every signed-in player is allowed; kept so the call sites don't change.
async function cardBetaAllowed(_db, uid) {
  return cards.isCardBeta(uid);
}

// Next number from the all-time counter, inside a transaction. Returns null
// when the counter hasn't been created yet (the backfill script creates it;
// until then nobody is numbered, so new sign-ups can't collide with it).
async function takeNextSerial(t, db) {
  const ref = db.collection("counters").doc(PLAYERS_COUNTER);
  const snap = await t.get(ref);
  if (!snap.exists) return null;
  const next = (snap.data().total || 0) + 1;
  t.update(ref, { total: next, updatedAt: FieldValue.serverTimestamp() });
  return next;
}

// New adult public profile → next serial number.
export const assignCardSerial = onDocumentCreated("publicProfiles/{uid}", async (event) => {
  const db = getFirestore();
  const ref = db.collection("publicProfiles").doc(event.params.uid);
  await db.runTransaction(async (t) => {
    const snap = await t.get(ref);
    if (!snap.exists || Number.isInteger(snap.data().signupNumber)) return;
    const n = await takeNextSerial(t, db);
    if (n != null) t.update(ref, { signupNumber: n });
  });
});

// A public child's number is kept server-side under childCardSerials (no
// client access), so turning the profile off and on again keeps it — the
// public doc and its random id are deleted when it goes private.
async function assignChildSerial(db, guardianUid, dependentId, publicId) {
  const keepRef = db.collection("childCardSerials").doc(`${guardianUid}_${dependentId}`);
  const pubRef = db.collection("childPublicProfiles").doc(publicId);
  await db.runTransaction(async (t) => {
    const [kept, pub] = await Promise.all([t.get(keepRef), t.get(pubRef)]);
    if (!pub.exists) return;
    let n = kept.exists ? kept.data().signupNumber : null;
    if (!Number.isInteger(n)) {
      n = await takeNextSerial(t, db);
      if (n == null) return;
      t.set(keepRef, { signupNumber: n, assignedAt: FieldValue.serverTimestamp() });
    }
    if (pub.data().signupNumber !== n) t.update(pubRef, { signupNumber: n });
  });
}

async function computeAdultStats(db, uid) {
  const [snap, patches] = await Promise.all([
    db.collection("users").doc(uid).collection("bookings").where("checkedIn", "==", true).get(),
    db.collection("users").doc(uid).collection("patches").count().get(),
  ]);
  return { ...cards.adultCardStats(snap.docs.map((d) => d.data())), patches: patches.data().count || 0 };
}

async function computeChildStats(db, guardianUid, dependentId) {
  const snap = await db.collection("users").doc(guardianUid).collection("bookings").where("checkedIn", "==", true).get();
  const rows = [];
  for (const d of snap.docs) {
    const b = d.data();
    if ((b.attendeeCount || 1) <= 1 && b.guardianPlaying !== false) continue; // no children on it
    const eventId = b.eventId || d.id;
    const det = await db.collection("events").doc(eventId).collection("bookings").doc(guardianUid).collection("attendeeDetails").doc(dependentId).get().catch(() => null);
    if (det?.exists) rows.push(b);
  }
  const patches = await db.collection("users").doc(guardianUid).collection("dependents").doc(dependentId).collection("childPatches").count().get();
  return { ...cards.childCardStats(rows), patches: patches.data().count || 0 };
}

// Rank v2: work out a card's rank from what's on its public doc and write it
// if it changed. Hand-set ranks (Legendary, Diamond, Founder) always win.
// Hand-given ranks: cardRankOverrides/{id} (set by scripts/set-card-rank.mjs),
// else the code list cards.TIER_OVERRIDES.
async function rankOverrideFor(db, id) {
  const o = await db.collection("cardRankOverrides").doc(id).get().catch(() => null);
  const r = o?.exists ? o.data().rank : null;
  // Since 2026-11-26 this can also be an earnable rank (a minimum; see finalRank).
  return cards.isStoredGivenRank(r) ? r : cards.TIER_OVERRIDES[id];
}

async function recomputeRank(db, kind, id) {
  const ref = db.collection(kind === "child" ? "childPublicProfiles" : "publicProfiles").doc(id);
  const snap = await ref.get();
  if (!snap.exists) return null;
  const d = snap.data();
  const handGiven = await rankOverrideFor(db, id);
  const rank = cards.finalRank({
    earned: cards.earnedRank(cards.rankInputs(d), kind),
    override: handGiven,
    floor: d.rankFloor,
    founder: kind !== "child" && id === cards.FOUNDER_UID,
  });
  if (d.cardTier !== rank || d.cardTitle) await ref.update({ cardTier: rank, cardTitle: null, rankChangedAt: FieldValue.serverTimestamp() });
  return rank;
}

async function refreshStatsFor(db, guardianUid) {
  const pubRef = db.collection("publicProfiles").doc(guardianUid);
  const pub = await pubRef.get();
  if (pub.exists) {
    const stats = await computeAdultStats(db, guardianUid);
    if (!cards.sameStats(stats, pub.data().cardStats)) await pubRef.update({ cardStats: stats });
    await recomputeRank(db, "adult", guardianUid);
  }
  const ptrs = await db.collection("users").doc(guardianUid).collection("childPublic").get();
  for (const p of ptrs.docs) {
    const childRef = db.collection("childPublicProfiles").doc(p.data().publicId);
    const child = await childRef.get();
    if (!child.exists) continue;
    const stats = await computeChildStats(db, guardianUid, p.id);
    if (!cards.sameStats(stats, child.data().cardStats)) await childRef.update({ cardStats: stats });
    await recomputeRank(db, "child", p.data().publicId);
  }
}

// Patches count toward Rare and Epic: a patch added or removed refreshes the
// player's card (adult) or their public kids' cards (child patches).
export const refreshCardPatches = onDocumentWritten("users/{uid}/patches/{patchId}", async (event) => {
  const had = !!event.data?.before?.exists, has = !!event.data?.after?.exists;
  if (had === has) return;
  await refreshStatsFor(getFirestore(), event.params.uid);
});
export const refreshChildCardPatches = onDocumentWritten("users/{uid}/dependents/{depId}/childPatches/{patchId}", async (event) => {
  const had = !!event.data?.before?.exists, has = !!event.data?.after?.exists;
  if (had === has) return;
  await refreshStatsFor(getFirestore(), event.params.uid);
});

// Ops / Fields on the card follow check-ins. Every check-in path writes the
// player's mirror booking, so that's the one trigger.
export const refreshCardStats = onDocumentWritten("users/{uid}/bookings/{eventId}", async (event) => {
  const before = event.data?.before?.data() || null;
  const after = event.data?.after?.data() || null;
  if (!!before?.checkedIn === !!after?.checkedIn) return;
  await refreshStatsFor(getFirestore(), event.params.uid);
});

// Who owns a card. kind "adult": publicProfiles/{uid}; kind "child":
// childPublicProfiles/{publicId} + the server-only guardian link.
async function loadCardOwner(db, kind, id) {
  if (kind === "child") {
    const [pub, link] = await Promise.all([
      db.collection("childPublicProfiles").doc(id).get(),
      db.collection("childPublicLinks").doc(id).get(),
    ]);
    if (!pub.exists || !link.exists) return null;
    return { ref: pub.ref, data: pub.data(), guardianUid: link.data().guardianUid, dependentId: link.data().dependentId || null };
  }
  const pub = await db.collection("publicProfiles").doc(id).get();
  return pub.exists ? { ref: pub.ref, data: pub.data(), guardianUid: null } : null;
}

// { childPublicId? } → { token, expiresAtMs }. Shows a card for collecting.
// Your own card, or one of your public children's (from your app — kids have
// no login). Refuses without a photo (Michael: no photo, can't share).
export const issueCardToken = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  const uid = request.auth.uid;
  const db = getFirestore();
  if (!(await cardBetaAllowed(db, uid))) throw new HttpsError("permission-denied", cards.collectMessage("not-beta"));
  const childPublicId = request.data?.childPublicId || null;
  let ownerKind = "adult", ownerId = uid;
  if (childPublicId) {
    if (typeof childPublicId !== "string" || !/^c[0-9a-f]{24}$/.test(childPublicId)) throw new HttpsError("invalid-argument", "Unknown card.");
    ownerKind = "child"; ownerId = childPublicId;
  }
  const owner = await loadCardOwner(db, ownerKind, ownerId);
  if (!owner) throw new HttpsError("not-found", ownerKind === "child" ? "That child profile isn't public." : "Profile not found.");
  if (ownerKind === "child" && owner.guardianUid !== uid) throw new HttpsError("permission-denied", "That isn't your child's card.");
  // Your own card can only be shown once you've said yes to the current
  // likeness consent (setCardConsent). Kids' cards (2026-12-13): only once
  // the parent has given the current child consent (setChildConsent), which
  // also covers children made public before it existed.
  if (ownerKind === "child" && !(owner.dependentId && await hasChildConsent(db, uid, owner.dependentId))) {
    throw new HttpsError("failed-precondition", CHILD_CONSENT_NEEDED, { needsConsent: true });
  }
  if (ownerKind === "adult") {
    const consent = await db.collection("cardConsents").doc(uid).get();
    if (!cards.consentIsCurrentIn(consent.exists ? consent.data() : null)) {
      throw new HttpsError("failed-precondition", "Give Atlas permission to use your likeness on your card first (Profile → My Card).");
    }
  }
  // Cards never fall back to the profile photo (2026-11-26).
  const photo = owner.data.cardPhotoUrl;
  if (!photo) throw new HttpsError("failed-precondition", "Add a card photo to share your card.");
  const token = cards.newShareToken(randomBytes);
  const expiresAtMs = Date.now() + cards.SHARE_TTL_MS;
  // Only the public id goes in here — never a parent uid or dependent id.
  await db.collection("cardShares").doc(token).set({
    ownerId, ownerKind, issuerUid: uid, status: "open",
    expiresAt: new Date(expiresAtMs), createdAt: FieldValue.serverTimestamp(),
  });
  return { token, expiresAtMs };
});

// { token } → { ok, already, ownerId, ownerKind, callsign } or an error.
// One collect per player per card (the doc id), never your own card, and
// circulation only ever goes up.
export const collectCard = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  const uid = request.auth.uid;
  const token = request.data?.token;
  if (!cards.isWellFormedShareToken(token)) throw new HttpsError("invalid-argument", cards.collectMessage("invalid"));
  const db = getFirestore();
  if (!(await cardBetaAllowed(db, uid))) throw new HttpsError("permission-denied", cards.collectMessage("not-beta"));
  const shareRef = db.collection("cardShares").doc(token);
  const collectorPubRef = db.collection("publicProfiles").doc(uid);
  const result = await db.runTransaction(async (t) => {
    const shareSnap = await t.get(shareRef);
    const share = shareSnap.exists ? shareSnap.data() : null;
    let owner = null, guardianUid = null;
    if (share) {
      const ownerRef = share.ownerKind === "child" ? db.collection("childPublicProfiles").doc(share.ownerId) : db.collection("publicProfiles").doc(share.ownerId);
      const ownerSnap = await t.get(ownerRef);
      if (ownerSnap.exists) owner = { ref: ownerRef, data: ownerSnap.data() };
      if (share.ownerKind === "child") {
        const link = await t.get(db.collection("childPublicLinks").doc(share.ownerId));
        guardianUid = link.exists ? link.data().guardianUid : null;
        if (!link.exists) owner = null;
      }
    }
    const collectorPub = await t.get(collectorPubRef);
    const problem = cards.collectProblem(share, {
      now: Date.now(), collectorUid: uid, collectorHasProfile: collectorPub.exists, ownerExists: !!owner, guardianUid,
    });
    if (problem) return { problem };
    // Opted out after showing a code: the card can't be collected.
    if (share.ownerKind === "adult" && owner.data.cardOptOut) return { problem: "gone" };
    const colRef = db.collection("cardCollections").doc(cards.collectionDocId(uid, share.ownerId));
    const existing = await t.get(colRef);
    const callsign = owner.data.callsign || "Player";
    const collectorCallsign = collectorPub.data().callsign || "Player";
    t.update(shareRef, { status: "collected", lastCollectedAt: FieldValue.serverTimestamp(), lastCollectorCallsign: collectorCallsign, lastAlready: existing.exists, collects: FieldValue.increment(1) });
    if (existing.exists) return { ok: true, already: true, ownerId: share.ownerId, ownerKind: share.ownerKind, callsign };
    t.set(colRef, { collectorUid: uid, ownerId: share.ownerId, ownerKind: share.ownerKind, collectedAt: FieldValue.serverTimestamp() });
    t.update(owner.ref, { circulation: FieldValue.increment(1) });
    t.update(collectorPubRef, { cardsCollected: FieldValue.increment(1) });
    // The achievement engine reads the player's own users doc.
    t.set(db.collection("users").doc(uid), { cardsCollected: FieldValue.increment(1) }, { merge: true });
    return { ok: true, already: false, ownerId: share.ownerId, ownerKind: share.ownerKind, callsign };
  });
  if (result.problem) throw new HttpsError("failed-precondition", cards.collectMessage(result.problem), { reason: result.problem });
  if (!result.already) await recomputeRank(db, result.ownerKind, result.ownerId).catch((err) => console.error("rank after collect failed:", err));
  return result;
});

// { choice: "in" | "out", version, termsHash } → { choice }. The likeness
// consent pop-up (2026-11-09). Keeps the current answer in cardConsents/{uid}
// and every answer ever given in cardConsents/{uid}/history (append-only),
// with the server time, the terms version and the hash of the exact words
// shown. "out" hides the card: publicProfiles.cardOptOut (server key) makes
// the app leave it out of every deck and viewer, open codes are deleted, and
// issueCardToken / collectCard refuse it. Collected copies are kept (hidden),
// so opting back in restores them.
export const setCardConsent = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  const uid = request.auth.uid;
  const db = getFirestore();
  if (!(await cardBetaAllowed(db, uid))) throw new HttpsError("permission-denied", cards.collectMessage("not-beta"));
  const { choice, version, termsHash } = request.data || {};
  const problem = cards.consentProblem({ choice, version, termsHash });
  if (problem === "choice") throw new HttpsError("invalid-argument", "Choose in or out.");
  if (problem) throw new HttpsError("failed-precondition", "These terms have been updated. Close and reopen Atlas, then try again.");
  const pubRef = db.collection("publicProfiles").doc(uid);
  const pub = await pubRef.get();
  if (!pub.exists) throw new HttpsError("failed-precondition", cards.collectMessage("no-profile"));
  const record = {
    uid, choice, version, termsSha256: termsHash,
    at: FieldValue.serverTimestamp(),
    userAgent: String(request.rawRequest?.headers?.["user-agent"] || "").slice(0, 300),
  };
  const consentRef = db.collection("cardConsents").doc(uid);
  const ops = [
    (b) => b.set(consentRef, record),
    (b) => b.set(consentRef.collection("history").doc(), record),
    (b) => b.update(pubRef, { cardOptOut: choice === "out" }),
  ];
  if (choice === "out") {
    const open = await db.collection("cardShares").where("ownerId", "==", uid).get();
    open.docs.filter((d) => d.data().ownerKind === "adult").forEach((d) => ops.push((b) => b.delete(d.ref)));
  }
  await commitInChunks(db, ops);
  return { choice };
});

// { choice, version, termsHash, acknowledged } → { choice }. Trading + card
// packs consent (2026-11-09): separate from the likeness consent, only for
// Legendary-and-up cards, and "in" needs the likeness consent to be "in" too
// and the "I understand" box ticked. Current answer in cardPackConsents/{uid},
// every answer in .../history (append-only). Packs and trading aren't built
// yet — they must check cards.packConsentIsCurrentIn() before using a card.
export const setCardPackConsent = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  const uid = request.auth.uid;
  const db = getFirestore();
  if (!(await cardBetaAllowed(db, uid))) throw new HttpsError("permission-denied", cards.collectMessage("not-beta"));
  const { choice, version, termsHash, acknowledged } = request.data || {};
  const problem = cards.packConsentProblem({ choice, version, termsHash, acknowledged });
  if (problem === "choice") throw new HttpsError("invalid-argument", "Choose in or out.");
  if (problem === "ack") throw new HttpsError("failed-precondition", "Tick the box to confirm you understand.");
  if (problem) throw new HttpsError("failed-precondition", "These terms have been updated. Close and reopen Atlas, then try again.");
  const pub = await db.collection("publicProfiles").doc(uid).get();
  if (!pub.exists) throw new HttpsError("failed-precondition", cards.collectMessage("no-profile"));
  if (!cards.isPackEligible(pub.data().cardTier)) throw new HttpsError("failed-precondition", "Only Legendary and higher cards can be traded or put in card packs.");
  if (choice === "in") {
    const likeness = await db.collection("cardConsents").doc(uid).get();
    if (!cards.consentIsCurrentIn(likeness.exists ? likeness.data() : null)) throw new HttpsError("failed-precondition", "Opt in to your trading card first.");
  }
  const record = {
    uid, choice, version, termsSha256: termsHash, acknowledged: choice === "in",
    cardTier: pub.data().cardTier,
    at: FieldValue.serverTimestamp(),
    userAgent: String(request.rawRequest?.headers?.["user-agent"] || "").slice(0, 300),
  };
  const ref = db.collection("cardPackConsents").doc(uid);
  await commitInChunks(db, [(b) => b.set(ref, record), (b) => b.set(ref.collection("history").doc(), record)]);
  return { choice };
});

// Hourly: rarity tiers + the two titles. Only writes cards that changed.
// Rank v2 (2026-11-09): ranks are recomputed when an input changes; this
// hourly pass only catches anything missed (and applies TIER_OVERRIDES edits
// after a deploy). The old circulation-percentile tiers and titles are gone.
export const refreshCardTiers = onSchedule({ schedule: "every 60 minutes", timeZone: "America/Detroit" }, async () => {
  const db = getFirestore();
  const [adults, kids, overrides] = await Promise.all([db.collection("publicProfiles").get(), db.collection("childPublicProfiles").get(), db.collection("cardRankOverrides").get()]);
  const given = Object.fromEntries(overrides.docs.map((o) => [o.id, o.data().rank]).filter(([, r]) => cards.isStoredGivenRank(r)));
  const ops = [];
  const plan = (kind, d) => {
    const data = d.data();
    const rank = cards.finalRank({
      earned: cards.earnedRank(cards.rankInputs(data), kind),
      override: given[d.id] || cards.TIER_OVERRIDES[d.id],
      floor: data.rankFloor,
      founder: kind !== "child" && d.id === cards.FOUNDER_UID,
    });
    if (data.cardTier !== rank || data.cardTitle) ops.push((b) => b.update(d.ref, { cardTier: rank, cardTitle: null, rankChangedAt: FieldValue.serverTimestamp() }));
  };
  adults.docs.forEach((d) => plan("adult", d));
  kids.docs.forEach((d) => plan("child", d));
  await commitInChunks(db, ops);
});

// Child going private / deleted: every collected copy and open share of the
// card is removed, so a minor's photo doesn't stay in other players' decks.
async function removeChildCardCopies(db, publicId) {
  const [cols, shares] = await Promise.all([
    db.collection("cardCollections").where("ownerId", "==", publicId).get(),
    db.collection("cardShares").where("ownerId", "==", publicId).get(),
  ]);
  await commitInChunks(db, [...cols.docs, ...shares.docs].map((d) => (b) => b.delete(d.ref)));
}

// Event perk skins (2026-12-28): a paid ticket to an event with its own skin
// (perkEventId in skins.js) puts that skin on the ticket holder's account.
// Runs off the booking doc, which only the server can create or mark paid,
// so app, guest, imported and moved tickets are all covered in one place.
// The skin is kept if the booking later goes away.
export const grantEventSkin = onDocumentWritten("events/{eventId}/bookings/{uid}", async (event) => {
  const { eventId, uid } = event.params;
  const skin = eventPerkSkin(eventId);
  if (!skin || !bookingEarnsPerk(event.data?.after?.data())) return;
  if (bookingEarnsPerk(event.data?.before?.data())) return;
  await grantPerkSkin(getFirestore(), { uid, eventId, skinId: skin.id });
});

// Paid skins (2026-11-09): grants an Appearance-screen purchase
// (createSkinCheckout). Payment data is untrusted until it checks out: the
// amount Stripe charged must match the server-priced total written into
// metadata at checkout, or nothing is granted. Idempotent on session id.
async function handleSkinPurchasePaid(db, session) {
  const uid = session.metadata?.firebaseUid;
  const meta = parseSkinMetadata(session.metadata);
  if (!uid || meta.skinIds.length === 0) {
    console.error(`stripeWebhook: skin session ${session.id} has no uid/skins in metadata — nothing granted.`);
    await recordPaymentIssue(db, session, { kind: "skin", reason: "bad_metadata" });
    return;
  }
  if (session.payment_status === "unpaid") {
    console.warn(`stripeWebhook: skin session ${session.id} completed unpaid — nothing granted.`);
    return;
  }
  if (meta.skinCents !== session.amount_total) {
    console.error(`stripeWebhook: skin amount mismatch for session ${session.id} (uid ${uid}) — expected ${meta.skinCents}, Stripe charged ${session.amount_total}. NOTHING granted; needs manual review.`);
    await recordPaymentIssue(db, session, { kind: "skin", reason: "amount_mismatch", expectedCents: meta.skinCents });
    return;
  }
  await db.runTransaction(async (t) => {
    const state = await readSkinGrantState(t, db, uid, session.id, meta.skinIds);
    writeSkinGrant(t, db, { uid, sessionId: session.id, skinIds: meta.skinIds, via: meta.via, amountCents: meta.skinCents }, state);
  });
}

// ===========================================================================
// Account presets + creator tags + Almost Famous (2026-11-10, per Michael)
// ===========================================================================
// See functions/accountPresets.js for the data model. First case: Jet
// DesertFox. The preset is only applied for a VERIFIED email, so nobody can
// sign up with his address and get his card rank, badge or a request from
// Michael. Friendship is a pending request he accepts (Michael's choice),
// because friends can see each other's bookings.

async function applyAccountPreset(db, uid, email) {
  const key = presets.normEmail(email);
  if (!key) return false;
  const presetRef = db.collection("accountPresets").doc(key);
  const pubRef = db.collection("publicProfiles").doc(uid);
  const claimed = await db.runTransaction(async (t) => {
    const [p, pub] = await Promise.all([t.get(presetRef), t.get(pubRef)]);
    if (!p.exists || !pub.exists || p.data().appliedTo) return null;
    const plan = presets.presetPlan(p.data());
    const callsign = pub.data().callsign || null;
    const now = FieldValue.serverTimestamp();
    t.update(presetRef, { appliedTo: uid, appliedAt: now });
    if (plan.cardBeta) t.set(db.collection("cardBeta").doc(uid), { callsign, addedAt: now, source: "accountPreset" });
    if (plan.rank) t.set(db.collection("cardRankOverrides").doc(uid), { rank: plan.rank, callsign, setAt: now, source: "accountPreset" });
    if (plan.creator) t.set(db.collection("creatorTags").doc(uid), { kind: plan.creator.kind, label: plan.creator.label, callsign, taggedAt: now });
    return { plan, me: pub.data() };
  });
  if (!claimed) return false;
  const { plan, me } = claimed;
  const from = plan.friendRequestFrom;
  if (from && from !== uid) {
    const [a, b, fromPub] = await Promise.all([
      db.collection("friendRequests").doc(`${from}_${uid}`).get(),
      db.collection("friendRequests").doc(`${uid}_${from}`).get(),
      db.collection("publicProfiles").doc(from).get(),
    ]);
    if (!a.exists && !b.exists && fromPub.exists) {
      // Same shape useFriends.js writes, so it shows up as a normal request.
      await db.collection("friendRequests").doc(`${from}_${uid}`).set({
        fromUid: from,
        toUid: uid,
        fromCallsign: fromPub.data().callsign || "Player",
        fromAvatarUrl: fromPub.data().avatarUrl || null,
        toCallsign: me.callsign || "Player",
        toAvatarUrl: me.avatarUrl || null,
        status: "pending",
        createdAt: FieldValue.serverTimestamp(),
      });
    }
  }
  if (plan.rank) await recomputeRank(db, "adult", uid).catch((e) => console.error("applyAccountPreset: rank", uid, e));
  console.log(`applyAccountPreset: applied ${key} to ${uid}`);
  return true;
}

// A new public profile (end of onboarding) → apply a preset for its verified email.
export const applyAccountPresetOnProfile = onDocumentCreated("publicProfiles/{uid}", async (event) => {
  const uid = event.params.uid;
  const db = getFirestore();
  const any = await db.collection("accountPresets").where("appliedTo", "==", null).limit(1).get();
  if (any.empty) return; // nothing pending: skip the Auth lookup
  const u = await getAuth().getUser(uid).catch(() => null);
  if (!u?.email || !u.emailVerified) return; // the hourly sweep catches a later verification
  await applyAccountPreset(db, uid, u.email);
});

// Hourly: pending presets whose account has since verified its email.
export const sweepAccountPresets = onSchedule({ schedule: "every 60 minutes", timeZone: "America/Detroit" }, async () => {
  const db = getFirestore();
  const pending = await db.collection("accountPresets").where("appliedTo", "==", null).get();
  for (const d of pending.docs) {
    const u = await getAuth().getUserByEmail(d.id).catch(() => null);
    if (!u?.emailVerified) continue;
    await applyAccountPreset(db, u.uid, u.email).catch((e) => console.error("sweepAccountPresets", d.id, e));
  }
});

// Almost Famous: a check-in (owners app roster/scanner or checkInByCode)
// flips events/{eventId}/bookings/{uid}.checkedIn to true.
export const grantAlmostFamousOnCheckIn = onDocumentWritten("events/{eventId}/bookings/{bookingUid}", async (event) => {
  const before = event.data?.before?.data() || {};
  const after = event.data?.after?.data() || null;
  if (!after || before.checkedIn === true || after.checkedIn !== true) return;
  const db = getFirestore();
  const { eventId, bookingUid } = event.params;
  const tags = await db.collection("creatorTags").get();
  if (tags.empty) return;
  const creators = new Map(tags.docs.map((d) => [d.id, presets.toMs(d.data().taggedAt)]));
  const col = db.collection("events").doc(eventId).collection("bookings");
  const recipients = await presets.almostFamousRecipients({
    bookingUid,
    booking: after,
    creators,
    loadOne: async (uid) => { const s = await col.doc(uid).get(); return s.exists ? s.data() : null; },
    loadCheckedIn: async () => (await col.where("checkedIn", "==", true).get()).docs.map((d) => ({ uid: d.id, data: d.data() })),
  });
  if (!recipients.length) return;
  const cat = await db.collection("achievementPatches").doc(presets.ALMOST_FAMOUS_ID).get();
  if (!cat.exists) { console.warn("grantAlmostFamousOnCheckIn: catalog entry missing"); return; }
  const c = cat.data();
  for (const uid of recipients) {
    // Same shape usePatches.grantPatch writes; create() so an owned patch is never reset to unseen.
    await db.collection("users").doc(uid).collection("patches").doc(presets.ALMOST_FAMOUS_ID).create({
      name: c.name || "Almost Famous",
      imageUrl: c.imageUrl || null,
      details: c.details || null,
      addedAt: FieldValue.serverTimestamp(),
      granted: true,
      seen: false,
      grantedBy: "almostFamous",
      eventId,
    }).catch((e) => { if (e.code !== 6) console.error("grantAlmostFamousOnCheckIn", uid, e); });
  }
});

// --- Field "bookings live" flag (2026-11-10) -------------------------------
// Players can't read owners/{uid} (private Stripe state), so until now the
// player app had no way to tell whether a claimed field could actually take
// paid bookings — a player only found out by tapping Reserve and getting
// "This field hasn't finished payment setup yet." fields/{fieldId}.bookingsLive
// is a public, server-owned mirror of the exact check createBookingCheckout
// makes (owner payoutsEnabled + stripeConnectAccountId). The player app shows
// the green "Bookings are now open" banner on every event at a field where
// it's true, and a grayed "not open yet" state on paid events where it isn't.
// firestore.rules refuses client writes to bookingsLive/bookingsLiveAt, so an
// owner can't flip it on themselves. Backfill: scripts/backfill-field-bookings-live.mjs.
function ownerBookingsLive(ownerData) {
  return !!(ownerData?.payoutsEnabled && ownerData?.stripeConnectAccountId && !ownerData?.deactivatedAt);
}

function bookingsLiveUpdate(isLive) {
  return isLive
    ? { bookingsLive: true, bookingsLiveAt: FieldValue.serverTimestamp() }
    : { bookingsLive: false };
}

// Fee model mirror (legal review 2026-12-13). The FTC's fee rule wants the
// total price, Atlas Fee included, shown up front, so the player app needs
// to know whether a field passes the fee to players. That lives on
// owners/{uid}.feeModel, which players can't read, so fields/{fieldId}.
// playerPaysFee mirrors it here, kept by the same two triggers. Same rule
// as createBookingCheckout: everything but "absorb" passes the fee. A field
// without the key yet reads as true in the app (the server's default).
function ownerPlayerPaysFee(ownerData) {
  return ownerData?.feeModel !== "absorb";
}

// Payouts flipped on/off (account.updated webhook, checkPayoutsStatus, or an
// admin edit), or the fee model was set -> update every field this owner holds.
export const syncFieldBookingsLiveOnOwner = onDocumentWritten("owners/{uid}", async (event) => {
  const wasLive = ownerBookingsLive(event.data?.before?.data());
  const isLive = ownerBookingsLive(event.data?.after?.data());
  const wasPays = ownerPlayerPaysFee(event.data?.before?.data());
  const isPays = ownerPlayerPaysFee(event.data?.after?.data());
  if (wasLive === isLive && wasPays === isPays) return;
  const db = getFirestore();
  const snap = await db.collection("fields").where("ownerId", "==", event.params.uid).get();
  const updates = snap.docs.map((d) => {
    const cur = d.data();
    return [d.ref, {
      ...(!!cur.bookingsLive !== isLive ? bookingsLiveUpdate(isLive) : {}),
      ...(cur.playerPaysFee !== isPays ? { playerPaysFee: isPays } : {}),
    }];
  }).filter(([, u]) => Object.keys(u).length > 0);
  if (updates.length === 0) return;
  const batch = db.batch();
  updates.forEach(([ref, u]) => batch.update(ref, u));
  await batch.commit();
});

// A field changed hands (any claim path — client domain/unverified claim,
// verifyWebsiteClaim, email-code claim, admin approval — or an unclaim) ->
// take the new owner's current payout status and fee model. Only reacts to
// ownerId changes, so its own write can't re-trigger it.
export const syncFieldBookingsLiveOnClaim = onDocumentUpdated("fields/{fieldId}", async (event) => {
  const before = event.data?.before?.data() || {};
  const after = event.data?.after?.data() || {};
  if ((before.ownerId || null) === (after.ownerId || null)) return;
  let isLive = false;
  let isPays = true;
  if (after.ownerId) {
    const ownerSnap = await getFirestore().collection("owners").doc(after.ownerId).get();
    isLive = ownerBookingsLive(ownerSnap.data());
    isPays = ownerPlayerPaysFee(ownerSnap.data());
  }
  const update = {
    ...(!!after.bookingsLive !== isLive ? bookingsLiveUpdate(isLive) : {}),
    ...(after.playerPaysFee !== isPays ? { playerPaysFee: isPays } : {}),
  };
  if (Object.keys(update).length === 0) return;
  await event.data.after.ref.update(update);
});

// ===========================================================================
// Social Feed (2026-11-22)
// ===========================================================================
// Friend activity feed on the Social screen. Each trigger below turns one
// kind of player action into an activity/{id} doc and fans a pointer out to
// the player's friends (users/{friendUid}/feed/{id}). Rules + data model:
// feed.js (pure, tested) and feedStore.js (Firestore). Scope doc:
// claude/atlas-social-feed-scope.md in the Atlas project.
//
// Failures are logged, never thrown: a feed hiccup must not retry-storm or
// look like a booking/patch/team failure.

const feedLog = (where) => (err) => console.error(`feed ${where} failed:`, err);

// Interested in an event / saved a field. First save only (decision 10):
// the activityKeys marker outlives an un-save, so a re-save posts nothing.
export const feedOnFavoriteWritten = onDocumentWritten("users/{uid}/favorites/{favId}", async (event) => {
  const { uid } = event.params;
  const before = event.data?.before?.exists ? event.data.before.data() : null;
  const after = event.data?.after?.exists ? event.data.after.data() : null;
  const db = getFirestore();
  try {
    if (!before && after) {
      const m = feed.favoriteActivity(after);
      if (!m) return;
      if (m.type === "interested" && (
        await feedStore.activityExists(db, uid, "booked", m.refId) || await feedStore.activityExists(db, uid, "checkedIn", m.refId)
      )) return;
      if (!(await feedStore.claimMarker(db, uid, m.type, m.refId))) return;
      const data = m.type === "interested" ? await feedStore.eventData(db, m.refId) : await feedStore.fieldData(db, m.refId);
      if (!data) return;
      await feedStore.postActivity(db, { actorUid: uid, type: m.type, refId: m.refId, data });
    } else if (before && !after) {
      const m = feed.favoriteActivity(before);
      if (m) await feedStore.removeActivity(db, feed.activityId(uid, m.type, m.refId));
    }
  } catch (err) { feedLog("favorite")(err); }
});

// Booked / checked in / canceled. Every booking and check-in path writes
// this mirror (same reason refreshCardStats watches it). Kid-only bookings
// and games inherited from a child profile never post.
export const feedOnBookingWritten = onDocumentWritten("users/{uid}/bookings/{eventId}", async (event) => {
  const { uid, eventId } = event.params;
  const before = event.data?.before?.exists ? event.data.before.data() : null;
  const after = event.data?.after?.exists ? event.data.after.data() : null;
  const { post, remove } = feed.bookingTransition(before, after);
  if (!post && !remove.length) return;
  const db = getFirestore();
  try {
    await feedStore.removeTypes(db, uid, remove, eventId);
    if (post && !(await feedStore.isTestEvent(db, eventId))) {
      const data = (await feedStore.eventData(db, eventId)) || feed.eventDisplayFromBooking(eventId, after || {});
      await feedStore.postActivity(db, { actorUid: uid, type: post, refId: eventId, data });
    }
  } catch (err) { feedLog("booking")(err); }
});

// Patches. Several within 10 minutes become one "earned N patches" card.
// Patches copied in from a child profile at graduation (inherited) skip.
export const feedOnPatchWritten = onDocumentWritten("users/{uid}/patches/{patchId}", async (event) => {
  const { uid, patchId } = event.params;
  const had = !!event.data?.before?.exists, has = !!event.data?.after?.exists;
  if (had === has) return;
  const db = getFirestore();
  try {
    if (has) {
      const p = event.data.after.data();
      if (p.inherited === true) return;
      await feedStore.addPatch(db, FieldValue, uid, patchId, p);
    } else {
      await feedStore.dropPatch(db, uid, patchId);
    }
  } catch (err) { feedLog("patch")(err); }
});

// Joined / left a team. Adults only: child members use c… public ids.
export const feedOnMemberWritten = onDocumentWritten("teams/{teamId}/members/{memberId}", async (event) => {
  const { teamId, memberId } = event.params;
  if (feed.isChildPublicId(memberId)) return;
  const had = !!event.data?.before?.exists, has = !!event.data?.after?.exists;
  if (had === has) return;
  if (has && event.data.after.data()?.kind === "child") return;
  const db = getFirestore();
  try {
    if (has) {
      const data = await feedStore.teamData(db, teamId);
      if (data) await feedStore.postActivity(db, { actorUid: memberId, type: "joinedTeam", refId: teamId, data });
    } else {
      await feedStore.removeActivity(db, feed.activityId(memberId, "joinedTeam", teamId));
    }
  } catch (err) { feedLog("member")(err); }
});

// Collected a trading card. Shown only to friends with card access
// (decision 8); child public cards can appear.
export const feedOnCardCollected = onDocumentCreated("cardCollections/{id}", async (event) => {
  const c = event.data?.data();
  if (!c?.collectorUid || !c?.ownerId) return;
  const db = getFirestore();
  try {
    const data = await feedStore.cardOwnerData(db, c.ownerId, c.ownerKind);
    if (data) await feedStore.postActivity(db, { actorUid: c.collectorUid, type: "cardCollected", refId: c.ownerId, data });
  } catch (err) { feedLog("card")(err); }
});

// New friendship: each side gets the other's last 30 days. Unfriend: each
// side's cards leave the other's feed.
export const feedOnFriendshipWritten = onDocumentWritten("friendRequests/{requestId}", async (event) => {
  const before = event.data?.before?.exists ? event.data.before.data() : null;
  const after = event.data?.after?.exists ? event.data.after.data() : null;
  const change = feed.friendshipTransition(before, after);
  if (!change) return;
  const { fromUid, toUid } = after || before;
  if (!fromUid || !toUid || fromUid === toUid) return;
  const db = getFirestore();
  try {
    if (change === "added") {
      await feedStore.copyRecentInto(db, fromUid, toUid);
      await feedStore.copyRecentInto(db, toUid, fromUid);
    } else {
      await feedStore.removeActorFrom(db, toUid, fromUid);
      await feedStore.removeActorFrom(db, fromUid, toUid);
    }
  } catch (err) { feedLog("friendship")(err); }
});

// A player's reaction (rules already checked they can see the card) is
// folded into activity.reactions so one doc read gives counts + who.
export const feedOnReactionWritten = onDocumentWritten("activity/{activityId}/reactions/{uid}", async (event) => {
  const { activityId, uid } = event.params;
  const after = event.data?.after?.exists ? event.data.after.data() : null;
  const kind = after && feed.isReactionKind(after.kind) ? after.kind : null;
  try {
    await getFirestore().collection("activity").doc(activityId).update({
      [`reactions.${uid}`]: kind || FieldValue.delete(),
    });
  } catch (err) {
    if (err?.code !== 5) feedLog("reaction")(err); // 5 = activity already removed
  }
});

// Daily: activity older than the 30-day window leaves every feed.
export const pruneFeedActivity = onSchedule({ schedule: "every day 04:17", timeZone: "America/Detroit" }, async () => {
  const db = getFirestore();
  const cutoff = new Date(Date.now() - feed.FEED_WINDOW_MS);
  for (let round = 0; round < 10; round++) {
    const snap = await db.collection("activity").where("createdAt", "<", cutoff).limit(100).get();
    if (snap.empty) return;
    for (const d of snap.docs) await feedStore.removeActivity(db, d.id).catch(feedLog("prune"));
  }
});

// ===========================================================================
// Card photos, paid card photo changes + photo reports (2026-11-26) — scope:
// project doc claude/atlas-card-photo-change-scope.md, helpers in
// cardPhotos.js. Profile photos stay app-written and free. The card photo
// is written only here: the first one is free, every one after that needs a
// $3.99 credit (cardPhotoCredits, created only by the webhook). No review;
// reports from 3 different players move a photo to private storage until
// Michael restores or removes it (admin portal #photo-reports).
// ===========================================================================

async function savePublicImage(bucket, filePath, buf, contentType) {
  const token = randomUUID();
  await bucket.file(filePath).save(buf, {
    resumable: false,
    contentType,
    metadata: { cacheControl: "public, max-age=31536000", metadata: { firebaseStorageDownloadTokens: token } },
  });
  return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(filePath)}?alt=media&token=${token}`;
}

function decodeUploadedImage(raw, maxBytes) {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > Math.ceil(maxBytes * 4 / 3) + 8) {
    throw new HttpsError("invalid-argument", "That image is too large. Try a smaller one.");
  }
  const buf = Buffer.from(raw, "base64");
  if (buf.length === 0 || buf.length > maxBytes) throw new HttpsError("invalid-argument", "That image is too large. Try a smaller one.");
  const kind = sniffImageType(buf);
  if (!kind) throw new HttpsError("invalid-argument", "That file isn't a JPEG, PNG or WebP image.");
  return { buf, kind };
}

const NEEDS_PAYMENT_MSG = "Your free card photo is used. Each change after that is $3.99.";
const unusedCardPhotoCredits = (db, uid) => db.collection("cardPhotoCredits").where("uid", "==", uid).where("used", "==", false).limit(1);

// { imageBase64, aspect, cardCrop?, dependentId? } — your own card, or one of
// your kids' cards (the parent pays for a kid's change).
export const setCardPhoto = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  const uid = request.auth.uid;
  const db = getFirestore();
  const dependentId = request.data?.dependentId ?? null;
  if (dependentId !== null && !isValidDependentId(dependentId)) throw new HttpsError("invalid-argument", "Missing child profile.");
  const isChild = dependentId !== null;
  const ref = isChild
    ? db.collection("users").doc(uid).collection("dependents").doc(dependentId)
    : db.collection("publicProfiles").doc(uid);
  const credits = unusedCardPhotoCredits(db, uid);
  const [pre, preCredits] = await Promise.all([ref.get(), credits.get()]);
  if (!pre.exists) throw new HttpsError("not-found", isChild ? "That child profile no longer exists." : "Profile not found.");
  if (isChild && pre.data().graduatedAt) throw new HttpsError("failed-precondition", `${pre.data().callsign || "This profile"} has moved to their own account.`);
  if (isChild && !(await hasChildConsent(db, uid, dependentId))) throw new HttpsError("failed-precondition", CHILD_CONSENT_NEEDED, { needsConsent: true });
  // Checked before uploading so nobody waits on an upload just to be asked to pay.
  if (!cardPhotos.cardPhotoPayment(pre.data().cardPhotoChanges, !preCredits.empty)) {
    throw new HttpsError("failed-precondition", NEEDS_PAYMENT_MSG, { needsPayment: true });
  }
  const { buf, kind } = decodeUploadedImage(request.data?.imageBase64, cardPhotos.CARD_PHOTO_MAX_BYTES);
  const bucket = getStorage().bucket();
  const filePath = `cardPhotos/${randomBytes(16).toString("hex")}.${kind.ext}`;
  const url = await savePublicImage(bucket, filePath, buf, kind.type);
  let oldPath = null;
  let paidWith = null;
  try {
    await db.runTransaction(async (t) => {
      const [snap, creditSnap] = await Promise.all([t.get(ref), t.get(credits)]);
      if (!snap.exists) throw new HttpsError("not-found", "Profile not found.");
      const d = snap.data();
      paidWith = cardPhotos.cardPhotoPayment(d.cardPhotoChanges, !creditSnap.empty);
      if (!paidWith) throw new HttpsError("failed-precondition", NEEDS_PAYMENT_MSG, { needsPayment: true });
      const fields = cardPhotos.cardPhotoFields({ url, path: filePath, aspect: request.data?.aspect, hiRes: true, changes: d.cardPhotoChanges });
      if (!isChild) fields.cardCrop = cardPhotos.cleanCardCrop(request.data?.cardCrop);
      t.update(ref, fields);
      if (paidWith === "credit") {
        t.update(creditSnap.docs[0].ref, { used: true, usedAt: FieldValue.serverTimestamp(), usedFor: isChild ? `child:${dependentId}` : "self" });
      }
      oldPath = d.cardPhotoPath || null;
    });
  } catch (err) {
    await bucket.file(filePath).delete().catch(() => {});
    throw err;
  }
  if (oldPath && oldPath !== filePath) await bucket.file(oldPath).delete().catch(() => {});
  return { ok: true, cardPhotoUrl: url, paidWith };
});

// $3.99 for one card photo change. Same shape as createSkinCheckout: a plain
// payment on Atlas's own account; the credit is created only by the webhook.
export const createCardPhotoCheckout = onCall(
  { secrets: [stripeSecretKey], invoker: "public" },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
    const uid = request.auth.uid;
    const db = getFirestore();
    const all = await db.collection("cardPhotoCredits").where("uid", "==", uid).get();
    if (all.docs.some((d) => d.data().used === false)) {
      throw new HttpsError("already-exists", "You already have a card photo change paid for. Pick your photo.");
    }
    const stripe = new Stripe(stripeSecretKey.value());
    const sessionParams = {
      mode: "payment",
      customer_email: request.auth.token?.email,
      line_items: [{
        price_data: { currency: "usd", product_data: { name: "Atlas trading card photo change" }, unit_amount: cardPhotos.CARD_PHOTO_PRICE_CENTS },
        quantity: 1,
      }],
      metadata: { kind: "cardPhoto", firebaseUid: uid, cardPhotoCents: String(cardPhotos.CARD_PHOTO_PRICE_CENTS) },
      success_url: "https://playerapp.airsoftatlas.app/?cardPhoto=success",
      cancel_url: "https://playerapp.airsoftatlas.app/?cardPhoto=cancelled",
    };
    // A double tap gets the same session back; the key moves on once a credit
    // exists, so the next change gets a fresh checkout.
    const idempotencyKey = `card-photo-checkout:${uid}:${all.size}`;
    let session;
    try {
      session = await stripe.checkout.sessions.create(sessionParams, { idempotencyKey });
    } catch (err) {
      if (err.type !== "StripeIdempotencyError") throw err;
      session = await stripe.checkout.sessions.create(sessionParams, { idempotencyKey: `${idempotencyKey}:retry:${Date.now()}` });
    }
    if (!session.url) throw new HttpsError("already-exists", "That payment already went through. It can take a moment to show up.");
    return { url: session.url, totalCents: cardPhotos.CARD_PHOTO_PRICE_CENTS };
  }
);

async function handleCardPhotoPaid(db, session) {
  const uid = session.metadata?.firebaseUid;
  if (!uid) {
    console.error(`stripeWebhook: card photo session ${session.id} has no uid — nothing granted.`);
    await recordPaymentIssue(db, session, { kind: "cardPhoto", reason: "bad_metadata" });
    return;
  }
  if (session.payment_status === "unpaid") {
    console.warn(`stripeWebhook: card photo session ${session.id} completed unpaid — nothing granted.`);
    return;
  }
  if (session.amount_total !== cardPhotos.CARD_PHOTO_PRICE_CENTS) {
    console.error(`stripeWebhook: card photo amount mismatch for session ${session.id} (uid ${uid}) — expected ${cardPhotos.CARD_PHOTO_PRICE_CENTS}, Stripe charged ${session.amount_total}. NOTHING granted; needs manual review.`);
    await recordPaymentIssue(db, session, { kind: "cardPhoto", reason: "amount_mismatch", expectedCents: cardPhotos.CARD_PHOTO_PRICE_CENTS });
    return;
  }
  // One credit per session; Stripe retries just hit "already exists".
  await db.collection("cardPhotoCredits").doc(session.id).create({
    uid, sessionId: session.id, amountCents: session.amount_total,
    used: false, usedAt: null, usedFor: null, createdAt: FieldValue.serverTimestamp(),
  }).catch((err) => { if (err.code !== 6) throw err; });
}

// --- Photo reports ----------------------------------------------------------

// Where a reported photo lives right now, and how to take it down / put it back.
async function reportedPhotoSlot(db, ownerKind, ownerId, target) {
  if (ownerKind === "adult") {
    const pubRef = db.collection("publicProfiles").doc(ownerId);
    const pub = await pubRef.get();
    const d = pub.exists ? pub.data() : {};
    if (target === "profile") {
      return {
        url: d.avatarUrl || null,
        path: cardPhotos.storagePathFromUrl(d.avatarUrl),
        clear: (b) => { b.update(pubRef, { avatarUrl: null }); b.update(db.collection("users").doc(ownerId), { avatarUrl: null }); },
        restorePath: () => `avatars/${ownerId}/profile.jpg`,
        put: (b, url, p) => { b.update(pubRef, { avatarUrl: url }); b.update(db.collection("users").doc(ownerId), { avatarUrl: url }); },
      };
    }
    return {
      url: d.cardPhotoUrl || null,
      path: d.cardPhotoPath || cardPhotos.storagePathFromUrl(d.cardPhotoUrl),
      clear: (b) => b.update(pubRef, { cardPhotoUrl: FieldValue.delete(), cardPhotoPath: FieldValue.delete() }),
      restorePath: (ext) => `cardPhotos/${randomBytes(16).toString("hex")}.${ext}`,
      put: (b, url, p) => b.update(pubRef, { cardPhotoUrl: url, cardPhotoPath: p }),
    };
  }
  const link = await db.collection("childPublicLinks").doc(ownerId).get();
  if (!link.exists) return null;
  const { guardianUid, dependentId } = link.data();
  const depRef = db.collection("users").doc(guardianUid).collection("dependents").doc(dependentId);
  const dep = await depRef.get();
  const d = dep.exists ? dep.data() : {};
  // The dependent doc is the source; onChildDependentWritten mirrors it.
  if (target === "profile") {
    return {
      url: d.avatarUrl || null,
      path: d.avatarPath || null,
      clear: (b) => b.update(depRef, { avatarUrl: FieldValue.delete(), avatarPath: FieldValue.delete() }),
      restorePath: (ext) => `childAvatars/${randomBytes(16).toString("hex")}.${ext}`,
      put: (b, url, p) => b.update(depRef, { avatarUrl: url, avatarPath: p }),
      guardianUid,
    };
  }
  return {
    url: d.cardPhotoUrl || null,
    path: d.cardPhotoPath || null,
    clear: (b) => b.update(depRef, { cardPhotoUrl: FieldValue.delete(), cardPhotoPath: FieldValue.delete() }),
    restorePath: (ext) => `cardPhotos/${randomBytes(16).toString("hex")}.${ext}`,
    put: (b, url, p) => b.update(depRef, { cardPhotoUrl: url, cardPhotoPath: p }),
    guardianUid,
  };
}

// { ownerKind: "adult"|"child", ownerId, target: "profile"|"card" }
export const reportPhoto = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in to report a photo.");
  const uid = request.auth.uid;
  const caseId = cardPhotos.reportCaseId(request.data || {});
  if (!caseId) throw new HttpsError("invalid-argument", "Couldn't tell which photo that was.");
  const { ownerKind, ownerId, target } = request.data;
  if (ownerKind === "adult" && ownerId === uid) throw new HttpsError("failed-precondition", "You can't report your own photo.");
  const db = getFirestore();
  if (ownerKind === "child") {
    const link = await db.collection("childPublicLinks").doc(ownerId).get();
    if (!link.exists) throw new HttpsError("not-found", "That profile isn't public anymore.");
    if (link.data().guardianUid === uid) throw new HttpsError("failed-precondition", "You can't report your own child's photo.");
  }
  const pubRef = db.collection(ownerKind === "adult" ? "publicProfiles" : "childPublicProfiles").doc(ownerId);
  const caseRef = db.collection("photoReportCases").doc(caseId);
  // One report per player per photo slot, ever (Michael, 2026-11-26): the
  // photoReports doc {caseId}_{uid} is never deleted or overwritten, so a new
  // photo, a dismiss or a restore doesn't give anyone a second report.
  const reportRef = db.collection("photoReports").doc(`${caseId}_${uid}`);
  const outcome = await db.runTransaction(async (t) => {
    const [pub, c, mine] = await Promise.all([t.get(pubRef), t.get(caseRef), t.get(reportRef)]);
    if (mine.exists) return "already";
    const p = pub.exists ? pub.data() : {};
    const photoUrl = (target === "card" ? p.cardPhotoUrl : p.avatarUrl) || null;
    if (!photoUrl) throw new HttpsError("failed-precondition", "There's no photo to report.");
    const r = cardPhotos.applyReport(c.exists ? c.data() : null, photoUrl, uid);
    if (r.status !== "counted") return "already";
    const now = FieldValue.serverTimestamp();
    t.create(reportRef, { caseId, reporterUid: uid, photoUrl, createdAt: now });
    t.set(caseRef, {
      ownerKind, ownerId, target, photoUrl, callsign: p.callsign || null,
      reporters: r.reporters, ignoredReporters: r.ignoredReporters, reportCount: r.reporters.length,
      status: r.hide ? "hiding" : "open", lastReportAt: now,
      ...(c.exists ? {} : { createdAt: now }),
    }, { merge: true });
    return r.hide ? "hide" : "counted";
  });
  if (outcome === "hide") await hideReportedPhoto(db, caseId).catch((err) => console.error(`hideReportedPhoto ${caseId}:`, err));
  return { ok: true, already: outcome === "already" };
});

// Moves the photo to private storage (no download token) and clears it from
// the profile/card. Copies elsewhere (rosters etc.) follow through the
// existing profile sync triggers.
async function hideReportedPhoto(db, caseId) {
  const caseRef = db.collection("photoReportCases").doc(caseId);
  const c = (await caseRef.get()).data();
  if (!c || c.status !== "hiding") return;
  const slot = await reportedPhotoSlot(db, c.ownerKind, c.ownerId, c.target);
  if (!slot || slot.url !== c.photoUrl) {
    await caseRef.update({ status: "open", note: "The photo changed before it could be hidden." });
    return;
  }
  const bucket = getStorage().bucket();
  let quarantinePath = null;
  let contentType = null;
  if (slot.path) {
    const src = bucket.file(slot.path);
    const [[buf], [meta]] = await Promise.all([src.download(), src.getMetadata()]);
    contentType = meta.contentType || "image/jpeg";
    const ext = (sniffImageType(buf) || { ext: "jpg" }).ext;
    quarantinePath = `photoQuarantine/${caseId}/${Date.now()}.${ext}`;
    await bucket.file(quarantinePath).save(buf, { resumable: false, contentType });
  }
  const batch = db.batch();
  slot.clear(batch);
  batch.update(caseRef, {
    status: "hidden", hiddenAt: FieldValue.serverTimestamp(),
    quarantinePath, contentType, sourcePath: slot.path || null,
    externalUrl: slot.path ? null : c.photoUrl, // e.g. a Google sign-in photo: nothing of ours to move
  });
  await batch.commit();
  if (slot.path) await bucket.file(slot.path).delete().catch(() => {});
}

export const getReportedPhoto = onCall({ invoker: "public" }, async (request) => {
  if (request.auth?.uid !== ADMIN_UID) throw new HttpsError("permission-denied", "Admin only.");
  const caseId = request.data?.caseId;
  if (!cardPhotos.parseCaseId(caseId)) throw new HttpsError("invalid-argument", "Bad case.");
  const c = (await getFirestore().collection("photoReportCases").doc(caseId).get()).data();
  if (!c) throw new HttpsError("not-found", "No such case.");
  if (c.status === "hidden" && c.quarantinePath) {
    const [buf] = await getStorage().bucket().file(c.quarantinePath).download();
    return { dataUrl: `data:${c.contentType || "image/jpeg"};base64,${buf.toString("base64")}` };
  }
  return { url: c.status === "hidden" ? c.externalUrl || null : c.photoUrl || null };
});

// Michael only. On a hidden photo: "restore" | "remove". On a reported photo
// that isn't hidden yet (under 3 reports): "hide" (hide it now), "remove"
// (hide, then delete) or "dismiss" (clear the reports; those reporters can't
// report this photo again).
export const resolvePhotoReport = onCall({ invoker: "public" }, async (request) => {
  if (request.auth?.uid !== ADMIN_UID) throw new HttpsError("permission-denied", "Admin only.");
  const { caseId, action } = request.data || {};
  if (!cardPhotos.parseCaseId(caseId) || !["restore", "remove", "hide", "dismiss"].includes(action)) throw new HttpsError("invalid-argument", "Bad request.");
  const db = getFirestore();
  const caseRef = db.collection("photoReportCases").doc(caseId);
  let c = (await caseRef.get()).data();
  if (!c) throw new HttpsError("not-found", "No such report.");
  if (c.status === "open") {
    if (action === "restore") throw new HttpsError("failed-precondition", "That photo isn't hidden.");
    if (action === "dismiss") {
      const seen = [...new Set([...(c.ignoredReporters || []), ...(c.reporters || [])])];
      await caseRef.update({ status: "cleared", resolvedAt: FieldValue.serverTimestamp(), reporters: [], ignoredReporters: seen, reportCount: 0, dismissed: true });
      return { ok: true, status: "cleared" };
    }
    await caseRef.update({ status: "hiding", hiddenBy: "admin" });
    await hideReportedPhoto(db, caseId);
    c = (await caseRef.get()).data();
    if (c.status !== "hidden") throw new HttpsError("failed-precondition", c.note || "Couldn't hide that photo. Refresh and try again.");
    if (action === "hide") return { ok: true, status: "hidden" };
  }
  if (c.status !== "hidden") throw new HttpsError("failed-precondition", "That report is already resolved.");
  if (action === "hide") return { ok: true, status: "hidden" };
  if (action === "dismiss") throw new HttpsError("failed-precondition", "That photo is hidden. Restore or remove it.");
  const bucket = getStorage().bucket();
  const reviewed = [...new Set([...(c.ignoredReporters || []), ...(c.reporters || [])])];
  if (action === "remove") {
    if (c.quarantinePath) await bucket.file(c.quarantinePath).delete().catch(() => {});
    await caseRef.update({ status: "removed", resolvedAt: FieldValue.serverTimestamp(), quarantinePath: null, dismissed: false });
    return { ok: true, status: "removed" };
  }
  const slot = await reportedPhotoSlot(db, c.ownerKind, c.ownerId, c.target);
  let restoredUrl = null;
  // Only put it back if the owner hasn't added a new photo since.
  if (slot && !slot.url && c.quarantinePath) {
    const [buf] = await bucket.file(c.quarantinePath).download();
    const ext = (sniffImageType(buf) || { ext: "jpg" }).ext;
    const dest = slot.restorePath(ext);
    restoredUrl = await savePublicImage(bucket, dest, buf, c.contentType || "image/jpeg");
    const batch = db.batch();
    slot.put(batch, restoredUrl, dest);
    await batch.commit();
  } else if (slot && !slot.url && c.externalUrl) {
    restoredUrl = c.externalUrl;
    const batch = db.batch();
    slot.put(batch, restoredUrl, null);
    await batch.commit();
  }
  if (c.quarantinePath) await bucket.file(c.quarantinePath).delete().catch(() => {});
  await caseRef.update({
    status: "cleared", resolvedAt: FieldValue.serverTimestamp(), quarantinePath: null, dismissed: false,
    photoUrl: restoredUrl || (slot ? slot.url : null), reporters: [], ignoredReporters: reviewed, reportCount: 0,
  });
  return { ok: true, status: "cleared", restored: !!restoredUrl };
});

// A deleted account's card photo file goes too (the profile photo is cleaned
// up by the app's deleteAccount).
export const onPublicProfileDeletedCardPhoto = onDocumentDeleted("publicProfiles/{uid}", async (event) => {
  const p = event.data?.data()?.cardPhotoPath;
  if (p && p.startsWith("cardPhotos/")) await getStorage().bucket().file(p).delete().catch(() => {});
});

// Admin portal #cards (2026-11-26): every trading card in one list — photo,
// sharp/low-res, free/paid changes, consent, rank, deck, reports. Reads
// private collections (consents, credits), so it's an admin-only callable,
// like getAdminFeedback.
export const getAdminCardOverview = onCall({ invoker: "public", memory: "512MiB", timeoutSeconds: 120 }, async (request) => {
  if (request.auth?.uid !== ADMIN_UID) throw new HttpsError("permission-denied", "Admin only.");
  const db = getFirestore();
  const [pubs, kids, links, consents, packs, credits, cases, overrides, creators, collections, deps] = await Promise.all([
    db.collection("publicProfiles").get(),
    db.collection("childPublicProfiles").get(),
    db.collection("childPublicLinks").get(),
    db.collection("cardConsents").get(),
    db.collection("cardPackConsents").get(),
    db.collection("cardPhotoCredits").get(),
    db.collection("photoReportCases").get(),
    db.collection("cardRankOverrides").get(),
    db.collection("creatorTags").get(),
    db.collection("cardCollections").get(),
    db.collectionGroup("dependents").get(),
  ]);
  const ms = (t) => (t?.toMillis ? t.toMillis() : null);
  const byId = (snap) => Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]));
  const consentBy = byId(consents), packBy = byId(packs), overrideBy = byId(overrides), creatorBy = byId(creators);
  const linkBy = byId(links);
  const depBy = Object.fromEntries(deps.docs.map((d) => [`${d.ref.parent.parent.id}/${d.id}`, d.data()]));
  const callsignBy = Object.fromEntries(pubs.docs.map((d) => [d.id, d.data().callsign || null]));
  const deckBy = {};
  for (const c of collections.docs) { const u = c.data().collectorUid; if (u) deckBy[u] = (deckBy[u] || 0) + 1; }
  const creditBy = {};
  for (const c of credits.docs) {
    const d = c.data();
    const e = creditBy[d.uid] || (creditBy[d.uid] = { paid: 0, unused: 0, cents: 0, last: null });
    e.paid++; e.cents += d.amountCents || 0; if (d.used === false) e.unused++;
    e.last = Math.max(e.last || 0, ms(d.createdAt) || 0) || null;
  }
  const reportBy = {};
  for (const c of cases.docs) {
    const d = c.data();
    (reportBy[`${d.ownerKind}_${d.ownerId}`] ||= []).push({ caseId: c.id, target: d.target, status: d.status, count: d.reportCount || 0, lastAt: ms(d.lastReportAt) });
  }
  const consentOut = (d) => (d ? { choice: d.choice || null, current: d.choice === "in" ? cards.consentIsCurrentIn(d) : null, version: d.version || null, at: ms(d.at) } : null);
  const photoInfo = (d) => ({
    cardPhotoUrl: d.cardPhotoUrl || null,
    cardPhotoAspect: d.cardPhotoAspect || null,
    cardPhotoHiRes: d.cardPhotoUrl ? d.cardPhotoHiRes !== false : null,
    cardPhotoChanges: Number.isInteger(d.cardPhotoChanges) ? d.cardPhotoChanges : 0,
    migrated: !d.cardPhotoUrl || (typeof d.cardPhotoPath === "string" && d.cardPhotoPath.startsWith("cardPhotos/")),
    cardCrop: d.cardCrop || null,
  });
  const rows = [];
  for (const p of pubs.docs) {
    const d = p.data();
    rows.push({
      kind: "adult", id: p.id, callsign: d.callsign || null, avatarUrl: d.avatarUrl || null,
      serial: Number.isInteger(d.signupNumber) ? d.signupNumber : null,
      tier: p.id === cards.FOUNDER_UID ? "founder" : d.cardTier || "unranked",
      rankOverride: overrideBy[p.id]?.rank || cards.TIER_OVERRIDES[p.id] || null,
      rankGiven: overrideBy[p.id]?.rank || null, rankCodeSet: !!cards.TIER_OVERRIDES[p.id],
      creator: creatorBy[p.id]?.label || null,
      circulation: d.circulation || 0, deck: deckBy[p.id] || 0, stats: d.cardStats || null, rankFloor: d.rankFloor || null,
      optOut: !!d.cardOptOut, consent: consentOut(consentBy[p.id]), packConsent: consentOut(packBy[p.id]),
      credits: creditBy[p.id] || { paid: 0, unused: 0, cents: 0, last: null },
      reports: reportBy[`adult_${p.id}`] || [],
      createdAt: ms(d.createdAt),
      ...photoInfo(d),
    });
  }
  for (const k of kids.docs) {
    const d = k.data();
    const link = linkBy[k.id] || {};
    const dep = depBy[`${link.guardianUid}/${link.dependentId}`] || {};
    rows.push({
      kind: "child", id: k.id, callsign: d.callsign || null, avatarUrl: d.avatarUrl || null,
      guardianUid: link.guardianUid || null, guardianCallsign: callsignBy[link.guardianUid] || null,
      serial: Number.isInteger(d.signupNumber) ? d.signupNumber : null,
      tier: d.cardTier || "unranked", rankOverride: overrideBy[k.id]?.rank || null, rankGiven: overrideBy[k.id]?.rank || null, rankCodeSet: false, creator: null,
      circulation: d.circulation || 0, deck: null, stats: d.cardStats || null, rankFloor: null,
      optOut: false, consent: null, packConsent: null,
      credits: null, reports: reportBy[`child_${k.id}`] || [],
      createdAt: ms(d.createdAt),
      ...photoInfo(dep), // the dependent doc is the source of a kid's card photo
      cardPhotoUrl: d.cardPhotoUrl || dep.cardPhotoUrl || null,
    });
  }
  const totalCreditCents = credits.docs.reduce((s, c) => s + (c.data().amountCents || 0), 0);
  return { rows, totals: { creditsSold: credits.size, creditCents: totalCreditCents }, generatedAt: Date.now() };
});

// Admin portal (2026-11-26): hand out a card rank, or take one back.
// { ownerKind: "adult"|"child", ownerId, rank: <rank> | null }. Any rank but
// Diamond (and Founder); kids only Common–Epic. Common–Epic is a minimum
// (the player keeps climbing); Legendary / Onyx are fixed. Cards whose rank
// is Diamond or Founder can't be changed here.
export const setCardRank = onCall({ invoker: "public" }, async (request) => {
  if (request.auth?.uid !== ADMIN_UID) throw new HttpsError("permission-denied", "Admin only.");
  const { ownerKind, ownerId } = request.data || {};
  const rank = request.data?.rank ?? null;
  if (!["adult", "child"].includes(ownerKind) || typeof ownerId !== "string" || !/^[A-Za-z0-9]{20,40}$/.test(ownerId)) {
    throw new HttpsError("invalid-argument", "Bad card.");
  }
  const allowed = ownerKind === "child" ? cards.CHILD_GIVABLE_RANKS : cards.ADMIN_GIVABLE_RANKS;
  if (rank !== null && !allowed.includes(rank)) {
    throw new HttpsError("invalid-argument", ownerKind === "child" ? "Kids' cards can be given Common to Epic." : "Pick Common, Uncommon, Rare, Epic, Legendary or Onyx.");
  }
  const db = getFirestore();
  const pubRef = db.collection(ownerKind === "child" ? "childPublicProfiles" : "publicProfiles").doc(ownerId);
  const ref = db.collection("cardRankOverrides").doc(ownerId);
  const [pub, cur] = await Promise.all([pubRef.get(), ref.get()]);
  if (!pub.exists) throw new HttpsError("not-found", "Card not found.");
  if (ownerKind === "adult" && (ownerId === cards.FOUNDER_UID || cards.TIER_OVERRIDES[ownerId])) {
    throw new HttpsError("failed-precondition", "This card's rank is set in code (Founder or Diamond) and can't be changed here.");
  }
  if (cur.exists && cur.data().rank === "diamond") {
    throw new HttpsError("failed-precondition", "This card is Diamond. Diamond is only changed with scripts/set-card-rank.mjs.");
  }
  if (rank === null) await ref.delete();
  else await ref.set({ rank, callsign: pub.data().callsign || null, setAt: FieldValue.serverTimestamp(), source: "admin" });
  const shown = await recomputeRank(db, ownerKind, ownerId);
  return { ok: true, rank: shown, given: rank };
});

// ===========================================================================
// Packing List emails (Majors, 2026-11-28) — scope: claude/atlas-packing-list-scope.md
// ===========================================================================

// A published, live Major whose list should be emailed about at all.
function packingEmailable(ev) {
  return ev?.isMajor === true && hasPackingList(ev) && ev.draft !== true && ev.deleted !== true && ev.canceled !== true && ev.testEvent !== true;
}

// One booking's people and their progress. Children come from the private
// attendeeDetails (keyed by dependentId); "self" when the booker plays.
async function packingStatusForBooking(db, eventId, bookingSnap, list) {
  const b = bookingSnap.data() || {};
  const hasKids = (b.attendeeCount || 1) > 1 || b.guardianPlaying === false;
  const [detailsSnap, packSnap] = await Promise.all([
    hasKids ? bookingSnap.ref.collection("attendeeDetails").get() : Promise.resolve(null),
    db.collection("events").doc(eventId).collection("packing").doc(bookingSnap.id).get(),
  ]);
  const kids = detailsSnap ? detailsSnap.docs.map((d) => ({ id: d.data().dependentId || d.id, name: d.data().callsign || "Your child" })) : [];
  const ticks = packSnap.exists ? packSnap.data().attendees || {} : {};
  return packingAttendeeKeys(b, kids.map((k) => k.id)).map((key) => ({
    key,
    name: key === "self" ? "You" : kids.find((k) => k.id === key)?.name || "Your child",
    progress: packingProgress(list, ticks[key]),
  }));
}

async function sendPackingEmail(resend, to, { eyebrow, headline, intro, block, subject }) {
  const html = fillTemplate(packingListTemplate, {
    "[EYEBROW]": eyebrow,
    "[HEADLINE]": headline,
    "[INTRO_LINE]": intro,
    "[PACKING_BLOCK]": block,
  });
  const { error } = await resend.emails.send({ from: BOOKING_EMAIL_FROM, to, subject, html });
  if (error) throw new Error(String(error.message || error));
}

// Reminder, 3 days out (decision 20): only bookings with an unticked
// required item, for anyone on the booking. Daily at 10 AM Detroit; "3 days
// out" is counted in the event's own time zone. packingReminderSentFor on
// the event (= the date it was sent for) keeps it to once, and lets a
// rescheduled event get a fresh reminder.
export const sendPackingListReminders = onSchedule(
  { schedule: "0 10 * * *", timeZone: "America/Detroit", secrets: [resendApiKey], timeoutSeconds: 540 },
  async () => {
    const db = getFirestore();
    const today = localDateIn("America/Detroit");
    const snap = await db.collection("events").where("date", ">=", addDaysStr(today, 2)).where("date", "<=", addDaysStr(today, 4)).get();
    const resend = new Resend(resendApiKey.value());
    for (const evDoc of snap.docs) {
      const ev = evDoc.data();
      if (!packingEmailable(ev) || ev.packingReminderSentFor === ev.date) continue;
      const tz = timeZoneForState(ev.venueState);
      if (ev.date !== addDaysStr(localDateIn(tz), 3)) continue;
      // Marked first: a crash mid-run skips the rest rather than double-sending.
      await evDoc.ref.update({ packingReminderSentFor: ev.date });
      const list = ev.packingList;
      const byId = new Map(packingItems(list).map((i) => [i.id, i]));
      const bookings = await evDoc.ref.collection("bookings").get();
      let sent = 0;
      for (const bSnap of bookings.docs) {
        try {
          const people = await packingStatusForBooking(db, evDoc.id, bSnap, list);
          const short = people.filter((p) => p.progress.missingRequired.length > 0);
          if (!short.length) continue;
          const email = (await db.collection("users").doc(bSnap.id).get()).data()?.email;
          if (!email) continue;
          const missing = new Set(short.flatMap((p) => p.progress.missingRequired));
          const who = short.map((p) => `${escapeHtml(p.name)}: ${p.progress.missingRequired.length} still to pack (${p.progress.missingRequired.map((id) => escapeHtml(byId.get(id)?.label || "")).filter(Boolean).slice(0, 6).join(", ")}${p.progress.missingRequired.length > 6 ? ", …" : ""})`).join("<br>");
          await sendPackingEmail(resend, email, {
            subject: `3 days out: packing list for ${ev.title || "your event"}`,
            eyebrow: "Packing reminder",
            headline: `${escapeHtml(ev.title || "Your event")} is in 3 days.`,
            intro: `Some required items aren't ticked off yet.<br><br>${who}<br><br>Already packed them? Tick them off in Atlas so you're ready at the gate.`,
            block: renderPackingBlock(list, evDoc.id, { title: "The full list", missing }),
          });
          sent += 1;
        } catch (err) {
          console.error(`sendPackingListReminders: ${evDoc.id}/${bSnap.id} failed:`, err?.message || err);
        }
      }
      console.log(`sendPackingListReminders: ${evDoc.id} — ${sent} reminder(s).`);
    }
  }
);

// "Packing List updated" (scope §4): a real list change on a published Major
// starts a 10-minute window (packingUpdatePendingAt); the sweep below sends
// one email per booking once the window closes, so a burst of saves sends
// once. The editor only bumps packingList.version on a real content change.
export const queuePackingListUpdate = onDocumentUpdated("events/{eventId}", async (event) => {
  const before = event.data.before.data() || {};
  const after = event.data.after.data() || {};
  if ((before.packingList?.version || null) === (after.packingList?.version || null)) return;
  if (!packingEmailable(after) || after.packingUpdatePendingAt) return;
  // Nothing to tell anyone about once the event's day has passed.
  if ((after.endDate || after.date || "") < localDateIn(timeZoneForState(after.venueState))) return;
  await event.data.after.ref.update({ packingUpdatePendingAt: FieldValue.serverTimestamp() });
});

export const sendPackingListUpdates = onSchedule(
  { schedule: "every 10 minutes", timeZone: "America/Detroit", secrets: [resendApiKey], timeoutSeconds: 300 },
  async () => {
    const db = getFirestore();
    const cutoff = new Date(Date.now() - 10 * 60 * 1000);
    const snap = await db.collection("events").where("packingUpdatePendingAt", "<=", cutoff).get();
    if (snap.empty) return;
    const resend = new Resend(resendApiKey.value());
    for (const evDoc of snap.docs) {
      const ev = evDoc.data();
      const pendingAt = ev.packingUpdatePendingAt?.toDate?.() || cutoff;
      // Clear first (only if no newer edit re-armed it), so a slow send
      // can't be picked up twice by the next sweep.
      const claimed = await db.runTransaction(async (t) => {
        const cur = (await t.get(evDoc.ref)).data() || {};
        if (cur.packingUpdatePendingAt?.toMillis?.() !== ev.packingUpdatePendingAt?.toMillis?.()) return false;
        t.update(evDoc.ref, { packingUpdatePendingAt: FieldValue.delete() });
        return true;
      });
      if (!claimed || !packingEmailable(ev)) continue;
      const bookings = await evDoc.ref.collection("bookings").get();
      let sent = 0;
      for (const bSnap of bookings.docs) {
        // Booked after the first edit: their confirmation already had a
        // current list.
        const bookedAt = bSnap.data().bookedAt?.toDate?.();
        if (bookedAt && bookedAt > pendingAt) continue;
        try {
          const email = (await db.collection("users").doc(bSnap.id).get()).data()?.email;
          if (!email) continue;
          await sendPackingEmail(resend, email, {
            subject: `Packing list updated: ${ev.title || "your event"}`,
            eyebrow: "Packing list updated",
            headline: `${escapeHtml(ev.title || "Your event")} has a new packing list.`,
            intro: `The organizer changed the packing list. New items start unticked in Atlas; anything removed is gone from your list.`,
            block: renderPackingBlock(ev.packingList, evDoc.id, { title: "The current list" }),
          });
          sent += 1;
        } catch (err) {
          console.error(`sendPackingListUpdates: ${evDoc.id}/${bSnap.id} failed:`, err?.message || err);
        }
      }
      console.log(`sendPackingListUpdates: ${evDoc.id} — ${sent} email(s).`);
    }
  }
);

// ===========================================================================
// Venue approval for Atlas Major events (2026-11-28) — see venueRequests.js.
// Majors publish only through publishMajorEvent (firestore.rules refuses a
// client draft→live flip on a Major). A claimed Atlas field owned by someone
// else must approve first: approve / decline / counter on dates, times and
// capacity. Emails both ways; the owners app shows a Venue Requests card.
// ===========================================================================

const VENUE_EMAIL_FROM = "Airsoft Atlas <hello@airsoftatlas.app>";
const VENUE_HISTORY_MAX = 20;

function venueEmailBlock({ title, rows, note, noteBy, buttonText, url }) {
  const rowHtml = rows.filter(([, v]) => v).map(([k, v]) => `<tr>
              <td style="padding:6px 0; font-family:Helvetica,Arial,sans-serif; font-size:13px; color:#686C72; width:110px; vertical-align:top;">${escapeHtml(k)}</td>
              <td style="padding:6px 0; font-family:'Space Grotesk',Helvetica,Arial,sans-serif; font-weight:700; font-size:14px; color:#002C48;">${escapeHtml(v)}</td>
            </tr>`).join("");
  const noteHtml = note
    ? `<div style="margin-top:14px; padding:12px 14px; background:#FFFFFF; border:1px solid #E4E4DC; border-radius:8px; font-family:Helvetica,Arial,sans-serif; font-size:14px; line-height:1.55; color:#2A2E33; white-space:pre-wrap;"><b>${escapeHtml(noteBy || "Note")}:</b> ${escapeHtml(note)}</div>`
    : "";
  return `<tr>
    <td class="atlas-px" style="padding:24px 40px 0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td style="background:#F2F2ED; border:1px solid #E4E4DC; border-radius:10px; padding:22px 24px;">
          <div style="font-family:'IBM Plex Mono','Courier New',monospace; font-size:10px; font-weight:600; letter-spacing:0.1em; color:#686C72; text-transform:uppercase; margin-bottom:10px;">${escapeHtml(title)}</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rowHtml}</table>
          ${noteHtml}
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:18px;"><tr>
            <td style="background:#1554B8; border-radius:999px;">
              <a href="${url}" style="display:inline-block; padding:11px 22px; font-family:'Space Grotesk',Helvetica,Arial,sans-serif; font-weight:700; font-size:14px; color:#FFFFFF; text-decoration:none;">${escapeHtml(buttonText)}</a>
            </td>
          </tr></table>
        </td>
      </tr></table>
    </td>
  </tr>
`;
}

async function sendVenueEmail(db, ownerUid, { subject, eyebrow, headline, intro, block }) {
  const email = (await db.collection("owners").doc(ownerUid).get()).data()?.email;
  if (!email) { console.warn(`venue email: no email on owners/${ownerUid}`); return; }
  try {
    const resend = new Resend(resendApiKey.value());
    const { error } = await resend.emails.send({
      from: VENUE_EMAIL_FROM, to: email, subject,
      html: fillTemplate(venueRequestTemplate, { "[EYEBROW]": escapeHtml(eyebrow), "[HEADLINE]": escapeHtml(headline), "[INTRO_LINE]": intro, "[BODY_BLOCK]": block }),
    });
    if (error) console.error("venue email: Resend error:", error);
  } catch (err) {
    console.error("venue email failed:", err?.message || err);
  }
}

function venueHistory(vr, entry) {
  return [...(Array.isArray(vr?.history) ? vr.history : []), entry].slice(-VENUE_HISTORY_MAX);
}

function venueCallableError(err) {
  if (err instanceof VenueRequestError) return new HttpsError("invalid-argument", err.message);
  return err;
}

async function loadHostedMajor(db, eventId) {
  if (typeof eventId !== "string" || !eventId) throw new HttpsError("invalid-argument", "Missing event.");
  const ref = db.collection("events").doc(eventId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "That event no longer exists.");
  return { ref, ev: snap.data() };
}

// Organizer taps Publish (editor or events list). Publishes straight away
// unless the venue is someone else's claimed Atlas field — then it's sent to
// that field's owner and stays hidden until they approve.
export const publishMajorEvent = onCall({ invoker: "public", secrets: [resendApiKey] }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  const uid = request.auth.uid;
  const db = getFirestore();
  const { ref, ev } = await loadHostedMajor(db, request.data?.eventId);
  if (ev.isMajor !== true || ev.hostOwnerId !== uid) throw new HttpsError("permission-denied", "Only the event's organizer can publish it.");
  if (ev.deleted || ev.canceled) throw new HttpsError("failed-precondition", "This event is canceled or deleted.");
  if (!ev.date) throw new HttpsError("failed-precondition", "Add a date before publishing.");
  // Every Major needs payouts set up to publish, free or paid (Michael,
  // 2026-12-13): Atlas Major is for real event organizers, not casual
  // weekend games. Same check checkout makes (ownerBookingsLive). Drafts
  // still save; already-published events aren't touched.
  const organizer = (await db.collection("owners").doc(uid).get()).data() || {};
  if (!ownerBookingsLive(organizer)) {
    throw new HttpsError("failed-precondition", "Set up payouts to publish. Every Atlas Major event needs payouts set up before it goes live, including free events. You can still save it as a draft.");
  }
  const note = cleanNote(request.data?.note);

  let field = null;
  if (typeof ev.venueFieldId === "string" && ev.venueFieldId) {
    const fs = await db.collection("fields").doc(ev.venueFieldId).get();
    field = fs.exists ? fs.data() : null;
  }
  if (approvalNeeded(field, uid) === "none") {
    await ref.update({ draft: false, venueLinked: !!field, venueRequest: FieldValue.delete() });
    return { status: "published" };
  }

  const vr = ev.venueRequest || null;
  const sameVenue = vr && vr.fieldId === ev.venueFieldId;
  if (sameVenue && vr.status === "approved" && sameTerms(ev, vr.terms)) {
    await ref.update({ draft: false, venueLinked: true });
    return { status: "published" };
  }
  if (sameVenue && vr.status === "pending" && sameTerms(ev, vr.terms) && !note) {
    return { status: "pending", fieldName: vr.fieldName };
  }

  const organizerName = ev.hostName || organizer.organizerName || organizer.name || "An organizer";
  const terms = termsOf(ev);
  const now = new Date();
  const next = {
    fieldId: ev.venueFieldId,
    fieldName: field.name || "your field",
    fieldOwnerUid: field.ownerId,
    organizerUid: uid,
    organizerName,
    status: "pending",
    terms,
    counter: null,
    note,
    lastBy: "organizer",
    round: (sameVenue ? vr.round || 0 : 0) + 1,
    updatedAt: now,
    history: venueHistory(sameVenue ? vr : null, { by: "organizer", action: "proposed", terms, note, at: now }),
  };
  await ref.update({ draft: true, venueLinked: false, venueRequest: next });

  const resent = next.round > 1;
  await sendVenueEmail(db, field.ownerId, {
    subject: `${resent ? "Updated event request" : "Event request"}: ${ev.title || "a Major"} at ${next.fieldName}`,
    eyebrow: resent ? "Updated event request" : "New event request",
    headline: `${organizerName} wants to run an event at ${next.fieldName}.`,
    intro: `${escapeHtml(organizerName)} is using Atlas Major to run <b>${escapeHtml(ev.title || "an event")}</b> at your field. It won't be listed or sold to players until you approve it. You can approve it, decline it, or suggest different dates, times or a player cap.`,
    block: venueEmailBlock({
      title: "The proposed event",
      rows: [["Event", ev.title || ""], ["Organizer", organizerName], ["When", describeTerms(terms)], ["Ticket", ev.price ? String(ev.price) : ""], ["About", String(ev.description || "").slice(0, 300) + (String(ev.description || "").length > 300 ? "…" : "")]],
      note, noteBy: organizerName,
      buttonText: "Review in the owners app", url: OWNER_APP_URL,
    }),
  });
  return { status: "pending", fieldName: next.fieldName };
});

// The venue (the linked field's owner) answers a pending request.
export const respondVenueRequest = onCall({ invoker: "public", secrets: [resendApiKey] }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  const uid = request.auth.uid;
  const db = getFirestore();
  const action = request.data?.action;
  if (!["approve", "decline", "counter"].includes(action)) throw new HttpsError("invalid-argument", "Unknown action.");
  try {
    const { ref, ev } = await loadHostedMajor(db, request.data?.eventId);
    const vr = ev.venueRequest;
    if (!vr || vr.status !== "pending") throw new HttpsError("failed-precondition", "This request isn't waiting on you anymore.");
    const field = (await db.collection("fields").doc(vr.fieldId).get()).data() || {};
    if (field.ownerId !== uid || vr.fieldOwnerUid !== uid) throw new HttpsError("permission-denied", "Only the venue's owner can answer this request.");
    const note = cleanNote(request.data?.note);
    const now = new Date();
    const venueName = vr.fieldName || field.name || "The venue";

    if (action === "approve") {
      if (!sameTerms(ev, vr.terms)) throw new HttpsError("failed-precondition", "The organizer changed this event after sending it. They'll need to send it again.");
      await ref.update({
        draft: false, venueLinked: true,
        "venueRequest.status": "approved", "venueRequest.note": note, "venueRequest.lastBy": "venue", "venueRequest.updatedAt": now,
        "venueRequest.history": venueHistory(vr, { by: "venue", action: "approved", note, at: now }),
      });
      await sendVenueEmail(db, vr.organizerUid, {
        subject: `Approved: ${ev.title || "your event"} at ${venueName}`,
        eyebrow: "Venue approved",
        headline: `${venueName} approved your event.`,
        intro: `<b>${escapeHtml(ev.title || "Your event")}</b> is now live in the Atlas player app and open for bookings.`,
        block: venueEmailBlock({ title: "Approved", rows: [["Venue", venueName], ["When", describeTerms(vr.terms)]], note, noteBy: venueName, buttonText: "Open Atlas Major", url: MAJOR_APP_URL }),
      });
      return { status: "approved" };
    }

    if (action === "decline") {
      await ref.update({
        "venueRequest.status": "declined", "venueRequest.note": note, "venueRequest.lastBy": "venue", "venueRequest.updatedAt": now,
        "venueRequest.history": venueHistory(vr, { by: "venue", action: "declined", note, at: now }),
      });
      await sendVenueEmail(db, vr.organizerUid, {
        subject: `Declined: ${ev.title || "your event"} at ${venueName}`,
        eyebrow: "Venue declined",
        headline: `${venueName} declined your event.`,
        intro: `<b>${escapeHtml(ev.title || "Your event")}</b> stays unpublished. You can change it and send it again, or pick a different venue.`,
        block: venueEmailBlock({ title: "Declined", rows: [["Venue", venueName], ["Proposed", describeTerms(vr.terms)]], note, noteBy: venueName, buttonText: "Open Atlas Major", url: MAJOR_APP_URL }),
      });
      return { status: "declined" };
    }

    const counter = normalizeCounter(request.data?.counter);
    if (sameTerms(counter, vr.terms)) throw new HttpsError("invalid-argument", "That's the same as what they proposed. Approve it instead, or change something.");
    await ref.update({
      "venueRequest.status": "countered", "venueRequest.counter": counter, "venueRequest.note": note, "venueRequest.lastBy": "venue", "venueRequest.updatedAt": now,
      "venueRequest.history": venueHistory(vr, { by: "venue", action: "countered", terms: counter, note, at: now }),
    });
    const changed = changedTermLabels(vr.terms, counter);
    await sendVenueEmail(db, vr.organizerUid, {
      subject: `${venueName} suggested changes to ${ev.title || "your event"}`,
      eyebrow: "Venue suggested changes",
      headline: `${venueName} wants different ${changed.join(" and ") || "terms"}.`,
      intro: `Accept their version in Atlas Major and <b>${escapeHtml(ev.title || "your event")}</b> goes live straight away. Or change the event and send it again.`,
      block: venueEmailBlock({ title: "Their suggestion", rows: [["You proposed", describeTerms(vr.terms)], ["They suggest", describeTerms(counter)]], note, noteBy: venueName, buttonText: "Review in Atlas Major", url: MAJOR_APP_URL }),
    });
    return { status: "countered" };
  } catch (err) {
    throw venueCallableError(err);
  }
});

// The organizer accepts the venue's counter: the event takes the venue's
// dates/times/capacity and goes live.
export const acceptVenueCounter = onCall({ invoker: "public", secrets: [resendApiKey] }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  const uid = request.auth.uid;
  const db = getFirestore();
  const { ref, ev } = await loadHostedMajor(db, request.data?.eventId);
  if (ev.isMajor !== true || ev.hostOwnerId !== uid) throw new HttpsError("permission-denied", "Only the event's organizer can do that.");
  const vr = ev.venueRequest;
  if (!vr || vr.status !== "countered" || !vr.counter) throw new HttpsError("failed-precondition", "There's no suggestion from the venue to accept.");
  if (ev.deleted || ev.canceled) throw new HttpsError("failed-precondition", "This event is canceled or deleted.");
  const c = termsOf(vr.counter);
  const now = new Date();
  await ref.update({
    date: c.date, endDate: c.endDate || null, startTime: c.startTime, endTime: c.endTime, maxCapacity: c.maxCapacity, checkInBy: c.checkInBy,
    draft: false, venueLinked: true,
    "venueRequest.status": "approved", "venueRequest.terms": c, "venueRequest.counter": null, "venueRequest.note": "",
    "venueRequest.lastBy": "organizer", "venueRequest.updatedAt": now,
    "venueRequest.history": venueHistory(vr, { by: "organizer", action: "accepted", terms: c, note: "", at: now }),
  });
  await sendVenueEmail(db, vr.fieldOwnerUid, {
    subject: `Confirmed: ${ev.title || "the event"} at ${vr.fieldName}`,
    eyebrow: "Event confirmed",
    headline: `${vr.organizerName || "The organizer"} accepted your changes.`,
    intro: `<b>${escapeHtml(ev.title || "The event")}</b> is now live on Atlas with your dates, times and player cap.`,
    block: venueEmailBlock({ title: "Confirmed", rows: [["Event", ev.title || ""], ["When", describeTerms(c)]], buttonText: "Open the owners app", url: OWNER_APP_URL }),
  });
  return { status: "published" };
});

// ===========================================================================
// Event analytics tracking (2026-12-02) — page views + checkout funnel
// ===========================================================================
// Scope: project doc claude/atlas-major-analytics-scope.md (decision 24).
// Pure logic and the data shape live in eventStats.js. Everything under
// eventStats/ is server-only (firestore.rules denies all client access);
// owners read it through getEventFunnel, which returns counts only — never
// who viewed an event or who walked away from a checkout.

async function eventStatsFieldOwner(db, eventData, cache = {}) {
  if (!eventData?.fieldId || eventData.hostOwnerId) return null;
  if (!(eventData.fieldId in cache)) {
    cache[eventData.fieldId] = (await db.collection("fields").doc(eventData.fieldId).get()).data()?.ownerId || null;
  }
  return cache[eventData.fieldId];
}

async function recordCheckoutStart(db, eventId, uid, timeZone) {
  const dayKey = statsDayKey(timeZone);
  const rootRef = db.collection("eventStats").doc(eventId);
  const markerRef = rootRef.collection("checkouts").doc(uid);
  await db.runTransaction(async (t) => {
    const marker = await t.get(markerRef);
    const plan = planCheckoutStart(marker.exists ? marker.data() : null, dayKey);
    const now = new Date();
    t.set(markerRef, {
      ...(plan.newStarter ? { firstStartedAt: now } : {}),
      lastStartedAt: now, lastStartDate: dayKey, starts: FieldValue.increment(1),
    }, { merge: true });
    if (plan.newStarter) {
      t.set(rootRef, { checkoutsStarted: FieldValue.increment(1), updatedAt: now }, { merge: true });
    }
    if (plan.countToday) {
      t.set(rootRef.collection("days").doc(dayKey), { date: dayKey, checkoutsStarted: FieldValue.increment(1) }, { merge: true });
    }
  });
}

// Player app: called once when an event page opens. Signed-in players only
// (a signed-out visitor is simply not counted); never throws for an
// ordinary miss, so the page never shows an error over analytics.
export const logEventView = onCall(async (request) => {
  if (!request.auth) return { counted: false };
  const eventId = request.data?.eventId;
  if (!isValidEventId(eventId)) return { counted: false };
  const uid = request.auth.uid;
  const db = getFirestore();
  const eventSnap = await db.collection("events").doc(eventId).get();
  if (!eventSnap.exists) return { counted: false };
  const eventData = eventSnap.data();
  let fieldData = null;
  if (eventData.fieldId) fieldData = (await db.collection("fields").doc(eventData.fieldId).get()).data() || null;
  if (shouldSkipView({ eventData, viewerUid: uid, fieldOwnerId: fieldData?.ownerId || null })) return { counted: false };
  const dayKey = statsDayKey(timeZoneForState(eventData.venueState || stateFromCity(fieldData?.city)));
  const rootRef = db.collection("eventStats").doc(eventId);
  const viewerRef = rootRef.collection("viewers").doc(uid);
  const counted = await db.runTransaction(async (t) => {
    const [viewer, root] = await Promise.all([t.get(viewerRef), t.get(rootRef)]);
    const plan = planView(viewer.exists ? viewer.data() : null, dayKey);
    if (!plan.count) return false;
    const now = new Date();
    t.set(viewerRef, {
      ...(plan.newViewer ? { firstViewedAt: now } : {}),
      lastViewDate: dayKey, viewDays: FieldValue.increment(1),
    }, { merge: true });
    t.set(rootRef, {
      views: FieldValue.increment(1),
      ...(plan.newViewer ? { uniqueViewers: FieldValue.increment(1) } : {}),
      ...(root.exists && root.data()?.trackingSince ? {} : { trackingSince: dayKey }),
      updatedAt: now,
    }, { merge: true });
    t.set(rootRef.collection("days").doc(dayKey), {
      date: dayKey, views: FieldValue.increment(1),
      ...(plan.newViewer ? { newViewers: FieldValue.increment(1) } : {}),
    }, { merge: true });
    return true;
  });
  return { counted };
});

// Owners/Major apps' Analytics > Funnel. Counts per event, for events the
// caller hosts (Major) or whose field they own. Events they can't read are
// left out of the answer rather than failing the whole call.
export const getEventFunnel = onCall({ memory: "512MiB", timeoutSeconds: 120 }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  let eventIds;
  try {
    eventIds = normalizeFunnelRequest(request.data);
  } catch (err) {
    throw new HttpsError("invalid-argument", err.message);
  }
  const uid = request.auth.uid;
  const db = getFirestore();
  const ownerCache = {};
  const out = {};
  await Promise.all(eventIds.map(async (eventId) => {
    const eventSnap = await db.collection("events").doc(eventId).get();
    if (!eventSnap.exists) return;
    const eventData = eventSnap.data();
    const fieldOwnerId = await eventStatsFieldOwner(db, eventData, ownerCache);
    if (!canReadEventStats({ eventData, callerUid: uid, fieldOwnerId })) return;
    const rootRef = db.collection("eventStats").doc(eventId);
    const [root, days, viewers, starters, bookings] = await Promise.all([
      rootRef.get(),
      rootRef.collection("days").get(),
      rootRef.collection("viewers").select().get(),
      rootRef.collection("checkouts").select().get(),
      db.collection("events").doc(eventId).collection("bookings").select("uid", "paid", "isTest").get(),
    ]);
    out[eventId] = summarizeFunnel({
      root: root.exists ? root.data() : null,
      days: days.docs.map((d) => d.data()),
      viewerUids: viewers.docs.map((d) => d.id),
      starterUids: starters.docs.map((d) => d.id),
      bookings: bookings.docs.map((d) => ({ uid: d.data().uid || d.id, paid: !!d.data().paid, isTest: !!d.data().isTest })),
    });
  }));
  return { events: out };
});

// ===========================================================================
// Player home area (2026-12-02) — approximate location for owner analytics
// ===========================================================================
// Saved when the player app's load-time location prompt is answered. Only a
// rounded point (~7 miles) and the state, in server-only playerAreas/{uid}
// (firestore.rules denies clients). Owners get totals via getAudienceAreas.
export const saveHomeArea = onCall(async (request) => {
  if (!request.auth) return { saved: false };
  let area;
  try {
    area = normalizeArea(request.data);
  } catch (err) {
    throw new HttpsError("invalid-argument", err.message);
  }
  const ref = getFirestore().collection("playerAreas").doc(request.auth.uid);
  const prev = (await ref.get()).data();
  if (sameArea(prev, area)) return { saved: false };
  await ref.set({ ...area, updatedAt: new Date() });
  return { saved: true };
});

// The account's own data goes with it.
export const onUserDeletedPlayerArea = onDocumentDeleted("users/{uid}", async (event) => {
  await getFirestore().collection("playerAreas").doc(event.params.uid).delete().catch(() => {});
});

// ===========================================================================
// Deactivate / Delete my account (legal review 2026-12-13). Privacy Policy
// section 5 promises both; see functions/accountClosure.js for the rules.
// Kept on purpose: events/*/bookings (booking records), Stripe payments,
// waiverSignatures. accountDeletions/{uid} is an admin-only log of each run
// (no personal details), so a partial failure can be finished by hand.
// ===========================================================================

async function isOwnerAccount(db, uid) {
  return (await db.collection("owners").doc(uid).get()).exists;
}

// Every step runs even if an earlier one fails; failures are logged by
// step name and the run is marked "partial".
async function purgePlayerAccount(db, uid, reason) {
  const logRef = db.collection("accountDeletions").doc(uid);
  await logRef.set({ reason, startedAt: new Date(), status: "running" });
  const failed = [];
  const step = async (name, fn) => {
    try { await fn(); } catch (err) { failed.push(name); console.error(`purgePlayerAccount ${uid} ${name}:`, err?.message || err); }
  };
  const bucket = getStorage().bucket();
  const userRef = db.collection("users").doc(uid);

  // Child profiles: private first (pulls team rosters, card copies, public
  // links), then their photos. Deleting the docs below also fires
  // onChildDependentWritten, which repeats this harmlessly.
  await step("children", async () => {
    const deps = await userRef.collection("dependents").get();
    for (const d of deps.docs) {
      await makeChildPrivate(db, uid, d.id);
      const dep = d.data();
      if (dep.avatarPath) await bucket.file(dep.avatarPath).delete().catch(() => {});
      if (dep.cardPhotoPath) await bucket.file(dep.cardPhotoPath).delete().catch(() => {});
    }
  });
  await step("teams", async () => {
    const members = await db.collectionGroup("members").where("uid", "==", uid).get();
    await commitInChunks(db, members.docs.map((d) => (b) => b.delete(d.ref)));
  });
  for (const [col, field] of UID_FIELD_QUERIES) {
    await step(`${col}.${field}`, async () => {
      const snap = await db.collection(col).where(field, "==", uid).get();
      await commitInChunks(db, snap.docs.map((d) => (b) => b.delete(d.ref)));
    });
  }
  for (const col of UID_KEYED_COLLECTIONS) {
    await step(col, () => db.recursiveDelete(db.collection(col).doc(uid)));
  }
  await step("photos", () => bucket.deleteFiles({ prefix: `avatars/${uid}/` }));
  // Fires onPublicProfileDeletedCardPhoto, which deletes the card photo.
  await step("publicProfile", () => db.collection("publicProfiles").doc(uid).delete());
  // users/{uid} and every subcollection (favorites, dependents, vouchers,
  // the per-player booking copies, feed, skins, patches...).
  await step("userDoc", () => db.recursiveDelete(userRef));
  await step("signIn", async () => {
    await getAuth().deleteUser(uid).catch((err) => { if (err?.code !== "auth/user-not-found") throw err; });
  });
  await logRef.set({ finishedAt: new Date(), status: failed.length ? "partial" : "done", failedSteps: failed }, { merge: true });
  return { ok: failed.length === 0, failedSteps: failed };
}

// Hide the account and sign out (the app signs out after this returns).
export const deactivateMyAccount = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  const uid = request.auth.uid;
  const db = getFirestore();
  const userRef = db.collection("users").doc(uid);
  if (!(await userRef.get()).exists) throw new HttpsError("not-found", "No player account found.");
  const kids = await userRef.collection("childPublic").get();
  for (const k of kids.docs) await makeChildPrivate(db, uid, k.id);
  const pubRef = db.collection("publicProfiles").doc(uid);
  await userRef.set({ deactivatedAt: new Date() }, { merge: true });
  if ((await pubRef.get()).exists) await pubRef.update({ deactivated: true });
  return { ok: true, childrenMadePrivate: kids.size };
});

// Signing in again brings the account back (the app calls this when it
// sees deactivatedAt on the signed-in player's own doc).
export const reactivateMyAccount = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  const uid = request.auth.uid;
  const db = getFirestore();
  const userRef = db.collection("users").doc(uid);
  const snap = await userRef.get();
  if (!snap.exists || !snap.data().deactivatedAt) return { ok: true, reactivated: false };
  await userRef.update({ deactivatedAt: FieldValue.delete() });
  const pubRef = db.collection("publicProfiles").doc(uid);
  if ((await pubRef.get()).exists) await pubRef.update({ deactivated: FieldValue.delete() });
  return { ok: true, reactivated: true };
});

// Delete now. Needs a sign-in in the last 15 minutes (the app re-checks
// the password, or Google, first; code sign-in users sign in again).
export const deleteMyAccount = onCall({ timeoutSeconds: 300, memory: "512MiB" }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  const uid = request.auth.uid;
  if (!signedInRecently(request.auth.token?.auth_time, Date.now())) {
    throw new HttpsError("failed-precondition", "For your security, sign out, sign back in, and then delete your account.");
  }
  const db = getFirestore();
  if (await isOwnerAccount(db, uid)) {
    throw new HttpsError("failed-precondition", "This account also runs a field or events on Atlas. Email support@airsoftatlas.app to close it.");
  }
  const out = await purgePlayerAccount(db, uid, "requested");
  if (!out.ok) console.error("deleteMyAccount: partial", uid, out.failedSteps);
  return { ok: true };
});

// Daily: delete accounts deactivated 12+ months ago with no sign-in since.
// Owner/organizer accounts are skipped and logged for a manual look.
export const purgeDeactivatedAccounts = onSchedule({ schedule: "every day 04:30", timeZone: "America/Detroit", timeoutSeconds: 540, memory: "512MiB" }, async () => {
  const db = getFirestore();
  const now = Date.now();
  const snap = await db.collection("users").where("deactivatedAt", "<=", purgeCutoff(now)).limit(50).get();
  for (const d of snap.docs) {
    const uid = d.id;
    const deactivatedAtMs = d.data().deactivatedAt?.toMillis?.() ?? NaN;
    const authUser = await getAuth().getUser(uid).catch(() => null);
    const lastSignInMs = authUser?.metadata?.lastSignInTime ? Date.parse(authUser.metadata.lastSignInTime) : NaN;
    if (!purgeDue({ deactivatedAtMs, lastSignInMs, nowMs: now })) continue;
    if (await isOwnerAccount(db, uid)) {
      await db.collection("accountDeletions").doc(uid).set({ reason: "inactive", status: "skipped_owner", checkedAt: new Date() }, { merge: true });
      continue;
    }
    await purgePlayerAccount(db, uid, "inactive");
  }
});

// Owners/Major apps' Analytics > Audience: where players come from, as
// totals only (by state, by distance band), for events the caller hosts or
// whose field they own. Events they can't read are skipped.
export const getAudienceAreas = onCall({ memory: "512MiB", timeoutSeconds: 120 }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  let eventIds;
  try {
    eventIds = normalizeFunnelRequest(request.data);
  } catch (err) {
    throw new HttpsError("invalid-argument", err.message);
  }
  const uid = request.auth.uid;
  const db = getFirestore();
  const ownerCache = {};
  const fieldPoints = {};
  const attendance = [];
  await Promise.all(eventIds.map(async (eventId) => {
    const eventSnap = await db.collection("events").doc(eventId).get();
    if (!eventSnap.exists) return;
    const ev = eventSnap.data();
    const fieldOwnerId = await eventStatsFieldOwner(db, ev, ownerCache);
    if (!canReadEventStats({ eventData: ev, callerUid: uid, fieldOwnerId })) return;
    let point = typeof ev.lat === "number" && typeof ev.lng === "number" ? { lat: ev.lat, lng: ev.lng } : null;
    if (!point && ev.fieldId) {
      if (!(ev.fieldId in fieldPoints)) {
        const f = (await db.collection("fields").doc(ev.fieldId).get()).data() || {};
        fieldPoints[ev.fieldId] = typeof f.lat === "number" && typeof f.lng === "number" ? { lat: f.lat, lng: f.lng } : null;
      }
      point = fieldPoints[ev.fieldId];
    }
    const bookings = await db.collection("events").doc(eventId).collection("bookings").select("uid", "isTest").get();
    bookings.docs.forEach((d) => {
      if (d.data().isTest) return;
      attendance.push({ uid: d.data().uid || d.id, eventPoint: point });
    });
  }));
  const uids = [...new Set(attendance.map((a) => a.uid))];
  const areas = {};
  for (let i = 0; i < uids.length; i += 300) {
    const refs = uids.slice(i, i + 300).map((u) => db.collection("playerAreas").doc(u));
    if (refs.length === 0) continue;
    const snaps = await db.getAll(...refs);
    snaps.forEach((s) => { if (s.exists) areas[s.id] = s.data(); });
  }
  return summarizeAreas(attendance, areas);
});


// Phase B checkout drafts (createBookingCheckout): the webhook deletes each
// one when its booking lands. Anything older than 7 days was never paid
// (Stripe sessions expire within 24h), so it's safe to drop. Server-only
// collection; createdAt is set when the draft is written.
export const sweepCheckoutDrafts = onSchedule({ schedule: "every 24 hours", timeZone: "America/Detroit" }, async () => {
  const db = getFirestore();
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  let removed = 0;
  for (;;) {
    const snap = await db.collection("checkoutDrafts").where("createdAt", "<", cutoff).limit(300).get();
    if (snap.empty) break;
    const batch = db.batch();
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    removed += snap.size;
    if (snap.size < 300) break;
  }
  if (removed) console.log(`sweepCheckoutDrafts: removed ${removed} stale draft(s).`);
  // Guest checkouts never paid (Phase C) and expired rate-limit windows.
  let guests = 0;
  for (;;) {
    const snap = await db.collection("guestCheckouts").where("createdAt", "<", cutoff).limit(300).get();
    const stale = snap.docs.filter((d) => d.data().status !== "done");
    if (stale.length) { const b = db.batch(); stale.forEach((d) => b.delete(d.ref)); await b.commit(); guests += stale.length; }
    if (snap.size < 300) break;
  }
  const rl = await db.collection("guestRateLimits").where("expiresAt", "<", new Date()).limit(500).get();
  if (!rl.empty) { const b = db.batch(); rl.docs.forEach((d) => b.delete(d.ref)); await b.commit(); }
  if (guests || !rl.empty) console.log(`sweepCheckoutDrafts: removed ${guests} unpaid guest checkout(s), ${rl.size} rate window(s).`);
  // Paid guest checkouts, 6 months after their event ended (same retention
  // as registration answers, answersDeleteBefore). The bookings, accounts and
  // child profiles they created stay; only this purchase record goes.
  const keepAfter = answersDeleteBefore();
  let paidGone = 0;
  for (;;) {
    const snap = await db.collection("guestCheckouts").where("eventEndDate", "<", keepAfter).limit(300).get();
    if (snap.empty) break;
    const b = db.batch();
    snap.docs.forEach((d) => b.delete(d.ref));
    await b.commit();
    paidGone += snap.size;
    if (snap.size < 300) break;
  }
  if (paidGone) console.log(`sweepCheckoutDrafts: removed ${paidGone} guest checkout(s) past retention.`);
});

// ===========================================================================
// Registration answers after booking (Phase B3, 2026-12-09). Logic in
// answers.js. Plan: claude/atlas-phase-b-app-checkout-plan.md.
// ===========================================================================

// Ticket keys on a booking (older party bookings: child ids from the private
// attendeeDetails, read only when the booking has children).
async function bookingTicketKeys(bookingRef, booking) {
  if (Array.isArray(booking?.attendeePicks) && booking.attendeePicks.length > 0) return ticketKeysForBooking(booking);
  const hasKids = (booking?.attendees || []).some((a) => a?.kind === "minor");
  const det = hasKids ? await bookingRef.collection("attendeeDetails").get() : null;
  return ticketKeysForBooking(booking, det ? det.docs.map((d) => d.id) : []);
}

function ticketDisplayName(booking, key) {
  if (key === "self") return "you";
  const pick = (booking?.attendeePicks || []).find((p) => p?.key === key);
  return pick?.callsign || "your child";
}

// A player saves (or edits) one ticket's answers. Until ticket sales close,
// anything can change except must-ticks that were ticked. After that, only
// blank questions can be filled (questions added late). Partial saves are
// fine; the reply says how many required answers are still missing.
export const saveRegistrationAnswers = onCall({ invoker: "public" }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const uid = request.auth.uid;
  const eventId = String(request.data?.eventId || "");
  const key = String(request.data?.key || "");
  const raw = request.data?.answers;
  if (!eventId || !key || !raw || typeof raw !== "object" || Array.isArray(raw)) throw new HttpsError("invalid-argument", "Missing answers.");
  const db = getFirestore();
  const eventRef = db.collection("events").doc(eventId);
  const eventSnap = await eventRef.get();
  if (!eventSnap.exists) throw new HttpsError("not-found", "Event not found.");
  const eventData = eventSnap.data();
  const reg = eventData.registration;
  if (!reg || typeof reg !== "object") throw new HttpsError("failed-precondition", "This event has no questions to answer.");
  const bookingRef = eventRef.collection("bookings").doc(uid);
  const bookingSnap = await bookingRef.get();
  if (!bookingSnap.exists) throw new HttpsError("not-found", "You don't have a ticket to this event.");
  const booking = bookingSnap.data();
  const keys = await bookingTicketKeys(bookingRef, booking);
  if (!keys.includes(key)) throw new HttpsError("invalid-argument", "That ticket isn't on your booking.");
  const { fieldData } = await resolveEventHost(db, eventData);
  try {
    assertEventStillOpen(eventData, fieldData);
  } catch {
    throw new HttpsError("failed-precondition", "This event has ended, so answers can't be changed.");
  }
  const salesClosed = isSalesClosed(eventData, eventData.venueState || stateFromCity(fieldData?.city), Date.now());
  const regRef = eventRef.collection("registrations").doc(`${uid}_${key}`);
  const prevSnap = await regRef.get();
  const prev = prevSnap.exists ? prevSnap.data() : null;
  const merged = mergeAnswerEdit(reg, prev?.answers, raw, { salesClosed });
  const ctx = ticketContext(booking, key, normalizeSelectionGroups(eventData));
  let cleaned;
  try {
    cleaned = checkTicketAnswers(reg, { ...ctx, answers: merged, app: true });
  } catch (err) {
    if (err instanceof RegistrationError) throw new HttpsError("invalid-argument", err.message);
    throw err;
  }
  const changed = !prev || JSON.stringify(prev.answers || {}) !== JSON.stringify(cleaned.answers);
  const pick = (booking.attendeePicks || []).find((p) => p?.key === key);
  const now = new Date();
  if (changed) {
    await regRef.set({
      uid, eventId, key,
      kind: pick?.kind || (key === "self" ? "adult" : "minor"),
      ...(pick?.callsign ? { callsign: pick.callsign } : {}),
      answers: cleaned.answers,
      answeredAt: prev?.answeredAt || now,
      // "edited [date]" on the roster: only a change to answers that existed.
      editedAt: prev ? now : null,
      source: prev?.source || "app",
      eventEndDate: eventData.endDate || eventData.date || null,
      // Guest-checkout fields (Phase C) survive an answer edit.
      ...(prev?.contact ? { contact: prev.contact } : {}),
      ...(prev?.answeredBy ? { answeredBy: prev.answeredBy, ackedForYou: prev.ackedForYou || null, agreementsConfirmedAt: prev.agreementsConfirmedAt || null } : {}),
    });
  }
  return { saved: changed, missing: cleaned.missing.length, salesClosed };
});

// Phase C4 (2026-12-10): an adult whose guest ticket was bought by someone
// else confirms, when signing the waiver, the agreements the buyer ticked
// for them. { eventId } → { ok }. Only their own ticket; no-op if already done.
export const confirmMyAgreements = onCall({ invoker: "public" }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const uid = request.auth.uid;
  const eventId = String(request.data?.eventId || "");
  if (!eventId) throw new HttpsError("invalid-argument", "Missing event.");
  const db = getFirestore();
  const regRef = db.collection("events").doc(eventId).collection("registrations").doc(`${uid}_self`);
  await db.runTransaction(async (t) => {
    const snap = await t.get(regRef);
    if (!snap.exists || snap.data().uid !== uid || !snap.data().answeredBy || snap.data().agreementsConfirmedAt) return;
    t.update(regRef, { agreementsConfirmedAt: new Date() });
  });
  return { ok: true };
});

// Organizer: email ticket holders who still owe required answers (after
// adding questions). { send: false } only counts them, for the "Email the N
// ticket holders?" prompt; { send: true } emails each account once (a
// parent for their children's tickets too). At most once per 6 hours.
const ANSWERS_EMAIL_GAP_MS = 6 * 3600 * 1000;
export const emailMissingAnswers = onCall({ secrets: [resendApiKey], invoker: "public", timeoutSeconds: 300 }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const callerUid = request.auth.uid;
  const eventId = String(request.data?.eventId || "");
  const send = request.data?.send === true;
  if (!eventId) throw new HttpsError("invalid-argument", "Missing event.");
  const db = getFirestore();
  const eventRef = db.collection("events").doc(eventId);
  const eventSnap = await eventRef.get();
  if (!eventSnap.exists) throw new HttpsError("not-found", "Event not found.");
  const eventData = eventSnap.data();
  if (eventData.hostOwnerId !== callerUid && callerUid !== ADMIN_UID) throw new HttpsError("permission-denied", "Only this event's organizer can do that.");
  const reg = eventData.registration;
  if (!registrationHasRequired(reg)) return { accounts: 0, sent: 0, failed: 0 };
  const groups = normalizeSelectionGroups(eventData);
  const [bookingsSnap, regsSnap] = await Promise.all([eventRef.collection("bookings").get(), eventRef.collection("registrations").get()]);
  const answersById = Object.fromEntries(regsSnap.docs.map((d) => [d.id, d.data().answers || {}]));
  const targets = [];
  for (const d of bookingsSnap.docs) {
    const b = d.data();
    if (b.isTest) continue; // internal booking (host, Atlas admin): nothing to answer
    const keys = await bookingTicketKeys(d.ref, b);
    const names = keys.filter((k) => missingForTicket(reg, ticketContext(b, k, groups), answersById[`${d.id}_${k}`]).length > 0).map((k) => ticketDisplayName(b, k));
    if (names.length) targets.push({ uid: d.id, names });
  }
  if (!send) return { accounts: targets.length, sent: 0, failed: 0 };
  const last = eventData.answersEmailAt?.toMillis?.() || 0;
  if (Date.now() - last < ANSWERS_EMAIL_GAP_MS) throw new HttpsError("resource-exhausted", "An email about missing answers went out in the last 6 hours. Try again later.");
  if (targets.length === 0) return { accounts: 0, sent: 0, failed: 0 };
  await eventRef.update({ answersEmailAt: new Date() });
  const ownerSnap = eventData.hostOwnerId ? await db.collection("owners").doc(eventData.hostOwnerId).get() : null;
  const organizerName = ownerSnap?.data()?.organizerName || eventData.hostName || null;
  const resend = new Resend(resendApiKey.value());
  let sent = 0;
  let failed = 0;
  for (const tgt of targets) {
    try {
      const email = (await getAuth().getUser(tgt.uid)).email;
      if (!email) { failed += 1; continue; }
      const m = renderMissingAnswersEmail({ organizerName, eventTitle: eventData.title || "your event", eventDate: formatEventDateForEmail(eventData.date, eventData.endDate), ticketNames: tgt.names });
      const { error } = await resend.emails.send({ from: ATLAS_EMAIL_FROM, to: email, subject: m.subject, html: m.html });
      if (error) { failed += 1; console.error(`emailMissingAnswers: ${tgt.uid}:`, error); } else sent += 1;
    } catch (err) {
      failed += 1;
      console.error(`emailMissingAnswers: ${tgt.uid}:`, err?.message || err);
    }
  }
  console.log(`emailMissingAnswers: ${eventId} by ${callerUid}: ${sent} sent, ${failed} failed of ${targets.length}`);
  return { accounts: targets.length, sent, failed };
});

// A booking that goes away (free self-cancel, admin delete) takes its
// answers with it. A moved booking's answers were already copied to the new
// account in the same transaction (adminMoveBooking).
export const onBookingDeletedRegistrations = onDocumentDeleted("events/{eventId}/bookings/{uid}", async (event) => {
  const db = getFirestore();
  const { eventId, uid } = event.params;
  const snap = await db.collection("events").doc(eventId).collection("registrations").where("uid", "==", uid).get();
  if (snap.empty) return;
  const batch = db.batch();
  snap.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
});

// A canceled booking (deleted, or turned into a voucher, which deletes it)
// gives its discount code use back (Michael, 2026-12-08). A moved booking
// keeps its use (the move deletes the old doc too, so check movedBookings).
export const onBookingDeletedDiscount = onDocumentDeleted("events/{eventId}/bookings/{uid}", async (event) => {
  const b = event.data?.data();
  if (!b?.discountKey || !b.discountOwnerId) return;
  const db = getFirestore();
  const { eventId, uid } = event.params;
  if ((await db.collection("movedBookings").doc(movedBookingId(eventId, uid)).get()).exists) return;
  const buyerUid = b.movedFrom?.uid || uid;
  const { codeRef, redemptionRef } = discountRefs(db, b.discountOwnerId, b.discountKey, buyerUid);
  await db.runTransaction(async (t) => {
    const [c, r] = await Promise.all([t.get(codeRef), t.get(redemptionRef)]);
    if (c.exists) t.update(codeRef, { uses: Math.max(0, (c.data().uses || 0) - 1) });
    if (r.exists) t.update(redemptionRef, { count: Math.max(0, (r.data().count || 0) - 1) });
  });
});

// Answers are deleted 6 months after the event (Luke, 2026-12-08).
export const sweepRegistrations = onSchedule({ schedule: "every 24 hours", timeZone: "America/Detroit" }, async () => {
  const db = getFirestore();
  const before = answersDeleteBefore();
  let removed = 0;
  for (;;) {
    const snap = await db.collectionGroup("registrations").where("eventEndDate", "<", before).limit(300).get();
    if (snap.empty) break;
    const batch = db.batch();
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    removed += snap.size;
    if (snap.size < 300) break;
  }
  if (removed) console.log(`sweepRegistrations: removed ${removed} answer doc(s) older than ${before}.`);
});

// ===========================================================================
// Guest checkout (Phase C, 2026-12-10). Buy a verified organizer's Major
// from their own website, no app or account. Pure logic in guest.js; the
// price path is the app's (priceTicketList, ticketFees, applyDiscount).
// Plan: claude/atlas-phase-c-guest-checkout-plan.md.
// ===========================================================================

const GUEST_RATE_WINDOW_MS = 3600 * 1000;
const GUEST_RATE_MAX = 10; // checkouts per hour, per IP and per buyer email

// Is guest checkout open for this event right now? { ok } or { ok:false, reason }.
async function guestAvailability(db, eventData) {
  if (!eventData || eventData.canceled || eventData.draft) return { ok: false, reason: "not_available" };
  if (!isMajorEvent(eventData) || eventData.guestCheckout !== true) return { ok: false, reason: "not_available" };
  const owner = (await db.collection("owners").doc(eventData.hostOwnerId).get()).data() || {};
  if (owner.organizerVerified !== true) return { ok: false, reason: "not_available" };
  if (owner.deactivatedAt) return { ok: false, reason: "not_available" };
  if (!owner.payoutsEnabled || !owner.stripeConnectAccountId) return { ok: false, reason: "not_available" };
  return { ok: true, owner };
}

// The guest page asks first (public, read-only): can I sell here?
export const getGuestCheckoutInfo = onCall({ invoker: "public" }, async (request) => {
  const eventId = String(request.data?.eventId || "");
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(eventId)) return { available: false };
  const db = getFirestore();
  const snap = await db.collection("events").doc(eventId).get();
  if (!snap.exists) return { available: false };
  const eventData = snap.data();
  const a = await guestAvailability(db, eventData);
  if (!a.ok) return { available: false, title: eventData.title || null };
  const { fieldData } = await resolveEventHost(db, eventData);
  let salesClosed = false;
  try { assertSalesOpen(eventData, fieldData); } catch { salesClosed = true; }
  return {
    available: !salesClosed,
    salesClosed,
    title: eventData.title || null,
    organizerName: a.owner.organizerName || eventData.hostName || null,
    logoUrl: a.owner.organizerLogoUrl || eventData.hostLogoUrl || null,
    feeModel: majorFeeModel(eventData),
    // Organizers who handle cancellations themselves (noCancelVouchers): the
    // page's no-refunds line says the organizer handles any refund instead of
    // promising a voucher.
    hostHandlesRefunds: a.owner?.noCancelVouchers === true,
  };
});

async function takeGuestRate(db, key) {
  const ref = db.collection("guestRateLimits").doc(createHash("sha256").update(key).digest("hex").slice(0, 32));
  return db.runTransaction(async (t) => {
    const s = await t.get(ref);
    const r = nextRateCount(s.exists ? s.data() : null, Date.now(), GUEST_RATE_WINDOW_MS, GUEST_RATE_MAX);
    t.set(ref, { ...r.next, expiresAt: new Date(r.next.windowStart + GUEST_RATE_WINDOW_MS) });
    return r.ok;
  });
}

function guestHttpsError(err) {
  if (err instanceof GuestError) return new HttpsError("invalid-argument", err.message);
  return ticketHttpsError(err);
}

// Starts a guest purchase. reCAPTCHA (App Check) is enforced: only the real
// page, used by a person, can call this. Nothing is booked and no account is
// made here; the webhook does that once Stripe confirms the payment.
export const createGuestCheckout = onCall({ secrets: [stripeSecretKey], invoker: "public", enforceAppCheck: true }, async (request) => {
  const db = getFirestore();
  const eventId = String(request.data?.eventId || "");
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(eventId)) throw new HttpsError("invalid-argument", "Missing event.");
  const ip = String(request.rawRequest?.headers?.["x-forwarded-for"] || request.rawRequest?.ip || "").split(",")[0].trim() || "unknown";
  const buyerEmail = normEmail(request.data?.buyer?.email);
  const [ipOk, emailOk] = await Promise.all([takeGuestRate(db, `ip:${ip}`), buyerEmail ? takeGuestRate(db, `email:${buyerEmail}`) : Promise.resolve(true)]);
  if (!ipOk || !emailOk) throw new HttpsError("resource-exhausted", "Too many checkout attempts. Wait an hour and try again.");

  const eventRef = db.collection("events").doc(eventId);
  const eventSnap = await eventRef.get();
  if (!eventSnap.exists) throw new HttpsError("not-found", "Event not found.");
  const eventData = eventSnap.data();
  const avail = await guestAvailability(db, eventData);
  if (!avail.ok) throw new HttpsError("failed-precondition", `Tickets for this event are available in the Atlas app. Open Atlas and search for ${eventData.title || "the event"}.`);
  const ownerData = avail.owner;
  const { fieldData } = await resolveEventHost(db, eventData);
  assertSalesOpen(eventData, fieldData);

  let req;
  try {
    req = readGuestRequest(request.data, {
      eventDate: eventData.date,
      youth: readYouthRules(eventData),
      hasRules: Array.isArray(eventData.rules) && eventData.rules.filter(Boolean).length > 0,
    });
  } catch (err) {
    throw guestHttpsError(err);
  }
  // Waivers signed on the page by the buyer for everyone (2026-12-18).
  let sigs;
  try {
    sigs = readGuestSignatures(request.data, {
      waiver: eventData.waiver || null,
      venueWaiver: hasVenueWaiver(eventData) ? eventData.venueWaiver : null,
      buyer: req.buyer,
      groups: req.groups,
    });
  } catch (err) {
    throw guestHttpsError(err);
  }
  const nameOf = (t) => `${t.label} (${t.firstName})`;
  let purchase;
  try {
    purchase = priceTicketList({ eventData, fieldData, tickets: req.tickets, nameOf, app: false });
  } catch (err) {
    throw guestHttpsError(err);
  }

  // Adults who already have this event booked in the app: refused here so
  // nobody pays twice (worded so it doesn't say which email).
  const accounts = await Promise.all(req.groups.map(async (g) => {
    try { return (await getAuth().getUserByEmail(g.email)).uid; } catch { return null; }
  }));
  const booked = await Promise.all(accounts.map((uid) => (uid ? eventRef.collection("bookings").doc(uid).get() : Promise.resolve(null))));
  if (booked.some((s) => s?.exists)) throw new HttpsError("already-exists", "Someone on this order already has a ticket to this event. Check the emails, or remove their ticket.");

  // Discount code: "per player" counts the buyer's account (none yet = 0).
  const buyerUid = accounts[req.groups.findIndex((g) => g.isBuyer)] ?? (await getAuth().getUserByEmail(req.buyer.email).then((u) => u.uid).catch(() => null));
  const discount = request.data?.discountCode
    ? await resolveDiscountCode(db, { uid: buyerUid, eventId, eventData, fieldData, code: request.data.discountCode })
    : null;
  const discountResult = discount ? discountPurchase(purchase, discount.doc) : { discountCents: 0 };

  // Hard caps per ticket; add-on stock (no hold on this path: a rare
  // overshoot of a stocked add-on is possible, as with role caps).
  await assertTicketCapacity(eventRef, eventData, purchase);
  const catalog = Array.isArray(fieldData.rentals) ? fieldData.rentals : [];
  if (purchase.addons.combined.some((p) => stockOf(catalog.find((r) => r.id === p.id)) != null)) {
    const [bSnap, hSnap] = await Promise.all([eventRef.collection("bookings").get(), eventRef.collection("rentalHolds").get()]);
    const holds = hSnap.docs.map((d) => ({ ...d.data(), uid: d.id, expiresAtMs: d.data().expiresAt?.toMillis?.() ?? 0 }));
    try {
      assertRentalStock(catalog, purchase.addons.combined.map((r) => ({ id: r.id, qty: r.qty })), countBookedRentals(bSnap.docs.map((d) => d.data())), countHeldRentals(holds, Date.now(), null));
    } catch (err) {
      throw new HttpsError("failed-precondition", err.message);
    }
  }

  const rentalsCents = purchase.addons.rentalsCents;
  if (purchase.ticketsTotalCents + rentalsCents <= 0) throw new HttpsError("failed-precondition", "This event doesn't have a valid price set.");
  const fees = ticketFees({ entries: purchase.entries, rentalsCents, uncapped: true });
  const feeModel = majorFeeModel(eventData);
  const passFee = feeModel === "pass_to_player";
  const splitFee = feeModel === "split_processing";
  const money = splitGuestMoney({
    tickets: purchase.tickets.map((t) => ({ key: t.key, entryPriceCents: t.entryPriceCents, addonsCents: (t.addonDetails || []).reduce((s, a) => s + a.priceCents * a.qty, 0) })),
    groups: req.groups,
    feeModel,
  });
  if (money.totals.bookingFeeCents !== fees.bookingFeeCents) throw new Error("guest fee split mismatch");

  const venue = eventData.fieldName || fieldData.name || "";
  const ticketLines = ticketLineItems({ entries: purchase.entries, labels: purchase.tickets.map((t) => t.label ? `${t.firstName} · ${t.label}` : t.firstName), perTicketFees: fees.perTicketFees, passFee })
    .map((l) => ({
      price_data: { currency: "usd", product_data: { name: eventData.title, description: `Entry to ${eventData.title} at ${venue}${l.label ? ` — ${l.label}` : ""}` }, unit_amount: l.unitCents },
      quantity: l.quantity,
    }));
  const lineItems = [
    ...ticketLines,
    ...purchase.addons.combined.filter((r) => r.priceCents > 0).map((r) => ({ price_data: { currency: "usd", product_data: { name: `Add-on: ${r.name}` }, unit_amount: r.priceCents }, quantity: r.qty })),
    ...(splitFee && fees.splitPassedCents > 0 ? [{ price_data: { currency: "usd", product_data: { name: "Atlas Fee", description: "Covers card payment processing for your tickets." }, unit_amount: fees.splitPassedCents }, quantity: 1 }] : []),
  ];

  // Everything the webhook needs, saved before the session exists.
  const guestRef = db.collection("guestCheckouts").doc();
  await guestRef.set({
    status: "open",
    eventId,
    hostOwnerId: eventData.hostOwnerId,
    buyer: req.buyer,
    groups: req.groups,
    acks: req.acks,
    tickets: purchase.tickets.map((t) => ({
      key: t.key, kind: t.kind, isBuyer: t.isBuyer, firstName: t.firstName, lastName: t.lastName,
      email: t.email || null, phone: t.phone || null, dob: t.dob, parentKey: t.parentKey || null,
      needsGuardian: t.needsGuardian === true, fullFace: t.fullFace === true,
      selections: selectionPairs(t.selections), label: t.label || "",
      addons: (t.addonDetails || []).map((a) => ({ id: a.id, name: a.name, priceCents: a.priceCents, qty: a.qty })),
      answers: t.cleanAnswers || {}, entryPriceCents: t.entryPriceCents,
    })),
    money,
    priceTier: purchase.priceTier || null,
    discount: discountResult.discountCents > 0 ? { key: discount.key, display: discount.display, ownerId: discount.ownerId, cents: discountResult.discountCents } : null,
    // Signed waivers, written as waiverSignatures by the webhook once paid.
    signatures: sigs.required ? {
      ...sigs,
      signedAt: new Date(),
      ip,
      userAgent: String(request.rawRequest?.headers?.["user-agent"] || "").slice(0, 300),
    } : null,
    createdAt: new Date(),
    // For the cleanup: paid guest checkouts hold names, emails, phones and
    // birthdates, so they're deleted 6 months after the event, like answers.
    eventEndDate: eventData.endDate || eventData.date || null,
  });

  const stripe = new Stripe(stripeSecretKey.value());
  const back = `https://playerapp.airsoftatlas.app/book/?e=${encodeURIComponent(eventId)}`;
  const sessionParams = {
    mode: "payment",
    customer_email: req.buyer.email,
    line_items: lineItems,
    payment_intent_data: {
      application_fee_amount: fees.bookingFeeCents,
      transfer_data: { destination: ownerData.stripeConnectAccountId },
    },
    metadata: {
      kind: "guestBooking",
      eventId,
      guestCheckoutId: guestRef.id,
      hostOwnerId: eventData.hostOwnerId,
      isMajor: "true",
      bookingFeeCents: String(fees.bookingFeeCents),
      expectedTotalCents: String(money.totals.amountTotalCents),
      // Lasting record of the Terms version the buyer agreed to (the
      // guestCheckouts doc is deleted 6 months after the event).
      termsVersion: req.acks.termsVersion,
    },
    success_url: `${back}&paid=${guestRef.id}`,
    cancel_url: `${back}&cancelled=1`,
  };
  clampExpiryToSalesCutoff(sessionParams, eventData, fieldData);
  let session;
  try {
    session = await stripe.checkout.sessions.create(sessionParams, { idempotencyKey: `guest-checkout:${guestRef.id}` });
  } catch (err) {
    console.error("createGuestCheckout: Stripe session failed:", err?.message || err);
    throw new HttpsError("internal", "Couldn't start checkout. Try again.");
  }
  await guestRef.update({ sessionId: session.id });
  return { url: session.url, guestCheckoutId: guestRef.id, totalCents: money.totals.amountTotalCents };
});

// Guest page: check a discount code before paying (per-player limit by the
// buyer's email). Same protections as checkout.
export const previewGuestDiscountCode = onCall({ invoker: "public", enforceAppCheck: true }, async (request) => {
  const db = getFirestore();
  const ip = String(request.rawRequest?.headers?.["x-forwarded-for"] || request.rawRequest?.ip || "").split(",")[0].trim() || "unknown";
  if (!(await takeGuestRate(db, `code:${ip}`))) throw new HttpsError("resource-exhausted", "Too many code tries. Wait an hour and try again.");
  const eventId = String(request.data?.eventId || "");
  const code = String(request.data?.code || "");
  if (!eventId || !code.trim()) throw new HttpsError("invalid-argument", "Enter a code.");
  const snap = await db.collection("events").doc(eventId).get();
  if (!snap.exists) throw new HttpsError("not-found", "Event not found.");
  const eventData = snap.data();
  if (!(await guestAvailability(db, eventData)).ok) return { ok: false, reason: "Codes aren't available here." };
  const { fieldData } = await resolveEventHost(db, eventData);
  const email = normEmail(request.data?.email);
  const uid = email ? await getAuth().getUserByEmail(email).then((u) => u.uid).catch(() => null) : null;
  try {
    const r = await resolveDiscountCode(db, { uid, eventId, eventData, fieldData, code });
    return { ok: true, key: r.key, code: r.display, kind: r.doc.kind, percentOff: r.doc.percentOff ?? null, amountOffCents: r.doc.amountOffCents ?? null, label: discountLabel(r.doc), floorCents: DISCOUNT_FLOOR_CENTS };
  } catch (err) {
    if (err instanceof HttpsError) return { ok: false, reason: err.message };
    throw err;
  }
});

// Webhook: a paid guest purchase becomes one normal booking per adult.
async function handleGuestPaid(db, session) {
  const m = session.metadata || {};
  const guestRef = db.collection("guestCheckouts").doc(String(m.guestCheckoutId || "-"));
  const gSnap = await guestRef.get();
  if (!gSnap.exists || gSnap.data().eventId !== m.eventId) {
    console.error(`stripeWebhook: guest session ${session.id} has no matching guest checkout.`);
    await recordPaymentIssue(db, session, { kind: "booking", reason: "bad_metadata", note: "Guest checkout record missing." });
    return;
  }
  const g = gSnap.data();
  if (g.status === "done") return;
  if (g.money.totals.amountTotalCents !== session.amount_total) {
    console.error(`stripeWebhook: guest ${guestRef.id} amount mismatch — expected ${g.money.totals.amountTotalCents}, Stripe charged ${session.amount_total}. NOTHING booked.`);
    await recordPaymentIssue(db, session, { kind: "booking", reason: "amount_mismatch", expectedCents: g.money.totals.amountTotalCents });
    return;
  }
  const eventId = g.eventId;
  const eventRef = db.collection("events").doc(eventId);
  const tByKey = Object.fromEntries(g.tickets.map((t) => [t.key, t]));
  const auth = getAuth();
  // Accounts first (outside any transaction), saved so a replay reuses them.
  const resolved = { ...(g.resolved || {}) };
  for (const grp of g.groups) {
    if (resolved[grp.id]) continue;
    let uid = null;
    let created = false;
    try {
      uid = (await auth.getUserByEmail(grp.email)).uid;
    } catch {
      uid = (await auth.createUser({ email: grp.email, emailVerified: false, displayName: `${grp.firstName} ${grp.lastName}` })).uid;
      created = true;
    }
    resolved[grp.id] = { uid, created };
  }
  await guestRef.update({ resolved });

  const now = new Date();
  const results = [];
  for (const grp of g.groups) {
    const { uid, created } = resolved[grp.id];
    const bookingRef = eventRef.collection("bookings").doc(uid);
    const mirrorRef = db.collection("users").doc(uid).collection("bookings").doc(eventId);
    const own = grp.ownKey ? tByKey[grp.ownKey] : null;
    const kids = grp.childKeys.map((k) => tByKey[k]);
    const share = g.money.groups[grp.id];
    const disc = grp.isBuyer && g.discount ? g.discount : null;
    const discRefs = disc ? discountRefs(db, disc.ownerId, disc.key, uid) : null;
    const out = await db.runTransaction(async (t) => {
      const userRef = db.collection("users").doc(uid);
      const pubRef = db.collection("publicProfiles").doc(uid);
      const [eventSnap, existing, depsSnap, discCodeSnap, discRedSnap, userSnap, pubSnap] = await Promise.all([
        t.get(eventRef),
        t.get(bookingRef),
        kids.length ? t.get(db.collection("users").doc(uid).collection("dependents")) : Promise.resolve(null),
        discRefs ? t.get(discRefs.codeRef) : Promise.resolve(null),
        discRefs ? t.get(discRefs.redemptionRef) : Promise.resolve(null),
        t.get(userRef),
        t.get(pubRef),
      ]);
      if (existing.exists) return { skipped: true, mine: existing.data().guestCheckoutId === guestRef.id };
      const eventData = eventSnap.data() || {};
      const code = await reserveBookingCode(t, db, eventId);
      // Children: reuse a matching child profile (same name + birthday), else make one.
      const existingDeps = depsSnap ? depsSnap.docs.map((d) => ({ id: d.id, ...d.data() })) : [];
      const kidIds = {};
      const newDeps = [];
      for (const k of kids) {
        const fullName = `${k.firstName} ${k.lastName}`;
        const match = existingDeps.find((d) => !d.graduatedAt && d.dob === k.dob && String(d.fullName || "").trim().toLowerCase() === fullName.toLowerCase());
        if (match) { kidIds[k.key] = match.id; continue; }
        const id = `g${guestRef.id.slice(0, 12)}${k.key}`;
        newDeps.push({ id, data: { fullName, callsign: k.firstName, dob: k.dob, avatar: "shield", createdAt: now, source: "guest" } });
        kidIds[k.key] = id;
      }
      // Waivers the buyer signed on the page (2026-12-18): read which docs
      // already exist (an account that signed itself keeps its own), still
      // in the read phase, before any write below.
      const sigDocs = guestSignatureDocs({
        sigs: g.signatures, uid, eventId, hostOwnerId: eventData.hostOwnerId, fieldId: eventData.fieldId || null,
        venueName: eventData.venueWaiver?.venueName || eventData.venueName || null,
        isBuyerGroup: grp.isBuyer, ownName: own ? `${own.firstName} ${own.lastName}` : null,
        kids: kids.map((k) => ({ id: kidIds[k.key], fullName: `${k.firstName} ${k.lastName}` })),
        signedAt: g.signatures?.signedAt || now, ip: g.signatures?.ip || null, userAgent: g.signatures?.userAgent || null,
        buyerName: `${g.buyer.firstName} ${g.buyer.lastName}`,
      });
      const sigSnaps = await Promise.all(sigDocs.map((d) => t.get(db.collection("waiverSignatures").doc(d.id))));
      for (const d of newDeps) t.set(db.collection("users").doc(uid).collection("dependents").doc(d.id), d.data);
      sigDocs.forEach((d, i) => { if (!sigSnaps[i].exists) t.set(db.collection("waiverSignatures").doc(d.id), d.data); });
      // Every other adult (and the buyer, if this order came from a page
      // that didn't sign) gets a private link to sign their own waivers,
      // for themselves and their children (2026-12-18).
      let waiverToken = null;
      if ((!grp.isBuyer || !g.signatures?.required) && (eventData.waiver || hasVenueWaiver(eventData))) {
        waiverToken = randomBytes(24).toString("base64url");
        t.set(db.collection("waiverLinks").doc(waiverToken), {
          uid, eventId, hostOwnerId: eventData.hostOwnerId || null, guestCheckoutId: guestRef.id,
          name: `${grp.firstName} ${grp.lastName}`, firstName: grp.firstName,
          kids: kids.map((k) => ({ id: kidIds[k.key], fullName: `${k.firstName} ${k.lastName}` })),
          createdAt: now,
        });
      }
      const keyOf = (tk) => (tk.key === grp.ownKey ? "self" : kidIds[tk.key]);
      const groupTickets = [own, ...kids].filter(Boolean);
      const attendeePicks = groupTickets.map((tk) => ({
        key: keyOf(tk),
        kind: tk.kind === "child" ? "minor" : "adult",
        ...(tk.kind === "child" ? { callsign: tk.firstName } : {}),
        selections: snapshotSelections(eventData, tk.selections),
        addons: tk.addons,
        entryPriceCents: tk.entryPriceCents,
      }));
      // The guest form's name and phone carry into the Atlas account: a new
      // account gets its profile now (onboarding prefilled, real name on the
      // waiver); an existing one only gets blanks filled. The public callsign
      // is a placeholder ("Terry T.") until the player picks their own.
      const callsign = userSnap.exists && userSnap.data().callsign ? userSnap.data().callsign : placeholderCallsign(grp.firstName, grp.lastName);
      const acct = accountProfileWrites(userSnap.exists ? userSnap.data() : null, pubSnap.exists, { email: grp.email, firstName: grp.firstName, lastName: grp.lastName, phone: formatPhone(grp.phone), callsign, now });
      if (acct.user) t.set(userRef, acct.user, { merge: true });
      if (acct.pub) t.set(pubRef, acct.pub);
      const guardianPlaying = !!own;
      const dependents = kids.map((k) => ({ id: kidIds[k.key], callsign: k.firstName, needsGuardian: k.needsGuardian, fullFace: k.fullFace }));
      const publicParty = attendeePublicFields({ callsign }, dependents, guardianPlaying);
      const firstSel = attendeePicks[0]?.selections || [];
      const addons = groupTickets.flatMap((tk) => tk.addons);
      t.set(bookingRef, {
        uid,
        fieldId: eventData.fieldId || null,
        hostOwnerId: eventData.hostOwnerId,
        teamId: null,
        callsign,
        avatarUrl: userSnap.exists ? userSnap.data().avatarUrl || null : null,
        bookedAt: now,
        paid: true,
        source: "guest",
        guestCheckoutId: guestRef.id,
        purchasedBy: grp.isBuyer ? null : { name: `${g.buyer.firstName} ${g.buyer.lastName}`, email: g.buyer.email },
        stripeCheckoutSessionId: session.id,
        amountPaidCents: share.amountPaidCents,
        bookingFeeCents: share.bookingFeeCents,
        ...(eventData.feeModel === "split_processing" ? { feeModel: "split_processing", passedFeeCents: share.passedFeeCents } : {}),
        ticketsTotalCents: share.ticketsTotalCents,
        priceTier: g.priceTier || null,
        selectedRentals: addons,
        attendeePicks,
        ...(firstSel.length ? { selections: firstSel } : {}),
        ...(disc ? { discountCode: disc.display, discountKey: disc.key, discountOwnerId: disc.ownerId, discountCents: disc.cents } : {}),
        ...publicParty,
      });
      // Children's private details (no waiver yet: guest buyers sign in the app after).
      for (const k of kids) {
        t.set(bookingRef.collection("attendeeDetails").doc(kidIds[k.key]), {
          kind: "minor", dependentId: kidIds[k.key], fullName: `${k.firstName} ${k.lastName}`, callsign: k.firstName, dob: k.dob, avatar: "shield", avatarUrl: null,
          guardianUid: uid, guardianName: `${grp.firstName} ${grp.lastName}`, guardianPhone: formatPhone(grp.phone),
          waiverSignatureId: null, waiverVersion: null, guardianNoticeVersion: null,
          guardianPlaying, needsGuardianOnSite: k.needsGuardian === true, fullFaceRequired: k.fullFace === true, source: "guest",
        });
      }
      t.set(mirrorRef, {
        eventId, fieldId: eventData.fieldId || null, hostOwnerId: eventData.hostOwnerId,
        eventTitle: eventData.title || null, fieldName: eventData.fieldName || null,
        date: eventData.date || null, endDate: eventData.endDate || null,
        bookedAt: now, paid: true, source: "guest",
        ...publicParty,
      });
      writeBookingCode(t, db, { code, eventId, uid, fieldId: eventData.fieldId || null, hostOwnerId: eventData.hostOwnerId || null, now });
      // Answers, one doc per ticket; the adult's own doc also keeps the
      // contact details typed on the guest page (private, like the answers).
      writeRegistrations(t, eventRef, {
        uid, eventId, eventData, now, source: "guest",
        tickets: groupTickets.map((tk) => ({ key: keyOf(tk), kind: tk.kind === "child" ? "minor" : "adult", callsign: tk.kind === "child" ? tk.firstName : null, cleanAnswers: tk.answers })),
      });
      if (own) {
        // Another adult in the purchase: the buyer filled in their answers and
        // ticked their agreements, so the app asks them to confirm those
        // themselves when they sign the waiver (confirmMyAgreements).
        const answeredBy = !grp.isBuyer && g.buyer ? `${g.buyer.firstName || ""} ${g.buyer.lastName || ""}`.trim() || null : null;
        const ackedForYou = answeredBy ? {
          guardianOnSite: kids.some((k) => k.needsGuardian) && g.acks?.guardianOnSite === true,
          fullFace: kids.some((k) => k.fullFace) && g.acks?.fullFaceAck === true,
        } : null;
        t.set(eventRef.collection("registrations").doc(`${uid}_self`), {
          contact: { fullName: `${own.firstName} ${own.lastName}`, email: grp.email, phone: grp.phone, dob: own.dob },
          ...(answeredBy ? { answeredBy, ackedForYou, agreementsConfirmedAt: null } : {}),
        }, { merge: true });
      }
      t.update(eventRef, { bookedCount: (eventData.bookedCount || 0) + groupTickets.length });
      if (discRefs) {
        if (discCodeSnap?.exists) t.update(discRefs.codeRef, { uses: (discCodeSnap.data().uses || 0) + 1 });
        t.set(discRefs.redemptionRef, { ownerId: disc.ownerId, key: disc.key, uid, count: (discRedSnap?.exists ? discRedSnap.data().count || 0 : 0) + 1, lastEventId: eventId, lastAt: now });
      }
      return { skipped: false, code, waiverToken };
    });
    if (out.skipped && !out.mine) {
      await recordPaymentIssue(db, session, { kind: "booking", reason: "bad_metadata", note: `Guest ${guestRef.id}: ${grp.email} already had a booking for this event; their part of the payment needs a refund or a move.` });
    }
    results.push({ grp, uid, created, code: out.code || null, skipped: out.skipped, waiverToken: out.waiverToken || null });
  }
  await guestRef.update({ status: "done", doneAt: now });

  // Emails (after the bookings exist). A failure is logged, never undoes anything.
  const eventData = (await eventRef.get()).data() || {};
  const owner = (await db.collection("owners").doc(eventData.hostOwnerId).get()).data() || {};
  const resend = new Resend(resendApiKey.value());
  const linkList = [];
  const host = eventData.hostLinks || {};
  const evLinks = eventData.links || {};
  for (const [k, label] of [["website", "Website"], ["discord", "Discord"]]) {
    const u = evLinks[k] || host[k];
    if (typeof u === "string" && /^https?:\/\//.test(u)) linkList.push({ label, url: u });
  }
  for (const r of results) {
    if (r.skipped) continue;
    try {
      const passwordLink = r.created ? await atlasPasswordLink(r.grp.email).catch(() => null) : null;
      const people = [r.grp.ownKey, ...r.grp.childKeys].filter(Boolean).map((k) => {
        const tk = tByKey[k];
        return { name: `${tk.firstName} ${tk.lastName}`, kind: tk.kind, picks: snapshotSelections(eventData, tk.selections).map((s) => s.choiceLabel).join(" · "), addons: tk.addons.map((a) => a.name).join(", ") };
      });
      // Organizer's message and this adult's orders (Majors, 2026-12-18).
      const gBooking = (await eventRef.collection("bookings").doc(r.uid).get()).data() || {};
      const gx = await majorOrderExtras(db, eventData, gBooking, { eventId, uid: r.uid, recipientName: `${r.grp.firstName} ${r.grp.lastName}` }).catch((err) => { console.error("guest orders:", err?.message || err); return null; });
      const mail = renderGuestConfirmationEmail({
        organizerName: owner.organizerName || eventData.hostName,
        logoUrl: owner.organizerLogoUrl || eventData.hostLogoUrl || null,
        eventTitle: eventData.title || "your event",
        eventDate: formatEventDateForEmail(eventData.date, eventData.endDate),
        venue: eventData.venueName || eventData.fieldName || null,
        recipientFirstName: r.grp.firstName,
        buyerName: r.grp.isBuyer ? null : `${g.buyer.firstName} ${g.buyer.lastName}`,
        people, code: r.code,
        amountPaidCents: r.grp.isBuyer ? g.money.totals.amountTotalCents : null,
        passwordLink, links: linkList,
        waiversSigned: g.signatures?.required === true && r.grp.isBuyer,
        waiverLink: r.waiverToken ? waiverLinkUrl(r.waiverToken) : null,
        extraHtml: gx ? renderOrganizerParagraphs({ organizerName: gx.organizerName || owner.organizerName, message: gx.message, attachedNames: gx.attachedNames, failedNames: gx.failedNames }) : "",
      });
      const { error } = await resend.emails.send({ from: BOOKING_EMAIL_FROM, to: r.grp.email, subject: mail.subject, html: mail.html, ...(gx?.attachments?.length ? { attachments: gx.attachments } : {}) });
      if (error) console.error(`guest email ${r.grp.email}:`, error);
    } catch (err) {
      console.error(`guest email ${r.grp.email}:`, err?.message || err);
    }
  }
}

// Waiver links (2026-12-18): the sign-in-free page at /sign/?t=<token>.
// The token (192 random bits, waiverLinks/{token}, no client access) is the
// only key: whoever has the email link can sign, the same as a forwarded
// confirmation email could be used to sign in.
async function loadWaiverLink(db, token) {
  if (!isWaiverToken(token)) return null;
  const ls = await db.collection("waiverLinks").doc(token).get();
  if (!ls.exists) return null;
  const link = ls.data();
  const es = await db.collection("events").doc(link.eventId).get();
  if (!es.exists) return null;
  const eventData = es.data();
  const steps = waiverStepsFor({ waiver: eventData.waiver || null, venueWaiver: hasVenueWaiver(eventData) ? eventData.venueWaiver : null, venueName: eventData.venueName || null });
  return { link, eventData, steps };
}
async function waiverLinkStatus(db, { link, eventData, steps }) {
  const owner = eventData.hostOwnerId ? (await db.collection("owners").doc(eventData.hostOwnerId).get()).data() || {} : {};
  const out = [];
  for (const s of steps) {
    const ids = waiverLinkSigIds({ uid: link.uid, eventId: link.eventId, kind: s.kind, kids: link.kids || [] });
    const snaps = await db.getAll(...ids.map((id) => db.collection("waiverSignatures").doc(id)));
    out.push({ ...s, signed: snaps.every((x) => x.exists) });
  }
  return {
    ok: true,
    canceled: eventData.canceled === true || eventData.deleted === true,
    eventTitle: eventData.title || "your event",
    eventDate: formatEventDateForEmail(eventData.date, eventData.endDate),
    venue: [eventData.venueName || eventData.fieldName, [eventData.venueCity, eventData.venueState].filter(Boolean).join(", ")].filter(Boolean).join(" · "),
    organizerName: owner.organizerName || eventData.hostName || null,
    logoUrl: owner.organizerLogoUrl || eventData.hostLogoUrl || null,
    name: link.name,
    kids: (link.kids || []).map((k) => k.fullName),
    steps: out,
  };
}

export const getWaiverLink = onCall({ invoker: "public" }, async (request) => {
  const db = getFirestore();
  const loaded = await loadWaiverLink(db, String(request.data?.token || ""));
  if (!loaded) return { ok: false };
  return waiverLinkStatus(db, loaded);
});

export const signWaiverLink = onCall({ invoker: "public" }, async (request) => {
  const db = getFirestore();
  const loaded = await loadWaiverLink(db, String(request.data?.token || ""));
  if (!loaded) throw new HttpsError("not-found", "This link isn't valid. Use the link in your latest Atlas email.");
  const { link, eventData, steps } = loaded;
  if (eventData.canceled || eventData.deleted) throw new HttpsError("failed-precondition", "This event was canceled.");
  let s;
  try {
    s = readWaiverLinkSign(request.data, { link, steps });
  } catch (err) {
    throw guestHttpsError(err);
  }
  const ip = String(request.rawRequest?.headers?.["x-forwarded-for"] || request.rawRequest?.ip || "").split(",")[0].trim() || null;
  const docs = waiverLinkDocs({
    link, kind: s.kind, signedName: s.signedName, version: s.version,
    hostOwnerId: eventData.hostOwnerId || null, fieldId: eventData.fieldId || null,
    venueName: eventData.venueWaiver?.venueName || eventData.venueName || null,
    signedAt: new Date(), ip, userAgent: String(request.rawRequest?.headers?.["user-agent"] || "").slice(0, 300),
  });
  // Signatures are immutable: create only what's missing (signing twice, or
  // after signing in the app, changes nothing).
  await db.runTransaction(async (t) => {
    const snaps = await Promise.all(docs.map((d) => t.get(db.collection("waiverSignatures").doc(d.id))));
    docs.forEach((d, i) => { if (!snaps[i].exists) t.set(db.collection("waiverSignatures").doc(d.id), d.data); });
  });
  return waiverLinkStatus(db, loaded);
});

// Phase C5: confirmation for a ticket imported by a script (bought on the
// organizer's old ticket page). New accounts (never signed in) get a
// set-password link. Fired by sendBookingConfirmationEmail.
async function sendImportedTicketEmail(db, uid, eventId) {
  const eventRef = db.collection("events").doc(eventId);
  const [eSnap, bSnap, user] = await Promise.all([eventRef.get(), eventRef.collection("bookings").doc(uid).get(), getAuth().getUser(uid)]);
  const eventData = eSnap.data() || {};
  const b = bSnap.data();
  if (!b || !user.email) return;
  const owner = eventData.hostOwnerId ? (await db.collection("owners").doc(eventData.hostOwnerId).get()).data() || {} : {};
  const codeSnap = await db.collection("bookingCodes").doc(bookingCodeDocId(eventId, uid)).get();
  const linkList = [];
  const host = eventData.hostLinks || {};
  const evLinks = eventData.links || {};
  for (const [k, label] of [["website", "Website"], ["discord", "Discord"]]) {
    const u = evLinks[k] || host[k];
    if (typeof u === "string" && /^https?:\/\//.test(u)) linkList.push({ label, url: u });
  }
  const passwordLink = !user.metadata?.lastSignInTime ? await atlasPasswordLink(user.email).catch(() => null) : null;
  const holder = b.importedHolderName || b.callsign || "";
  // Organizer's message and orders (Majors, 2026-12-18).
  const ix = await majorOrderExtras(db, eventData, b, { eventId, uid, recipientName: holder }).catch((err) => { console.error("imported orders:", err?.message || err); return null; });
  const mail = renderGuestConfirmationEmail({
    organizerName: owner.organizerName || eventData.hostName,
    logoUrl: owner.organizerLogoUrl || eventData.hostLogoUrl || null,
    eventTitle: eventData.title || "your event",
    eventDate: formatEventDateForEmail(eventData.date, eventData.endDate),
    venue: eventData.venueName || eventData.fieldName || null,
    recipientFirstName: b.importedBuyerSharedEmail ? (b.purchasedBy?.name || "").split(" ")[0] : holder.split(" ")[0],
    people: [{ name: holder, kind: "adult", picks: (b.selections || []).map((s) => s.choiceLabel).filter(Boolean).join(" · ") }],
    code: codeSnap.data()?.code || null,
    passwordLink, links: linkList, imported: true,
    sharedEmailName: b.importedBuyerSharedEmail ? holder : null,
    extraHtml: ix ? renderOrganizerParagraphs({ organizerName: ix.organizerName || owner.organizerName, message: ix.message, attachedNames: ix.attachedNames, failedNames: ix.failedNames }) : "",
  });
  // "Is this X's own email?": replies go to the organizer's email on file
  // (Michael, 2026-12-10). An adult's ticket they move themselves (Atlas
  // Major move tool, verified organizers); an under-18 holder needs Atlas,
  // since the move tool can't turn a ticket into a child profile.
  let replyTo = null;
  if (b.importedBuyerSharedEmail) {
    const orgEmail = owner.email || (eventData.hostOwnerId ? (await getAuth().getUser(eventData.hostOwnerId).catch(() => null))?.email : null) || null;
    replyTo = orgEmail ? [orgEmail] : [PLAYER_FEEDBACK_TO];
  }
  const resend = new Resend(resendApiKey.value());
  const { error } = await resend.emails.send({ from: BOOKING_EMAIL_FROM, to: user.email, subject: mail.subject, html: mail.html, ...(replyTo ? { replyTo } : {}), ...(ix?.attachments?.length ? { attachments: ix.attachments } : {}) });
  if (error) throw new Error(error.message || String(error));
}

// Guest reminders (Phase C4, 2026-12-10; scope section 9): daily, for each
// paid guest checkout, each adult with something left to do (never signed
// in, waiver unsigned for them or a child, required answers missing) gets
// "Finish setting up" on the days guestReminderDue picks. Sends are recorded
// on the guest checkout (reminders.{uid}.{kind}) before sending, so a retry
// never emails twice. Never-signed-in accounts get a fresh set-password link.
async function guestTodoFor(db, eventRef, eventData, uid) {
  const bookingRef = eventRef.collection("bookings").doc(uid);
  const bSnap = await bookingRef.get();
  if (!bSnap.exists) return null;
  const b = bSnap.data();
  const user = await getAuth().getUser(uid).catch(() => null);
  if (!user?.email) return null;
  const keys = await bookingTicketKeys(bookingRef, b);
  const kidIds = keys.filter((k) => k !== "self");
  const sigIds = [];
  if (eventData.waiver) sigIds.push(`${uid}_${eventRef.id}`, ...kidIds.map((k) => `${uid}_${eventRef.id}_${k}`));
  if (hasVenueWaiver(eventData)) sigIds.push(venueSigId(uid, eventRef.id), ...kidIds.map((k) => venueSigId(uid, eventRef.id, k)));
  const sigSnaps = sigIds.length ? await db.getAll(...sigIds.map((id) => db.collection("waiverSignatures").doc(id))) : [];
  const waiver = sigSnaps.some((s) => !s.exists);
  let answers = false;
  if (registrationHasRequired(eventData.registration)) {
    const groups = normalizeSelectionGroups(eventData);
    const regSnaps = await db.getAll(...keys.map((k) => eventRef.collection("registrations").doc(`${uid}_${k}`)));
    answers = keys.some((k, i) => missingForTicket(eventData.registration, ticketContext(b, k, groups), regSnaps[i].exists ? regSnaps[i].data().answers : {}).length > 0);
  }
  const setUp = !user.metadata?.lastSignInTime;
  return { email: user.email, todo: { setUp, waiver, answers }, any: setUp || waiver || answers };
}

// Organizer roster (Phase C4): who still has setup left. Per booking:
// notActivated (account never signed in), waiverUnsigned (booker or a child),
// answersMissing; email only for guest bookings (the organizer already has
// it on their registration). { eventId } → { rows }.
export const rosterSetupStatus = onCall({ invoker: "public", timeoutSeconds: 120 }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const callerUid = request.auth.uid;
  const eventId = String(request.data?.eventId || "");
  if (!eventId) throw new HttpsError("invalid-argument", "Missing event.");
  const db = getFirestore();
  const eventRef = db.collection("events").doc(eventId);
  const eventSnap = await eventRef.get();
  if (!eventSnap.exists) throw new HttpsError("not-found", "Event not found.");
  const eventData = eventSnap.data();
  if (eventData.hostOwnerId !== callerUid && callerUid !== ADMIN_UID) throw new HttpsError("permission-denied", "Only this event's organizer can do that.");
  const [bookingsSnap, regsSnap, sigsSnap] = await Promise.all([
    eventRef.collection("bookings").get(),
    eventRef.collection("registrations").get(),
    db.collection("waiverSignatures").where("eventId", "==", eventId).get(),
  ]);
  const sigIds = new Set(sigsSnap.docs.map((d) => d.id));
  const regs = Object.fromEntries(regsSnap.docs.map((d) => [d.id, d.data()]));
  const uids = bookingsSnap.docs.map((d) => d.id);
  const users = new Map();
  for (let i = 0; i < uids.length; i += 100) {
    const r = await getAuth().getUsers(uids.slice(i, i + 100).map((uid) => ({ uid })));
    r.users.forEach((u) => users.set(u.uid, u));
  }
  const needRequired = registrationHasRequired(eventData.registration);
  const groups = normalizeSelectionGroups(eventData);
  const venue = hasVenueWaiver(eventData);
  const rows = [];
  for (const d of bookingsSnap.docs) {
    const b = d.data();
    const uid = d.id;
    const keys = await bookingTicketKeys(d.ref, b);
    const kids = keys.filter((k) => k !== "self");
    const need = [];
    if (eventData.waiver) need.push(`${uid}_${eventId}`, ...kids.map((k) => `${uid}_${eventId}_${k}`));
    if (venue) need.push(venueSigId(uid, eventId), ...kids.map((k) => venueSigId(uid, eventId, k)));
    const waiverUnsigned = b.paperWaiver !== true && need.some((id) => !sigIds.has(id));
    const answersMissing = needRequired && keys.some((k) => missingForTicket(eventData.registration, ticketContext(b, k, groups), regs[`${uid}_${k}`]?.answers || {}).length > 0);
    const u = users.get(uid);
    rows.push({
      uid,
      notActivated: !!u && !u.metadata?.lastSignInTime,
      waiverUnsigned, answersMissing,
      email: b.source === "guest" ? (regs[`${uid}_self`]?.contact?.email || u?.email || null) : null,
    });
  }
  return { rows };
});

export const sendGuestReminders = onSchedule(
  { schedule: "0 10 * * *", timeZone: "America/Chicago", secrets: [resendApiKey], timeoutSeconds: 540 },
  async () => {
    const db = getFirestore();
    const snap = await db.collection("guestCheckouts").where("status", "==", "done").get();
    const events = new Map();
    const resend = new Resend(resendApiKey.value());
    let sent = 0;
    for (const gDoc of snap.docs) {
      const g = gDoc.data();
      if (!events.has(g.eventId)) {
        const e = await db.collection("events").doc(g.eventId).get();
        const ed = e.exists ? e.data() : null;
        const owner = ed?.hostOwnerId ? (await db.collection("owners").doc(ed.hostOwnerId).get()).data() || {} : {};
        events.set(g.eventId, ed ? { ed, owner, tz: timeZoneForState(ed.venueState) || "America/Chicago" } : null);
      }
      const ev = events.get(g.eventId);
      if (!ev || ev.ed.canceled || ev.ed.deleted || ev.ed.draft) continue;
      const fmt = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: ev.tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
      const doneMs = g.doneAt?.toMillis?.() || g.createdAt?.toMillis?.() || null;
      const purchaseDay = doneMs ? dayNumber(fmt(doneMs)) : null;
      const eventDay = dayNumber(ev.ed.date);
      const today = dayNumber(fmt(Date.now()));
      if (eventDay == null || today >= eventDay) continue;
      for (const grp of g.groups || []) {
        const uid = g.resolved?.[grp.id]?.uid;
        if (!uid) continue;
        const sentFor = g.reminders?.[uid] || {};
        const kind = guestReminderDue({ purchaseDay, eventDay, today, sent: sentFor });
        if (!kind) continue;
        try {
          const eventRef = db.collection("events").doc(g.eventId);
          const t = await guestTodoFor(db, eventRef, ev.ed, uid);
          // Nothing left to do: mark it handled so it isn't re-checked today.
          const claimed = await db.runTransaction(async (tx) => {
            const s = await tx.get(gDoc.ref);
            if (s.data()?.reminders?.[uid]?.[kind]) return false;
            tx.update(gDoc.ref, { [`reminders.${uid}.${kind}`]: t?.any ? new Date() : "nothing-left" });
            return true;
          });
          if (!claimed || !t?.any) continue;
          const passwordLink = t.todo.setUp ? await atlasPasswordLink(t.email).catch(() => null) : null;
          let waiverLink = null;
          if (t.todo.waiver) {
            const ls = await db.collection("waiverLinks").where("uid", "==", uid).where("eventId", "==", g.eventId).limit(1).get();
            if (!ls.empty) waiverLink = waiverLinkUrl(ls.docs[0].id);
          }
          const m = renderGuestReminderEmail({
            organizerName: ev.owner.organizerName || ev.ed.hostName,
            logoUrl: ev.owner.organizerLogoUrl || ev.ed.hostLogoUrl || null,
            eventTitle: ev.ed.title || "your event",
            eventDate: formatEventDateForEmail(ev.ed.date, ev.ed.endDate),
            recipientFirstName: grp.firstName,
            todo: t.todo, passwordLink, kind, waiverLink,
          });
          const { error } = await resend.emails.send({ from: BOOKING_EMAIL_FROM, to: t.email, subject: m.subject, html: m.html });
          if (error) console.error(`guest reminder ${uid} ${g.eventId}:`, error); else sent += 1;
        } catch (err) {
          console.error(`guest reminder ${uid} ${g.eventId}:`, err?.message || err);
        }
      }
    }
    console.log(`sendGuestReminders: ${sent} sent`);
  }
);

// The organizer's website button (Phase C): emailed the first time an event
// with guest checkout is live (published, verified organizer), and on request
// from the event page in Atlas Major.
async function sendGuestButtonEmail(db, eventId, eventData) {
  const owner = (await db.collection("owners").doc(eventData.hostOwnerId).get()).data() || {};
  const email = (await getAuth().getUser(eventData.hostOwnerId)).email;
  if (!email) throw new Error("organizer has no email");
  const m = renderGuestButtonEmail({ eventTitle: eventData.title || "your event", organizerName: owner.organizerName || eventData.hostName || null, style: eventData.guestButtonStyle, text: eventData.guestButtonText, eventId });
  const resend = new Resend(resendApiKey.value());
  const { error } = await resend.emails.send({ from: ATLAS_EMAIL_FROM, to: email, subject: m.subject, html: m.html });
  if (error) throw new Error(error.message || String(error));
}

export const onGuestCheckoutLive = onDocumentWritten({ document: "events/{eventId}", secrets: [resendApiKey] }, async (event) => {
  const after = event.data?.after?.data();
  if (!after || !isMajorEvent(after) || after.guestCheckout !== true || after.draft || after.canceled || after.deleted || after.guestButtonEmailedAt) return;
  const db = getFirestore();
  const a = await guestAvailability(db, after);
  if (!a.ok) return;
  const ref = db.collection("events").doc(event.params.eventId);
  // Claim the send first so a retry or a second write can't email twice.
  const claimed = await db.runTransaction(async (t) => {
    const s = await t.get(ref);
    if (s.data()?.guestButtonEmailedAt) return false;
    t.update(ref, { guestButtonEmailedAt: new Date() });
    return true;
  });
  if (!claimed) return;
  try {
    await sendGuestButtonEmail(db, event.params.eventId, after);
  } catch (err) {
    console.error(`onGuestCheckoutLive ${event.params.eventId}: email failed:`, err?.message || err);
  }
});

export const resendGuestButtonEmail = onCall({ secrets: [resendApiKey], invoker: "public" }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const eventId = String(request.data?.eventId || "");
  const db = getFirestore();
  const snap = await db.collection("events").doc(eventId).get();
  if (!snap.exists) throw new HttpsError("not-found", "Event not found.");
  const eventData = snap.data();
  if (eventData.hostOwnerId !== request.auth.uid && request.auth.uid !== ADMIN_UID) throw new HttpsError("permission-denied", "Only this event's organizer can do that.");
  if (!(await guestAvailability(db, eventData)).ok) throw new HttpsError("failed-precondition", "Guest checkout isn't live for this event yet (it needs to be published, with guest checkout on).");
  try {
    await sendGuestButtonEmail(db, eventId, eventData);
  } catch (err) {
    console.error("resendGuestButtonEmail:", err?.message || err);
    throw new HttpsError("internal", "Couldn't send the email. Try again.");
  }
  return { ok: true };
});

// --- Year in Review emails (2026-12-16) -------------------------------------
// Admin-only, called from the admin portal's Year in Review page. Players
// only, and only those with at least one checked-in event in the year (the
// same rule as the in-app recap). Three modes:
//   preview: counts + a sample, nothing sent.
//   test:    sends one copy to the admin's own email, not recorded.
//   send:    emails everyone eligible, once each (yirEmailSends/{year}_{uid}
//            marks a send, so a re-run only reaches people it missed).
// Anyone marked unsubscribed in Resend (the newsletter list) is skipped.
// If that list can't be read, a real send refuses rather than risk emailing
// them. Michael picked Dec 26 as the send date; nothing here is scheduled.
const YIR_EMAIL_FROM = "Airsoft Atlas <hello@airsoftatlas.app>";

// Every Resend contact marked unsubscribed, paged 100 at a time (the API
// returns only 20 by default, and the SDK's list() can't page).
async function yirUnsubscribedEmails(apiKey) {
  const out = new Set();
  let after = null;
  for (let page = 0; page < 200; page++) {
    const qs = new URLSearchParams({ limit: "100" });
    if (after) qs.set("after", after);
    const res = await fetch(`https://api.resend.com/contacts?${qs}`, { headers: { Authorization: `Bearer ${apiKey}` } });
    if (!res.ok) {
      // Resend's own reason (e.g. restricted_api_key, invalid key), never the key itself.
      let why = "";
      try { const b = await res.json(); why = [b?.name, b?.message].filter(Boolean).join(": "); } catch { /* not JSON */ }
      throw new Error(`Resend contacts ${res.status}${why ? ` (${why})` : ""}`);
    }
    const body = await res.json();
    const list = body?.data || [];
    list.forEach((ct) => { if (ct.unsubscribed) out.add(String(ct.email || "").trim().toLowerCase()); });
    if (!body?.has_more || list.length === 0) return out;
    after = list[list.length - 1].id;
  }
  throw new Error("Resend contacts: too many pages");
}

async function yirPatchesFor(db, uid) {
  const snap = await db.collection("users").doc(uid).collection("patches").get();
  return snap.docs.map((d) => ({ addedAtMs: d.data().addedAt?.toMillis?.() ?? null }));
}

export const sendYearInReviewEmails = onCall(
  { invoker: "public", secrets: [resendApiKey, resendContactsKey], timeoutSeconds: 540, memory: "1GiB" },
  async (request) => {
    if (request.auth?.uid !== ADMIN_UID) throw new HttpsError("permission-denied", "Admin only.");
    const mode = ["preview", "test", "send"].includes(request.data?.mode) ? request.data.mode : "preview";
    const year = Number.isInteger(request.data?.year) ? request.data.year : yir.defaultReviewYear();
    const db = getFirestore();
    const resend = new Resend(resendApiKey.value());

    // Every player booking mirror: users/{uid}/bookings/{eventId}. The
    // events/{id}/bookings copies share the collection name, so keep only
    // the ones under users/.
    const groupSnap = await db.collectionGroup("bookings").get();
    const rows = [];
    groupSnap.forEach((d) => {
      const userDoc = d.ref.parent.parent;
      if (userDoc && userDoc.parent.id === "users") rows.push({ uid: userDoc.id, data: d.data() });
    });
    const byUid = yir.groupBookingsByUid(rows);
    const stats = new Map();
    for (const [uid, list] of byUid) {
      const s = yir.playerYearStats(list, [], year);
      if (s.eventsAttended > 0) stats.set(uid, s);
    }

    if (mode === "test") {
      const me = await getAuth().getUser(request.auth.uid);
      if (!me.email) throw new HttpsError("failed-precondition", "Your account has no email.");
      const mine = yir.playerYearStats(byUid.get(request.auth.uid) || [], await yirPatchesFor(db, request.auth.uid), year);
      const profile = (await db.collection("users").doc(request.auth.uid).get()).data() || {};
      const { error } = await resend.emails.send({
        from: YIR_EMAIL_FROM, to: me.email, replyTo: "michael@airsoftatlas.app",
        subject: `[Test] ${yir.yearInReviewSubject(year)}`,
        html: yir.renderYearInReviewEmail({ callsign: profile.callsign, year, stats: mine }),
      });
      if (error) throw new HttpsError("internal", `Resend refused the test email: ${error.message || "unknown error"}`);
      return { mode, year, sentTo: me.email };
    }

    // Emails from Auth (the sign-in email), skipping deleted or disabled accounts.
    const uids = [...stats.keys()];
    const authByUid = new Map();
    for (let i = 0; i < uids.length; i += 100) {
      const res = await getAuth().getUsers(uids.slice(i, i + 100).map((uid) => ({ uid })));
      res.users.forEach((u) => authByUid.set(u.uid, u));
    }
    const sentSnap = await db.collection("yirEmailSends").where("year", "==", year).get();
    const alreadySent = new Set(sentSnap.docs.map((d) => d.data().uid));

    let unsubscribed = new Set();
    let unsubscribedError = null;
    try {
      unsubscribed = await yirUnsubscribedEmails(resendContactsKey.value());
    } catch (err) {
      unsubscribedError = err?.message || String(err);
      if (mode === "send") throw new HttpsError("unavailable", "Couldn't read the unsubscribe list from Resend, so nothing was sent. Try again.");
    }

    const candidates = uids.map((uid) => {
      const u = authByUid.get(uid);
      return { uid, email: u?.email || "", disabled: !u || u.disabled === true, eventsAttended: stats.get(uid).eventsAttended };
    });
    const { send, skipped } = yir.planRecipients(candidates, { unsubscribed, alreadySent });

    const profileSnaps = send.length ? await db.getAll(...send.map((r) => db.collection("users").doc(r.uid))) : [];
    const callsigns = new Map(profileSnaps.map((s) => [s.id, s.data()?.callsign || null]));

    if (mode === "preview") {
      return {
        mode, year,
        eligible: stats.size,
        toSend: send.length,
        skipped,
        unsubscribedError,
        sample: send.slice(0, 15).map((r) => ({ callsign: callsigns.get(r.uid) || "(no callsign)", events: r.eventsAttended })),
      };
    }

    // mode === "send": Resend batch API, 50 at a time, then mark each batch sent.
    let sent = 0;
    const failed = [];
    for (let i = 0; i < send.length; i += 50) {
      const chunk = send.slice(i, i + 50);
      const messages = [];
      for (const r of chunk) {
        const s = yir.playerYearStats(byUid.get(r.uid) || [], await yirPatchesFor(db, r.uid), year);
        messages.push({
          from: YIR_EMAIL_FROM, to: r.email, replyTo: "michael@airsoftatlas.app",
          subject: yir.yearInReviewSubject(year),
          html: yir.renderYearInReviewEmail({ callsign: callsigns.get(r.uid), year, stats: s }),
        });
      }
      const { error } = await resend.batch.send(messages);
      if (error) {
        console.error(`sendYearInReviewEmails: batch at ${i} failed:`, error.message || error);
        failed.push(...chunk.map((r) => r.uid));
      } else {
        const b = db.batch();
        const at = new Date();
        chunk.forEach((r) => b.set(db.collection("yirEmailSends").doc(`${year}_${r.uid}`), { uid: r.uid, year, email: r.email, at }));
        await b.commit();
        sent += chunk.length;
      }
      await new Promise((res) => setTimeout(res, 600));
    }
    await db.collection("adminActions").add({ type: "sendYearInReviewEmails", year, sent, failed: failed.length, by: request.auth.uid, at: new Date() });
    console.log(`sendYearInReviewEmails: year ${year}, sent ${sent}, failed ${failed.length}`);
    return { mode, year, sent, failed: failed.length, skipped };
  }
);

// ---------------------------------------------------------------------------
// Follow alerts (2027-01-01). Players turn on alerts for a field or an Atlas
// Major organizer (users/{uid}/follows, written by the player app). When an
// event is first listed, it joins its host's queue; once the queue has been
// quiet for follow.QUIET_MS, every follower gets one in-app notification and
// (email left on + verified sign-in) one email for the whole batch. Pure
// logic and the email: followAlerts.js / followAlerts.test.mjs.
// ---------------------------------------------------------------------------
const FOLLOW_EMAIL_FROM = "Airsoft Atlas <alerts@airsoftatlas.app>";
// Default URL of the followEmailOff function below (project atlas-players-app,
// default region us-central1).
const FOLLOW_EMAIL_OFF_URL = "https://us-central1-atlas-players-app.cloudfunctions.net/followEmailOff";
const detroitToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Detroit" });

export const queueFollowAlerts = onDocumentWritten("events/{eventId}", async (event) => {
  const eventId = event.params.eventId;
  const before = event.data?.before?.exists ? event.data.before.data() : null;
  const after = event.data?.after?.exists ? event.data.after.data() : null;
  const today = detroitToday();
  if (!follow.becameListed(before, after, today)) return;
  const host = follow.hostOfEvent(after);
  if (!host) return;
  const fid = follow.followId(host.type, host.refId);
  const db = getFirestore();
  // Nobody following: nothing to queue.
  const anyone = await db.collectionGroup("follows").where("key", "==", follow.followKey(host.type, host.refId)).limit(1).get();
  if (anyone.empty) return;
  try {
    // At most one alert per event, ever: a restore, un-cancel or re-publish
    // after this never alerts again.
    await db.collection("followAlertEvents").doc(eventId).create({ followId: fid, at: new Date() });
  } catch (err) {
    if (err?.code === 6 || /already exists/i.test(err?.message || "")) return;
    throw err;
  }
  const now = new Date();
  await db.collection("followAlerts").doc(fid).set(
    { type: host.type, refId: host.refId, eventIds: FieldValue.arrayUnion(eventId), lastAt: now },
    { merge: true }
  );
});

async function deliverFollowAlert(db, batchId, { type, refId, eventIds }) {
  const today = detroitToday();
  const refs = (eventIds || []).map((id) => db.collection("events").doc(id));
  const snaps = refs.length ? await db.getAll(...refs) : [];
  const events = follow.stillListed(snaps.filter((s) => s.exists).map((s) => ({ id: s.id, ...s.data() })), today)
    .filter((e) => { const h = follow.hostOfEvent(e); return h && h.type === type && h.refId === refId; });
  if (!events.length) return { status: "nothing-listed" };

  const hostSnap = await db.collection(type === "field" ? "fields" : "owners").doc(refId).get();
  const host = hostSnap.exists ? hostSnap.data() : null;
  if (!follow.hostCanAlert(type, host)) return { status: "host-hidden" };
  const name = follow.hostName(type, host, events);

  const followSnap = await db.collectionGroup("follows").where("key", "==", follow.followKey(type, refId)).get();
  const follows = followSnap.docs
    .filter((d) => d.ref.parent.parent && d.ref.parent.parent.parent.id === "users")
    .map((d) => ({ uid: d.ref.parent.parent.id, email: d.data().email }));
  if (!follows.length) return { status: "no-followers" };
  const uids = [...new Set(follows.map((f) => f.uid))];
  const users = {};
  for (let i = 0; i < uids.length; i += 200) {
    const us = await db.getAll(...uids.slice(i, i + 200).map((u) => db.collection("users").doc(u)));
    us.forEach((s) => { if (s.exists) users[s.id] = s.data(); });
  }
  const plan = follow.planRecipients(follows, users);

  // In-app first, so a failed email never loses the alert.
  const createdAt = new Date();
  const note = follow.notificationDoc({ type, refId, name, events, createdAt });
  await commitInChunks(db, plan.inApp.map((uid) => (b) => b.set(db.collection("users").doc(uid).collection("notifications").doc(batchId), note)));

  // Email: verified sign-ins only.
  const to = {};
  for (let i = 0; i < plan.email.length; i += 100) {
    const res = await getAuth().getUsers(plan.email.slice(i, i + 100).map((uid) => ({ uid })));
    res.users.forEach((u) => { const e = follow.emailFor(u); if (e) to[u.uid] = e; });
  }
  const emailUids = Object.keys(to);
  let emailed = 0;
  const failed = [];
  if (emailUids.length) {
    const tokens = {};
    for (let i = 0; i < emailUids.length; i += 200) {
      const chunk = emailUids.slice(i, i + 200);
      const ts = await db.getAll(...chunk.map((u) => db.collection("followTokens").doc(u)));
      ts.forEach((s) => { if (s.exists && typeof s.data().token === "string") tokens[s.id] = s.data().token; });
    }
    const fresh = emailUids.filter((u) => !tokens[u]);
    fresh.forEach((u) => { tokens[u] = randomBytes(18).toString("hex"); });
    await commitInChunks(db, fresh.map((u) => (b) => b.set(db.collection("followTokens").doc(u), { token: tokens[u], createdAt })));

    const fid = follow.followId(type, refId);
    const listed = events.map((e) => ({ id: e.id, title: e.title, dateText: formatEventDateForEmail(e.date, e.endDate) }));
    const resend = new Resend(resendApiKey.value());
    for (let i = 0; i < emailUids.length; i += 100) {
      const chunk = emailUids.slice(i, i + 100);
      const messages = chunk.map((uid) => {
        const offUrl = follow.offLinkUrl(FOLLOW_EMAIL_OFF_URL, uid, fid, tokens[uid]);
        const m = follow.renderFollowAlertEmail({ type, refId, name, events: listed, appUrl: PLAYER_APP_URL, offUrl });
        return {
          from: FOLLOW_EMAIL_FROM,
          to: to[uid],
          subject: m.subject,
          html: m.html,
          text: m.text,
          headers: { "List-Unsubscribe": `<${offUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
        };
      });
      const { error } = await resend.batch.send(messages, { idempotencyKey: `follow-alert:${batchId}:${i}` });
      if (error) {
        console.error(`deliverFollowAlert: batch ${batchId} at ${i} failed:`, error.message || error);
        failed.push(...chunk);
      } else {
        emailed += chunk.length;
      }
      if (i + 100 < emailUids.length) await new Promise((res) => setTimeout(res, 600));
    }
  }
  return { status: "sent", events: events.length, notified: plan.inApp.length, emailed, emailFailed: failed.length };
}

export const sendFollowAlerts = onSchedule(
  { schedule: "every 10 minutes", timeZone: "America/Detroit", secrets: [resendApiKey], timeoutSeconds: 540, memory: "512MiB" },
  async () => {
    const db = getFirestore();
    const nowMs = Date.now();
    const due = await db.collection("followAlerts").where("lastAt", "<=", new Date(nowMs - follow.QUIET_MS)).limit(50).get();
    for (const d of due.docs) {
      const batchId = `${d.id}_${nowMs}`;
      let claimed = null;
      try {
        // Claim the queue: take it off and log the batch in one step, so two
        // runs can never send the same batch.
        claimed = await db.runTransaction(async (tx) => {
          const s = await tx.get(d.ref);
          if (!s.exists || !follow.queueDue(s.data(), Date.now())) return null;
          const q = s.data();
          tx.delete(d.ref);
          tx.set(db.collection("followAlertBatches").doc(batchId), { followId: d.id, type: q.type, refId: q.refId, eventIds: q.eventIds || [], status: "sending", at: new Date() });
          return q;
        });
      } catch (err) {
        console.error(`sendFollowAlerts: claim ${d.id} failed:`, err?.message || err);
        continue;
      }
      if (!claimed) continue;
      try {
        const result = await deliverFollowAlert(db, batchId, claimed);
        await db.collection("followAlertBatches").doc(batchId).update({ ...result, doneAt: new Date() });
      } catch (err) {
        console.error(`sendFollowAlerts: batch ${batchId} failed:`, err?.message || err);
        await db.collection("followAlertBatches").doc(batchId).update({ status: "error", error: String(err?.message || err).slice(0, 500) }).catch(() => {});
      }
    }
  }
);

// The email's "Turn off these emails" link, and the one-click unsubscribe
// that mail apps send (List-Unsubscribe-Post). GET shows a confirm button,
// so a mail scanner opening the link changes nothing; POST turns email off
// for that one follow. In-app alerts stay on until the player unfollows.
export const followEmailOff = onRequest({ invoker: "public" }, async (req, res) => {
  res.set("Cache-Control", "no-store");
  res.set("Content-Type", "text/html; charset=utf-8");
  if (req.method !== "GET" && req.method !== "POST") { res.status(405).send(""); return; }
  const src = { ...(req.query || {}), ...(req.method === "POST" && req.body && typeof req.body === "object" ? req.body : {}) };
  const p = follow.readOffParams(src);
  if (!p) { res.status(400).send(follow.renderOffPage({ state: "bad" })); return; }
  const db = getFirestore();
  const tokenSnap = await db.collection("followTokens").doc(p.uid).get();
  const saved = tokenSnap.exists ? String(tokenSnap.data().token || "") : "";
  const ok = saved.length === p.token.length && timingSafeEqual(Buffer.from(saved), Buffer.from(p.token));
  if (!ok) { res.status(400).send(follow.renderOffPage({ state: "bad" })); return; }
  const ref = db.collection("users").doc(p.uid).collection("follows").doc(p.fid);
  const f = await ref.get();
  if (!f.exists) { res.status(200).send(follow.renderOffPage({ state: "gone" })); return; }
  const name = typeof f.data().name === "string" ? f.data().name : null;
  if (req.method === "GET") {
    res.status(200).send(follow.renderOffPage({ state: "confirm", name, formAction: FOLLOW_EMAIL_OFF_URL, fields: { u: p.uid, k: p.fid, t: p.token } }));
    return;
  }
  await ref.update({ email: false, emailOffAt: new Date() });
  res.status(200).send(follow.renderOffPage({ state: "done", name }));
});
