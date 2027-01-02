import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import {
  Compass, Heart, Calendar, Inbox, User, ChevronLeft, Share2, Users, Shield,
  Search, SlidersHorizontal, MapPin, Star, Check, Plus, Crosshair,
  ArrowRight, ChevronRight, LogOut, MessageCircle, Ticket, Radio, Camera, Phone, BadgeCheck, FileSignature, RefreshCw, Maximize2, X, TreePine, ChevronsUp, Home, Trophy, Zap, Target, Flag, Rocket, Medal, Flame,
  Settings, ScanLine, UserPlus, Copy, Lock, Mail, Globe, Palette, AlertTriangle, ExternalLink, CalendarDays, MoreHorizontal, Bell
} from "lucide-react";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import MarkerClusterGroup from "react-leaflet-cluster";
import L from "leaflet";
import QRCode from "qrcode";
import { useFields } from "./hooks/useFields";
import { useUpcomingEvents, useStoredEvents, useRequestEvents, useFieldPastEvents, useHostEvents } from "./hooks/useEvents";
import { useAuth } from "./hooks/useAuth";
import { useFavorites, useEventInterested } from "./hooks/useFavorites";
import { usePatches } from "./hooks/usePatches";
import { useSWUpdate } from "./hooks/useSWUpdate";
import { useTeamsByIds, useTeamDirectory, TEAM_SEARCH_MIN, TEAM_DIRECTORY_PAGE, useTeam, useTeamActions, useMyOfficerRequest, useOfficerRequests, useMyJoinRequest, useMyJoinRequests, useMyTeamMemberships, useJoinRequests, useTeamEvents, useTeamEventRsvps, useMyTeamEventRsvp, useTeamRoles, useTeamRanks, useTeamPatchLibrary, addTeamPatch, deleteTeamPatch, fetchPatchHolders, grantTeamPatch, useMyTeamInvites, useTeamInvites, sendTeamInvite, deleteTeamInvite, acceptTeamInvite } from "./hooks/useTeams";
import { usePublicProfile, usePlayerSearch, useProfilesByIds, PLAYER_SEARCH_MIN } from "./hooks/usePublicProfiles";
import { useCreatorTag } from "./hooks/useCreatorTag";
import { useFriends, useIncomingRequests, useOutgoingRequestUids, useFriendActions } from "./hooks/useFriends";
import { useFeed } from "./hooks/useFeed";
import { useFollows, useNotifications } from "./hooks/useFollows";
import { ReactionIcon, REACTION_KINDS, REACTION_LABELS } from "./ReactionIcons";
import { CURRENT_TERMS_VERSION, TERMS_OF_USE, PRIVACY_POLICY, EULA, TERMS_CHANGES_2027 } from "./legalText";
import { TicketCard, questionDomId } from "./TicketCheckout";
import { MyAnswersCard } from "./MyAnswers";
import { fetchMyAnswers, confirmMyAgreements } from "./hooks/useRegistrations";
import { registrationHasRequired } from "./lib/registration";
import { applyDiscount, bookingTicketKeys, ticketCtxFromBooking, missingForTicket, SELF_KEY, prunePicks, roleKeysFor, missingGroupsFor, ticketEntryCents, picksLabel, pruneAddons, addonsCents, playerFeeCents, copyableQuestionIds, effectiveAnswers, ticketQuestionState, pickedChoice, activeGroupsFor, allInCents } from "./lib/ticketCheckout";
// Accepted the current terms or a later version. Versions are ISO dates, so
// string order is date order. A plain !== would re-prompt players who accepted
// the briefly-live 2026-12-02 version after it was rolled back to 2026-08-26.
const hasAcceptedTerms = (profile) => typeof profile?.acceptedTermsVersion === "string" && profile.acceptedTermsVersion >= CURRENT_TERMS_VERSION;
import { useAchievementCatalog, redeemPatchCode } from "./hooks/useAchievementCatalog";
import { evaluateAchievements, achievementProgress, fieldPatchToEnginePatch, childEligiblePatch } from "./achievementEngine";
import { useFieldPatches } from "./hooks/useFieldPatches";
import { useWaiverSignature } from "./hooks/useWaiverSignature";
import { useBookingCode, formatBookingCode } from "./hooks/useBookingCode";
import { useDependents, setChildAvatar, useChildGraduations, startChildGraduation, cancelChildGraduation, claimChildProfile, normalizeUSPhone, formatPhoneInput, ageOnDate, CHILD_AVATAR_IDS, MAX_DEPENDENTS, MAX_ATTENDEES_PER_BOOKING, ADULT_AGE } from "./hooks/useDependents";
import { useChildPatches, useChildHistory, grantChildPatch, markChildPatchSeen } from "./hooks/useChildPatches";
import { useChildPublicPointers, useChildPublicProfile, useChildPublicPatches, useChildTeamStatus, setChildProfilePublic, childTeamAction, fetchChildTeams } from "./hooks/useChildPublic";
import { useMyBooking, useEventBookings, useMyBookings, useBookingActions, getEventBookingsOnce, isPlayedBooking } from "./hooks/useBookings";
import { useMyVouchers, useCancellationNotices, useVoucherRedemption } from "./hooks/useVouchersAndNotices";
import { useMyTicketHoldings, useMyEventTeamTickets } from "./hooks/useTeamTickets";
import { EventTeamTickets, TicketOffersCard, GiveVoucherSheet, canGiveVoucher } from "./TeamTickets";
import PhotoCropper from "./PhotoCropper";
import { CardPhotoChooser, ReportPhotoButton } from "./CardPhotoFlow";
import { isCardBeta, useCardBeta, parseCardToken, collectCardCode, useCardOwner, useDeckCount, MyCardScreen, DeckScreen, CardCollectedOverlay, CardViewer, CardPhotoPrompt, useCardsTotal, RankUpWatcher, CardConsentGate, TIER_STYLE, useCardConsent, useCardYearStats } from "./TradingCards";
import { eventCloseMs, stateFromCity, parseFirstTime, timeZoneForState, wallClockToUtcMs, isDayOfPricing, currentPriceText, salesCutoffMs } from "./lib/eventClose";
import { eventLinkList, orderedLinks } from "./lib/eventLinks";
import { GUARDIAN_NOTICE_TEXT, guardianAbsentNoticeText } from "./lib/waiverText";
import { ScheduleSection, ScheduleCardLink } from "./EventSchedule";
import { readYouthRules, childYouthStatus, youthRulesSummary } from "./lib/youthRules";
import { hasVenueWaiver } from "./lib/venueWaiver";
import { attendanceHidden, friendBookings } from "./lib/attendance";
import { hasPackingList } from "./lib/packingList";
import { PackingListPreview, PackingListCard } from "./PackingList";
import { FONTS } from "./theme";
import { httpsCallable } from "firebase/functions";
import { auth as firebaseAuth, functions as firebaseFunctions, reconnectFirestore } from "./lib/firebase";
import { ChildConsentBox, giveChildConsent, useChildConsent } from "./ChildConsent";
import { ThemeProvider, useTheme } from "./hooks/useTheme";
// Paid skins (2026-11-09) — scope: project doc claude/atlas-skins-scope.md.
import { MiniGamesTile, MiniGamesScreen, CallYourHitsScreen, GameSplash, gameProgress } from "./MiniGames";
import { AppearanceScreen, SkinPreviewChrome, SkinPurchaseSheet, SkinAddonPanel, EventPerkCard, EMPTY_SKIN_PICK, skinPickRequest, SkinsLaunchAnnouncement } from "./Skins.jsx";
import SkinTexture, { SkinHeaderBand } from "./SkinTexture";
import { useOwnedSkins, saveAppearance, setSkinDropAlerts, markAnnouncementSeen } from "./hooks/useSkins";
import { lookName, isPaidSkin, eventPerkSkin } from "./skins.js";
import { isTestViewer } from "./testViewers";

/* ---------- design tokens ---------- */
// Theme-aware now — see src/theme.js (LIGHT_T/DARK_T) and
// src/hooks/useTheme.jsx. Every component that needs T/display/body/mono
// pulls the active set via useTheme() rather than a module-level constant.

/* ---------- helpers ---------- */
// Deterministic placeholder gradient per field/event until real photos exist.
const GRADIENTS = [
  "linear-gradient(160deg,#1b3a56,#0a2138 65%,#081a2c)",
  "linear-gradient(160deg,#3a5170,#1c3550 65%,#122840)",
  "linear-gradient(160deg,#254768,#0e2c47 65%,#081a2c)",
  "linear-gradient(160deg,#2c4a6b,#12314f 65%,#0a2138)",
  "linear-gradient(160deg,#1f3f5e,#0c2740 65%,#081a2c)",
];
function gradFor(seed = "") {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return GRADIENTS[h % GRADIENTS.length];
}
// Real photo when we have one, dark overlay for text legibility; falls back
// to the deterministic gradient when no imageUrl exists yet.
function heroStyle(imageUrl, seed) {
  if (!imageUrl) return { background: gradFor(seed) };
  return {
    backgroundImage: `linear-gradient(180deg, rgba(10,10,11,0.15), rgba(10,10,11,0.85)), url("${imageUrl}")`,
    backgroundSize: "cover",
    backgroundPosition: "center",
  };
}
// Full US state list — built in now so the state picker is ready to go the
// moment we have field data beyond Michigan, without any rework later.
const US_STATES = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California",
  CO: "Colorado", CT: "Connecticut", DE: "Delaware", FL: "Florida", GA: "Georgia",
  HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa",
  KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland",
  MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri",
  MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey",
  NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio",
  OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina",
  SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont",
  VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
};
// Fields store city as "City, ST" — pull the state out of that rather than
// requiring a schema change across every existing record.
function stateNameFromCity(city) {
  if (!city) return null;
  const match = city.match(/,\s*([A-Z]{2})\s*$/);
  if (match) return US_STATES[match[1]] || null;
  const trimmed = city.trim();
  return Object.values(US_STATES).includes(trimmed) ? trimmed : null; // handles a bare state name like Sektor7's "Michigan"
}
// Atlas Major events have no field — the venue lives on the event itself
// (venueName/address/venueCity/venueState, lat/lng optional). These helpers
// give the feed one place to ask "where is this event" for either kind.
// venueState is stored as a 2-letter code but a full name is tolerated.
function eventStateName(ev, field) {
  if (ev?.isMajor) {
    const st = (ev.venueState || "").trim();
    if (US_STATES[st.toUpperCase()]) return US_STATES[st.toUpperCase()];
    return Object.values(US_STATES).includes(st) ? st : null;
  }
  return stateNameFromCity(field?.city);
}
// Combines a field's street address with its city/state for display,
// without duplicating — older scraped addresses already have city/state
// baked into the string (e.g. "1154 W Seidlers Rd, Auburn, MI 48611"),
// while newly owner-entered addresses may just be the street part now that
// city/state are separate fields in the owner app. Checking whether the
// city already appears in the address avoids showing it twice either way.
function fullAddress(field) {
  if (!field?.address) return field?.city || "";
  if (!field?.city) return field.address;
  const cityPart = field.city.split(",")[0]?.trim().toLowerCase();
  if (cityPart && field.address.toLowerCase().includes(cityPart)) {
    return field.address;
  }
  return `${field.address}, ${field.city}`;
}
// Optional `url` lets a caller share a deep link (e.g. a field's
// ?field=<slug> page, which App() reads back out of the URL on load) —
// callers that don't pass one still get the app's general link, not a
// broken link that looks like it should open straight to something but
// doesn't. Native share sheet where available (uses navigator.share, real
// support on iOS/Android); falls back to copying text to the clipboard on
// desktop browsers that don't support it. Returns "shared", "copied", or
// "cancelled" so the caller can decide whether to show a confirmation.
//
// On whether the shared link opens the installed PWA or a browser tab:
// Android Chrome will capture it into the installed app, now that
// handle_links is set in vite.config.js's manifest — but only if the PWA
// was originally installed via Chrome specifically; Edge/Firefox installs
// fall back to an in-app browser instead. On iOS, this is a real,
// confirmed platform wall, not a missing setting — Safari opens every
// link itself regardless of PWA install status, and there is currently no
// workaround (confirmed on Apple's own developer forums, still true as of
// iOS 18). No code change here or anywhere else can fix that half of it.
async function shareContent(title, text, url) {
  const shareUrl = url || "https://playerapp.airsoftatlas.app";
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url: shareUrl });
      return "shared";
    } catch (err) {
      return "cancelled"; // person backed out of the share sheet — not an error
    }
  }
  if (navigator.clipboard) {
    await navigator.clipboard.writeText(`${text} ${shareUrl}`);
    return "copied";
  }
  return "unsupported";
}
// The one hardcoded gate for the Secret Agent QR button — replace with
// the real UID from Firebase console → Authentication → Users before this
// goes live. Everything else in the redemption flow is generic; this is
// the only spot identity actually matters.
const ATLAS_OWNER_UID = "lg4HMLTJvsPfSEN1pvNhMV4fbct1";
const NEARBY_RADIUS_MILES = 50;
// Prices come from real scraped listings as free text ("$20", "$20/person",
// "varies") — pull out the first number we can find. Events with no
// parseable number (e.g. "varies") are treated as unknown and always pass
// the price filter rather than being hidden just because we can't read them.
function parsePrice(str) {
  const m = (str || "").match(/[\d.]+/);
  return m ? parseFloat(m[0]) : null;
}
// True when an event's raw price string carries no real information —
// unset, whitespace, or just a leftover currency symbol with nothing
// after it. The owner app's event editor used to (and, for events saved
// before that was fixed, still may) default a brand-new event's price
// field to the literal text "$" rather than leaving it blank, so a
// player would otherwise see a bare "$" instead of the free event it
// actually is (resolveEntryPrice in functions/index.js already treats
// this exact case as $0 — this just makes the display agree). Real
// owner-authored non-numeric text ("Price varies", "Donation based")
// still has a non-$/non-space character in it, so it's never caught here.
function isBlankPriceText(price) {
  return !price || !/[^\s$]/.test(price);
}
// A bare "varies" reads as a typo or unfinished UI out of context (event
// cards, lists) — spelling out "Price varies" only where there's no
// surrounding label to make that clear. The event's own detail page already
// has "Entry Cost" right above it, so it stays as the raw value there.
function displayPrice(price) {
  if (isBlankPriceText(price)) return "Free";
  return price.trim().toLowerCase() === "varies" ? "Price varies" : price;
}
// Prepay vs. day-of pricing (2026-10-30, see lib/eventClose.js). The state
// sets the time zone for the midnight switch; unknown falls back to the
// latest mainland zone, so a card can show the prepay price a little late,
// never early. The server decides what's actually charged.
function eventStateFor(ev, field) {
  return ev?.isMajor ? ev.venueState : (stateFromCity(field?.city) || ev?.venueState || null);
}
// "Price TBA" (2026-12-29, per Michael). Two cases, same treatment (label,
// "Price Coming Soon" button, booking closed):
//   - priceTBD: listed before the owner has set a price (stored flag).
//   - _noPayoutsTBA: a field event with no price at a claimed field whose
//     owner hasn't finished payouts (fields/{id}.bookingsLive false). Derived
//     in AppShell from the fields list, never stored. bookFreeEvent refuses
//     the same case server-side.
function isPriceTBA(ev) {
  return !!(ev?.priceTBD || ev?._noPayoutsTBA);
}
// The derived half of isPriceTBA. Majors are hosted by an organizer, not the
// field, and already need payouts to publish, so they're never flagged here.
function noPayoutsPriceTBA(ev, field) {
  if (!ev || ev.priceTBD || (ev.isMajor && ev.hostOwnerId)) return false;
  if (!field?.ownerId || field.bookingsLive) return false;
  return isBlankPriceText(ev.price);
}
// No price at unclaimed fields (2026-12-29, per Michael): with no owner on
// Atlas, nobody stands behind a listed "$25" or "Free", and booking there is
// closed anyway (fieldUnclaimed on the event page, bookFreeEvent and
// createBookingCheckout on the server). Players see no price at all rather
// than one they might take as final. Derived in AppShell like _noPayoutsTBA,
// never stored. Organizer-hosted Majors keep their price. While fields are
// still loading every field event is treated this way, so an unclaimed
// field's price never flashes on screen before the fields list arrives.
function unclaimedFieldNoPrice(ev, field, fieldsLoading = false) {
  if (!ev || (ev.isMajor && ev.hostOwnerId)) return false;
  if (fieldsLoading) return true;
  return !!field && !field.ownerId;
}
function isPriceHidden(ev) {
  return !!ev?._unclaimedNoPrice;
}
// The number the price filter and price sort use; null (unknown) when the
// price is hidden, so those events neither drop out of a max-price filter
// nor sort by a price the player can't see.
function listedPriceNumber(ev, state) {
  return isPriceHidden(ev) ? null : parsePrice(currentPriceText(ev, state));
}
// "$20 · $25 day of" before game day, "$25" on game day, plain price otherwise.
// Legal review 2026-12-13 (FTC fee rule): a plain dollar price is shown
// all-in, with the Atlas Fee the player would pay for one ticket included,
// so a card never shows less than checkout charges. Owner text ("Price
// varies", ranges) is left as written. `field` is optional: without it a
// field event is assumed to pass the fee (the server's default).
function allInPriceText(ev, field, price) {
  const m = /^\s*\$?\s*(\d+(?:\.\d{1,2})?)\s*$/.exec(String(price || ""));
  if (!m) return displayPrice(price);
  const cents = Math.round(parseFloat(m[1]) * 100);
  if (cents <= 0) return displayPrice(price);
  const { totalCents, feeCents } = allInCents(ev, field, { entryCents: cents });
  const text = totalCents % 100 === 0 ? `$${totalCents / 100}` : `$${(totalCents / 100).toFixed(2)}`;
  return feeCents > 0 ? `${text} incl. fee` : text;
}
// Null when the price is hidden (unclaimed field): callers show nothing.
function eventPriceLabel(ev, state, field) {
  if (isPriceHidden(ev)) return null;
  // priceTBD (2026-12-14): listed before the owner has set a price, e.g. an
  // admin-seeded event at a claimed field. Never shown as "Free".
  if (isPriceTBA(ev)) return "Price TBA";
  if (!ev?.dayOfPrice || !/\d/.test(String(ev.dayOfPrice))) return allInPriceText(ev, field, ev?.price);
  if (isDayOfPricing(ev, state)) return allInPriceText(ev, field, ev.dayOfPrice);
  return `${allInPriceText(ev, field, ev.price)} · ${allInPriceText(ev, field, ev.dayOfPrice)} day of`;
}
// Haversine formula — straight-line distance between two lat/lng points,
// accurate enough for "how far is this field" without needing a routing API.
// new Date().toISOString() converts to UTC before formatting, which silently
// rolls "today" over to tomorrow during evening hours in US timezones (UTC
// is ahead of local time). This uses the browser's own local date fields
// instead, so "today" always matches what's actually on the user's device.
function localDateStr(d = new Date()) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Which calendar year "Year in Review" covers right now. During January,
// that's last year — just finished, still fresh. The rest of the year
// it's this year so far, which is what most of the year actually looks
// like and simply becomes the complete year by December — no special
// first-year case needed, and no year picker either.
function reviewYear() {
  const now = new Date();
  return now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
}

// The unprompted home-screen banner only shows itself Dec 26 - Jan 31 —
// newsworthy right after the holidays, through most of January. The
// recap itself stays reachable year-round from the profile menu; this
// only gates the nudge, never access to the screen.
function isReviewWindow() {
  const now = new Date();
  const m = now.getMonth(); // 0-11
  const d = now.getDate();
  return (m === 11 && d >= 26) || (m === 0 && d <= 31);
}

// Pure — derives one player's Year in Review numbers for a given calendar
// year from data the app has already loaded (myBookings, patches), no new
// Firestore reads. "Attended" means checked in, not just booked — the
// same real-attendance bar the rest of the app uses (see ProfileScreen's
// own "Past Events" vs. real-attendance distinction).
function computePlayerYearStats(myBookings, patches, year) {
  const yearStr = String(year);
  const attended = (myBookings || []).filter(
    (b) => b.checkedIn && isPlayedBooking(b) && (b.endDate || b.date || "").slice(0, 4) === yearStr
  );
  const fieldCounts = {};
  attended.forEach((b) => {
    // Atlas Major bookings carry fieldId null — key them by event so they
    // don't all collapse into one "unknown" bucket.
    const key = b.fieldId || (b.hostOwnerId ? `major:${b.eventId || b.id || b.fieldName}` : "unknown");
    if (!fieldCounts[key]) fieldCounts[key] = { fieldId: b.fieldId ?? null, fieldName: b.fieldName || "Unknown field", count: 0 };
    fieldCounts[key].count += 1;
  });
  const byField = Object.values(fieldCounts).sort((a, b) => b.count - a.count);
  const patchesEarned = (patches || []).filter(
    (p) => p.addedAt?.toDate && p.addedAt.toDate().getFullYear() === year
  );
  return {
    eventsAttended: attended.length,
    fieldsVisited: byField.length,
    mostVisitedField: byField[0] || null,
    patchesEarned,
  };
}
// Year in Review is only offered to players who checked in to at least one
// event in the review year (Michael, 2026-12-16). Same "attended" bar as the
// recap's own Events card, so nobody opens a recap that starts at zero.
function hasYearInReview(myBookings, year = reviewYear()) {
  return computePlayerYearStats(myBookings, [], year).eventsAttended > 0;
}
function distanceMiles(lat1, lng1, lat2, lng2) {
  const R = 3958.8;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
function timeBasedGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}
// Best-effort location for the Walk-On Survivor check — resolves to null
// (never rejects) on missing geolocation support, a denied/dismissed
// permission prompt, or a timeout, so a booking never waits on or fails
// because of this. A short timeout on purpose: this only matters for
// someone's very first booking, so it's fine to just skip the patch
// rather than make them wait on a slow GPS fix.
function getQuickLocation(timeoutMs = 4000) {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(null),
      { timeout: timeoutMs, maximumAge: 60000 }
    );
  });
}
// Native <input type="time"> (owner app) stores/emits 24-hour "HH:MM".
// Older events may still carry a free-text value like "9:00 AM (gates)"
// from before that field was a time picker — that won't match the
// pattern below, so it's returned as-is rather than mangled.
function formatTimeStr(t) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t || "");
  if (!m) return t || "";
  let h = parseInt(m[1], 10);
  const suffix = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${m[2]} ${suffix}`;
}
function formatDate(dateStr, endDateStr) {
  if (!dateStr) return "";
  const opts = { weekday: "short", month: "short", day: "numeric" };
  const start = new Date(dateStr + "T00:00:00");
  const startFmt = start.toLocaleDateString("en-US", opts);
  if (!endDateStr) return startFmt;
  const end = new Date(endDateStr + "T00:00:00");
  return `${startFmt} – ${end.toLocaleDateString("en-US", opts)}`;
}
// Downscales/compresses a picked photo client-side before it ever leaves the
// device — phone camera photos can be 10MB+, and an avatar only ever needs
// to be a few hundred pixels. Keeps uploads fast and Storage costs near zero.
function resizeImageFile(file, maxSize = 400, quality = 0.85, mimeType = "image/jpeg") {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Couldn't read that file."));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error("That doesn't look like a valid image."));
      img.onload = () => {
        let { width, height } = img;
        if (width > height && width > maxSize) {
          height = Math.round((height * maxSize) / width);
          width = maxSize;
        } else if (height >= width && height > maxSize) {
          width = Math.round((width * maxSize) / height);
          height = maxSize;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Couldn't process that image."))), mimeType, quality);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}
const STATUS_LABEL = {
  active: null,
  closing: "FIELD CLOSING",
  closed: "FIELD CLOSED",
  relocated: "RELOCATED",
  rebranded: "REBRANDED",
  unscrapable: null,
  facebook_only: null,
  "no-airsoft": "NOT AN AIRSOFT FIELD",
  // Deliberately NOT in this map — private-booking isn't a problem worth an
  // alert-red banner, just a different (and fully legitimate) business
  // model. It gets its own neutral tag + copy below instead.
};

/* ---------- primitives ---------- */
// Blue "Claimed on Atlas" seal shown next to a field's name wherever a
// claimed field is listed. Claimed = field.ownerId set (same check the
// booking flow uses for fieldUnclaimed). Fixed Atlas blue in both themes on
// purpose: dark mode's T.accent is night-vision green, and this should read
// as one consistent verification mark rather than a theme accent.
//
// Pass `claimed` directly when the field object is in hand; otherwise pass
// `fieldId` and it's looked up from ClaimedFieldsContext (provided in
// AppShell from useFields()), so screens that only have an event/voucher/
// team with a fieldId don't need the fields list threaded through.
// `ring` adds a white outline for use over photos.
const ClaimedFieldsContext = React.createContext(null);
const CLAIMED_SEAL_PATH = "M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z";
function ClaimedBadge({ claimed, fieldId, size = 14, ring = false }) {
  const claimedIds = React.useContext(ClaimedFieldsContext);
  const isClaimed = claimed !== undefined ? !!claimed : !!(fieldId && claimedIds && claimedIds.has(fieldId));
  if (!isClaimed) return null;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      role="img"
      aria-label="Claimed on Atlas"
      className="inline-block flex-shrink-0"
      style={{ marginLeft: Math.round(size * 0.3), verticalAlign: "-0.15em", overflow: "visible" }}
    >
      <title>Claimed on Atlas</title>
      <path d={CLAIMED_SEAL_PATH} fill="#1554B8" stroke={ring ? "#FFFFFF" : "none"} strokeWidth={ring ? 1.6 : 0} strokeLinejoin="round" />
      <path d="m8.6 12.1 2.4 2.4 4.6-4.8" fill="none" stroke="#FFFFFF" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// Event-type tag text (2026-11-28, RealSim request): OUTDOOR is shown as
// "Open Play" everywhere players see it; the stored key stays OUTDOOR so
// existing events, patch rules and saved preferences keep working. MAJOR
// returns null because Major events already get their own MAJOR tag.
function eventTypeTag(type) {
  if (!type || type === "MAJOR") return null;
  return type === "OUTDOOR" ? "OPEN PLAY" : type;
}

function Tag({ children, tone = "neutral" }) {
  const { T, display, body, mono } = useTheme();
  const map = {
    neutral: { border: "transparent", color: "#FFFFFF", bg: "rgba(255,255,255,0.16)" },
    accent: { border: "transparent", color: T.inverse, bg: T.cta },
    good: { border: "transparent", color: T.inverse, bg: T.good },
    live: { border: "transparent", color: T.inverse, bg: T.alert },
    alert: { border: "transparent", color: T.inverse, bg: T.alert },
    accentOnFill: { border: "transparent", color: deskFill(T).btnFg, bg: deskFill(T).btnBg },
  };
  const s = map[tone];
  return (
    <span
      className="text-[10px] font-semibold px-2.5 py-1.5 inline-flex items-center"
      style={{
        ...mono,
        letterSpacing: "0.04em",
        border: s.bg ? "none" : `1px solid ${s.border}`,
        background: s.bg || "transparent",
        color: s.color,
        borderRadius: T.rPill,
      }}
    >
      {children}
    </span>
  );
}

function ScreenHeader({ title }) {
  const { T, display, body, mono } = useTheme();
  return (
    <div className="px-6 pt-2 pb-4 text-center border-b lg:px-7 lg:pt-6 lg:pb-3 lg:text-left lg:border-b-0" style={{ borderColor: T.line }}>
      <h1 className="text-[18px] lg:text-[28px] font-semibold" style={{ ...display, color: T.ash, letterSpacing: "-0.01em" }}>
        {title}
      </h1>
    </div>
  );
}

function Eyebrow({ children }) {
  const { T, display, body, mono } = useTheme();
  const isDesktop = useIsDesktop();
  if (isDesktop) return <div className="text-[16px] font-semibold mb-2" style={{ ...display, color: T.ash }}>{children}</div>;
  return (
    <div className="text-[10px] font-semibold uppercase mb-2" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.08em" }}>
      {children}
    </div>
  );
}

// Count shown on the Social tab icon (+ unseen Feed items, 2026-11-22): pending team invites + incoming friend
// requests (Officer Team Invites, 2026-10-27). Provided in AppShell, so the
// many BottomNav call sites don't each need a new prop.
const SocialBadgeContext = React.createContext(0);
// Unread follow alerts (2027-01-01), for the desktop rail's Alerts row.
const AlertsBadgeContext = React.createContext(0);

// ── Desktop shell (2026-12-27, project doc claude/atlas-desktop-ui-scope.md) ──
// 1024px and up: the bottom nav becomes a left rail, matching the Owners and
// Major apps. Below that nothing changes. DESKTOP_SPLIT_QUERY is where a
// detail page shown beside a list has room for its own two columns.
const DESKTOP_QUERY = "(min-width: 1024px)";
const DESKTOP_SPLIT_QUERY = "(min-width: 1360px)";
function useMedia(q) {
  const [is, setIs] = useState(() => typeof window !== "undefined" && !!window.matchMedia && window.matchMedia(q).matches);
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mq = window.matchMedia(q);
    const on = () => setIs(mq.matches);
    on();
    mq.addEventListener ? mq.addEventListener("change", on) : mq.addListener(on);
    return () => (mq.removeEventListener ? mq.removeEventListener("change", on) : mq.removeListener(on));
  }, [q]);
  return is;
}
const useIsDesktop = () => useMedia(DESKTOP_QUERY);

// Solid feature-panel colors that work in every look: the navy/olive button
// color in light looks, a card surface in dark ones (where the button color
// is a bright accent that would shout at this size).
const deskFill = (T) => (T.isDark ? { bg: T.panelAlt, fg: T.ash, btnBg: T.cta, btnFg: T.inverse } : { bg: T.cta, fg: T.inverse, btnBg: T.inverse, btnFg: T.cta });

function DeskButton({ icon: Icon, onClick, children, active = false, ...rest }) {
  const { T, body } = useTheme();
  return (
    <button onClick={onClick} className="px-4 inline-flex items-center gap-2 text-[13px] font-semibold" style={{ ...body, height: 44, background: T.panel, border: `1px solid ${T.line}`, borderRadius: T.rPill, color: active ? T.accent : T.ash }} {...rest}>
      {Icon && <Icon size={16} color={active ? T.accent : T.ash} fill={active && Icon === Heart ? T.accent : "none"} />}{children}
    </button>
  );
}

// Back / Save / Share row above a desktop event or field page.
function DeskTopBar({ onBack, backLabel, favorited, onToggleFavorite, onShare, shareState, title }) {
  const { T, body } = useTheme();
  return (
    <div className="flex items-center justify-between gap-4 px-7 pt-5 pb-3 flex-shrink-0">
      {onBack ? (
        <button onClick={onBack} className="inline-flex items-center gap-1.5 text-[14px] font-semibold min-w-0" style={{ ...body, height: 44, color: T.ash }}>
          <ChevronLeft size={18} color={T.ash} /> {backLabel}
        </button>
      ) : <span className="text-[14px]">{title}</span>}
      <div className="flex gap-2">
        <DeskButton icon={Heart} active={favorited} aria-pressed={!!favorited} onClick={onToggleFavorite}>{favorited ? "Saved" : "Save"}</DeskButton>
        <DeskButton icon={shareState === "copied" ? Check : Share2} onClick={onShare}>{shareState === "copied" ? "Link copied" : "Share"}</DeskButton>
      </div>
    </div>
  );
}

// The player's soonest booking that hasn't ended. Shared by Home's
// next-game card and the desktop rail.
function findNextGame(events, myBookings, fields, now = Date.now()) {
  const today = localDateStr();
  const ids = new Set((myBookings || []).map((b) => b.eventId));
  const stillOn = (e) => {
    const endMs = checkInCardEndMs(e, e.isMajor ? e.venueState : stateFromCity(fields.find((f) => f.id === e.fieldId)?.city));
    return endMs == null ? (e.endDate || e.date) >= today : now < endMs;
  };
  return events
    .filter((e) => ids.has(e.id) && !e.canceled && (e.endDate || e.date) >= today && stillOn(e))
    .sort((a, b) => a.date.localeCompare(b.date))[0] || null;
}

function RailNextGame({ ev, imageUrl, onOpen }) {
  const { T, display, body, mono } = useTheme();
  const today = localDateStr();
  const days = Math.round((new Date(`${ev.date}T12:00:00`) - new Date(`${today}T12:00:00`)) / 86400000);
  const when = days <= 0 ? "TODAY" : days === 1 ? "TOMORROW" : `${days} DAYS`;
  // A skin with a texture wears it here too, the same way Home's next-game
  // card does on phones.
  const skin = !!T.texture;
  const fill = skin ? { bg: T.heroBg, fg: T.ash, btnBg: T.cta, btnFg: T.inverse } : deskFill(T);
  return (
    <section aria-label="Your next game" className="overflow-hidden flex-shrink-0" style={{ position: "relative", zIndex: 0, background: fill.bg, border: T.heroBorder, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
      {skin && <SkinTexture T={T} width={220} height={260} seedOffset={7} style={{ zIndex: -1 }} />}
      {T.heroScrim && <div aria-hidden="true" style={{ position: "absolute", inset: 0, background: T.heroScrim, zIndex: -1, pointerEvents: "none" }} />}
      {imageUrl && <div className="rail-banner" role="img" aria-label={`${ev.title} banner`} style={{ height: 104, backgroundImage: `url("${imageUrl}")`, backgroundSize: "cover", backgroundPosition: "center" }} />}
      <div className="p-3.5">
        <div className="text-[11px] font-semibold" style={{ ...mono, color: fill.fg, opacity: 0.8, letterSpacing: "0.06em" }}>NEXT GAME · {when}</div>
        <div className="text-[15px] font-semibold mt-1 leading-snug" style={{ ...display, color: fill.fg }}>{ev.title}</div>
        <div className="text-[12px] mt-0.5" style={{ ...body, color: fill.fg, opacity: 0.85 }}>{formatDate(ev.date, ev.endDate)}</div>
        <button onClick={onOpen} className="w-full mt-3 text-[13px] font-semibold" style={{ ...body, height: 42, background: fill.btnBg, color: fill.btnFg, borderRadius: T.rPill }}>{days <= 0 ? "Ticket & check-in" : "View details"}</button>
      </div>
    </section>
  );
}

// List on the left, the picked item beside it (Schedule, Favorites).
function DeskSplit({ list, detail, detailKey, empty, onEmptyAction }) {
  const { T, display, body } = useTheme();
  return (
    <div className="h-full flex" style={{ backgroundColor: T.void }}>
      <div className="flex-shrink-0 h-full" style={{ width: "clamp(290px, 26%, 400px)", borderRight: `1px solid ${T.line}` }}>{list}</div>
      <div key={detailKey || "none"} className="flex-1 min-w-0 h-full relative screen-transition">
        {detail || (empty && (
          <div className="h-full flex flex-col items-center justify-center gap-4 px-8 text-center">
            <Compass size={34} color={T.ashFaint} strokeWidth={1.6} />
            <p className="text-[15px]" style={{ ...body, color: T.ashDim }}>{empty}</p>
            <button onClick={onEmptyAction} className="px-5 text-[14px] font-semibold" style={{ ...display, height: 44, background: T.cta, color: T.inverse, borderRadius: T.rPill }}>Find a game</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function SideRail({ active, onNavigate, nextGame, nextGameImage, onOpenNextGame }) {
  const { T, display, body } = useTheme();
  const socialBadge = React.useContext(SocialBadgeContext);
  const alertsBadge = React.useContext(AlertsBadgeContext);
  const tabs = [
    { key: "home", label: "Explore", icon: Compass },
    { key: "favorites", label: "Favorites", icon: Heart },
    { key: "schedule", label: "Schedule", icon: Calendar },
    { key: "inbox", label: "Social", icon: Users },
    { key: "notifications", label: "Alerts", icon: Bell },
    { key: "profile", label: "Profile", icon: User },
    { key: "settings", label: "Settings", icon: Settings },
  ];
  return (
    <nav aria-label="Main" className="flex-shrink-0 h-full flex flex-col gap-1.5 overflow-y-auto" style={{ position: "relative", zIndex: 0, width: 232, background: T.panel, borderRight: `1px solid ${T.line}`, padding: "24px 14px" }}>
      <SkinHeaderBand T={{ ...T, void: T.panel }} height={150} />
      <div className="flex items-center gap-2.5" style={{ padding: "0 8px 18px" }}>
        <img src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" width={38} height={38} style={{ borderRadius: 10 }} />
        <div className="text-[19px] font-bold leading-none" style={{ ...display, color: T.ash }}>Atlas</div>
      </div>
      {tabs.map((t) => {
        const Icon = t.icon;
        const on = active === t.key;
        return (
          <button key={t.key} onClick={() => onNavigate(t.key)} aria-current={on ? "page" : undefined} className="rail-item flex items-center gap-3 text-left text-[14px] flex-shrink-0" style={{ ...body, height: 44, padding: "0 12px", borderRadius: 10, background: on ? T.tint : undefined, color: on ? T.accent : T.ash, fontWeight: on ? 600 : 400, "--rail-hover": T.navActive }}>
            <Icon size={18} strokeWidth={2} />
            <span className="flex-1">{t.label}</span>
            {t.key === "inbox" && socialBadge > 0 && (
              <span aria-label={`${socialBadge} new`} className="flex items-center justify-center text-[11px] font-bold" style={{ minWidth: 20, height: 20, padding: "0 6px", borderRadius: 999, background: T.alert, color: T.inverse }}>{socialBadge > 9 ? "9+" : socialBadge}</span>
            )}
            {t.key === "notifications" && alertsBadge > 0 && (
              <span aria-label={`${alertsBadge} new`} className="flex items-center justify-center text-[11px] font-bold" style={{ minWidth: 20, height: 20, padding: "0 6px", borderRadius: 999, background: T.alert, color: T.inverse }}>{alertsBadge > 9 ? "9+" : alertsBadge}</span>
            )}
          </button>
        );
      })}
      <div className="flex-1" style={{ minHeight: 20 }} />
      {nextGame && <RailNextGame ev={nextGame} imageUrl={nextGameImage} onOpen={onOpenNextGame} />}
    </nav>
  );
}

function BottomNav({ active, onNavigate }) {
  const { T, display, body, mono } = useTheme();
  const isDesktop = useIsDesktop();
  const socialBadge = React.useContext(SocialBadgeContext);
  if (isDesktop) return null; // SideRail, in AppShell
  const tabs = [
    { key: "home", label: "Explore", icon: Compass },
    { key: "favorites", label: "Favorites", icon: Heart },
    { key: "schedule", label: "Schedule", icon: Calendar },
    { key: "inbox", label: "Social", icon: Users },
    { key: "profile", label: "Profile", icon: User },
  ];
  return (
    <div data-bottom-nav className="absolute bottom-4 left-4 right-4" style={{ background: T.glassFill, backdropFilter: T.glassBlur, WebkitBackdropFilter: T.glassBlur, border: T.glassBorder, borderRadius: T.rPill, boxShadow: T.shadowFloat, zIndex: 1000 }}>
      <div className="flex justify-between px-4 pt-2.5 pb-3">
        {tabs.map((t) => {
          const Icon = t.icon;
          const isActive = active === t.key;
          return (
            <button key={t.key} onClick={() => onNavigate(t.key)} className="flex flex-col items-center gap-1 flex-1 transition-transform duration-100 active:scale-90">
              <div className="relative flex items-center justify-center" style={{ width: 38, height: 26, borderRadius: T.rPill, background: isActive ? T.navActive : "transparent" }}>
                <Icon size={18} strokeWidth={isActive ? 2.1 : 1.6} color={isActive ? T.ash : T.ashFaint} />
                {t.key === "inbox" && socialBadge > 0 && (
                  <span
                    className="absolute flex items-center justify-center text-[9px] font-bold"
                    style={{ ...body, top: -3, right: 0, minWidth: 15, height: 15, padding: "0 4px", borderRadius: 999, background: T.alert, color: "#fff" }}
                    aria-label={`${socialBadge} pending`}
                  >
                    {socialBadge > 9 ? "9+" : socialBadge}
                  </span>
                )}
              </div>
              <span className="text-[9px] font-medium" style={{ ...body, color: isActive ? T.ash : T.ashFaint }}>
                {t.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- screens ---------- */
function LoginScreen({ signIn, signUp, signInWithGoogle, sendPasswordReset, referralCode }) {
  const { T, display, body, mono } = useTheme();
  const [mode, setMode] = useState("signin"); // "signin" | "signup" | "reset"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // Forgot-password: the address a reset link was just requested for (shows
  // the "check your email" panel instead of the form).
  const [resetSentTo, setResetSentTo] = useState("");

  const friendlyError = (code) => {
    if (code === "auth/email-already-in-use") return "That email already has an account — try signing in instead.";
    if (code === "auth/invalid-email") return "That doesn't look like a valid email address.";
    if (code === "auth/weak-password") return "Password needs to be at least 6 characters.";
    if (code === "auth/invalid-credential" || code === "auth/wrong-password") return "Incorrect email or password.";
    if (code === "auth/user-not-found") return "No account found with that email.";
    if (code === "auth/user-disabled") return "This account is turned off. Email support@airsoftatlas.app for help.";
    return "Something went wrong — try again.";
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (mode === "reset") {
      const addr = email.trim();
      if (!addr) { setError("Enter the email you use for Atlas."); return; }
      setBusy(true);
      try {
        // Same message whether or not an account exists — the server never
        // says, so nobody can use this to check who's on Atlas.
        await sendPasswordReset(addr);
        setResetSentTo(addr);
      } catch (err) {
        setError(friendlyError(err.code));
      } finally {
        setBusy(false);
      }
      return;
    }
    setBusy(true);
    try {
      if (mode === "signup") {
        // No callsign here — picked in the onboarding wizard's callsign step
        // (same path Google sign-ups already take). Until then the profile
        // carries the email-prefix default from createPlayerDocs.
        await signUp(email.trim(), password, null, referralCode);
        localStorage.removeItem("atlas_referral"); // spent, don't keep applying it to future signups on this device
      } else {
        await signIn(email.trim(), password);
      }
    } catch (err) {
      setError(friendlyError(err.code));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError("");
    setBusy(true);
    try {
      await signInWithGoogle(referralCode);
      localStorage.removeItem("atlas_referral"); // spent, don't keep applying it to future signups on this device
    } catch (err) {
      // A user closing the Google popup themselves isn't a real error —
      // nothing to show them for it.
      if (err.code !== "auth/popup-closed-by-user" && err.code !== "auth/cancelled-popup-request") {
        setError(friendlyError(err.code));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="h-full flex flex-col px-6 overflow-y-auto" style={{ backgroundColor: T.void }}>
      <div className="flex flex-col items-center mt-12 mb-8">
        <div className="w-14 h-14 flex items-center justify-center mb-3 overflow-hidden" style={{ borderRadius: 8 }}>
          <img src={`${import.meta.env.BASE_URL}logo.jpg`} alt="Atlas" className="w-full h-full" style={{ objectFit: "cover" }} />
        </div>
        <span className="text-lg font-semibold" style={{ ...display, color: T.ash, letterSpacing: "0.14em" }}>ATLAS</span>
      </div>

      <h1 className="text-[23px] font-semibold mb-2" style={{ ...display, color: T.ash, letterSpacing: "-0.01em" }}>
        {mode === "signup" ? "Create your account" : mode === "reset" ? "Reset your password" : "Welcome back"}
      </h1>
      <p className="text-[14px] leading-relaxed mb-6" style={{ ...body, color: T.ashDim }}>
        {mode === "reset"
          ? "Enter the email you use for Atlas and we'll send you a link to choose a new password."
          : "Discover local fields, RSVP to upcoming rec games or milsim events, and track your gameplay roster profile."}
      </p>

      {mode === "reset" && resetSentTo ? (
        <div className="p-4 flex flex-col gap-2" style={{ background: T.panel, border: `1px solid ${T.line}`, borderRadius: 8 }}>
          <p className="text-[15px] font-semibold" style={{ ...display, color: T.ash }}>Check your email</p>
          <p className="text-[13px] leading-relaxed" style={{ ...body, color: T.ashDim }}>
            If an Atlas account exists for <span style={{ color: T.ash, fontWeight: 600 }}>{resetSentTo}</span>, a link to reset your password is on its way. It expires in one hour. Check your spam folder if it doesn't show up in a minute or two.
          </p>
          <button
            type="button"
            onClick={() => setResetSentTo("")}
            className="self-start text-[12px] font-medium mt-1"
            style={{ ...body, color: T.accent }}
          >
            Didn't get it? Send again
          </button>
        </div>
      ) : (
      <form onSubmit={handleSubmit} className="flex flex-col gap-2.5">
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          type="email"
          autoComplete="email"
          placeholder="Email"
          className="px-4 py-3.5 text-[15px] bg-transparent outline-none"
          style={{ ...body, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }}
        />
        {mode !== "reset" && (
          <input
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            type="password"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            placeholder="Password"
            className="px-4 py-3.5 text-[15px] bg-transparent outline-none"
            style={{ ...body, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }}
          />
        )}
        {mode === "signin" && (
          <button
            type="button"
            onClick={() => { setMode("reset"); setError(""); setResetSentTo(""); }}
            className="self-end text-[12px] font-medium"
            style={{ ...body, color: T.accent }}
          >
            Forgot password?
          </button>
        )}

        {error && (
          <p className="text-[12px]" style={{ ...body, color: T.alert }}>{error}</p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full py-3.5 font-semibold text-[14px] flex items-center justify-center gap-2 mt-2 transition-transform duration-100 active:scale-[0.98]"
          style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd, opacity: busy ? 0.6 : 1 }}
        >
          {busy ? "Please wait…" : mode === "signup" ? "Create Account" : mode === "reset" ? "Send Reset Link" : "Sign In"} <ArrowRight size={16} />
        </button>
      </form>
      )}

      <button
        onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(""); setResetSentTo(""); }}
        className="text-center text-[13px] font-medium mt-4"
        style={{ ...body, color: T.accent }}
      >
        {mode === "reset" ? "Back to sign in" : mode === "signup" ? "Already have an account? Sign in" : "New here? Create an account"}
      </button>

      {mode !== "reset" && (<>
      <div className="flex items-center gap-3 my-5">
        <div className="flex-1 h-px" style={{ background: T.line }} />
        <span className="text-[11px]" style={{ ...body, color: T.ashFaint }}>or</span>
        <div className="flex-1 h-px" style={{ background: T.line }} />
      </div>

      <div className="flex flex-col gap-2.5 mb-6">
        <button
          onClick={handleGoogleSignIn}
          disabled={busy}
          className="w-full py-3 font-medium text-[13px] flex items-center justify-center gap-2 transition-transform duration-100 active:scale-[0.98]"
          style={{ ...body, border: `1px solid ${T.line}`, color: T.ash, borderRadius: T.rPill, opacity: busy ? 0.6 : 1, cursor: busy ? "default" : "pointer" }}
        >
          Continue with Google
        </button>
        {["Continue with Apple", "Continue with Facebook"].map((label) => (
          <button
            key={label}
            disabled
            className="w-full py-3 font-medium text-[13px] flex items-center justify-center gap-2"
            style={{ ...body, border: `1px solid ${T.line}`, color: T.ashFaint, borderRadius: T.rPill, opacity: 0.5, cursor: "not-allowed" }}
          >
            {label}
            <span className="text-[10px]" style={{ ...mono }}>(soon)</span>
          </button>
        ))}
      </div>
      </>)}
    </div>
  );
}

// Ticket sales cutoff (2026-11-28): past it, the event stays listed but
// tagged, so players can still find the event their friends are going to.
function salesCutoffPassed(ev, state) {
  const cut = salesCutoffMs(ev, state);
  return cut != null && Date.now() >= cut;
}

function EventCard({ ev, fallbackImageUrl, distanceMi, claimed, onClick, priceState, field }) {
  const { T, display, body, mono } = useTheme();
  const isToday = ev.date === localDateStr();
  const salesClosedTag = !ev.canceled && salesCutoffPassed(ev, priceState ?? eventStateFor(ev));
  return (
    <button
      onClick={onClick}
      className="text-left w-full mb-4 p-2.5 transition-transform duration-100 active:scale-[0.98]"
      style={{ background: T.panel, borderRadius: T.rHero, boxShadow: T.shadowMd }}
    >
      <div className="h-40 relative mb-2.5" style={{ ...heroStyle(ev.imageUrl || fallbackImageUrl, ev.id || ev.title), borderRadius: T.rMedia, overflow: "hidden" }}>
        <div className="absolute top-3 left-3 flex gap-2">
          {eventTypeTag(ev.type) && <Tag>{eventTypeTag(ev.type)}</Tag>}
          {(ev.isMajor || ev.showMajorTag) && <Tag>MAJOR</Tag>}
          {isToday && <Tag tone="live">TODAY</Tag>}
          {salesClosedTag && <Tag tone="alert">SALES CLOSED</Tag>}
        </div>
        {!isPriceHidden(ev) && (
        <div
          className="absolute bottom-2.5 left-3 text-[13px] font-semibold px-2.5 py-1.5"
          style={{ ...mono, background: "rgba(21,84,184,0.85)", color: "#fff", borderRadius: T.rPill }}
        >
          {eventPriceLabel(ev, priceState ?? eventStateFor(ev), field)}
        </div>
        )}
        {ev.checkInPatch?.imageUrl && (
          <div
            className="absolute bottom-2.5 right-3 flex items-center gap-1.5 pl-1 pr-2.5 py-1"
            style={{ background: "rgba(10,10,11,0.8)", borderRadius: T.rPill }}
            title={`Check-in reward: ${ev.checkInPatch.name}`}
          >
            <img src={ev.checkInPatch.imageUrl} alt="" className="w-6 h-6 flex-shrink-0" style={{ objectFit: "cover", borderRadius: 999 }} />
            <span className="text-[11px] font-semibold" style={{ ...mono, color: "#fff" }}>Patch</span>
          </div>
        )}
      </div>
      <div className="text-[11px] font-medium" style={{ ...body, color: T.ashFaint }}>{ev.fieldName}<ClaimedBadge claimed={claimed} size={12} /></div>
      <div className="text-[16px] font-semibold" style={{ ...display, color: T.ash }}>{ev.title}</div>
      <div className="text-[12px]" style={{ ...mono, color: T.ashDim }}>{formatDate(ev.date, ev.endDate)}{ev.startTime ? ` · ${formatTimeStr(ev.startTime)}` : ""}</div>
      <div className="flex items-center justify-between mt-1.5">
        {typeof distanceMi === "number" ? (
          <div className="text-[11px] font-medium flex items-center gap-1" style={{ ...mono, color: T.ashFaint }}>
            <MapPin size={11} /> {distanceMi < 1 ? "<1 mi" : `${Math.round(distanceMi)} mi`}
          </div>
        ) : ev.interestCount > 0 && !attendanceHidden(ev) ? (
          <div className="text-[11px] font-medium flex items-center gap-1" style={{ ...mono, color: T.ashFaint }}>
            <Heart size={11} /> {ev.interestCount} interested
          </div>
        ) : <div />}
      </div>
    </button>
  );
}

/* ---------- community spotlight ---------- */
// Top-of-feed carousel of the most popular upcoming events. For now it's
// purely popularity-ranked; the intent is to monetize these slots later
// (paid placement), at which point a paid/pinned event would be merged in
// ahead of the organic ranking inside rankSpotlightEvents -- the carousel
// itself shouldn't need to change.
//
// Signals: bookedCount (reserved tickets, maintained server-side by the
// booking transaction / webhook -- never written by the client) weighted
// above interestCount (hearts), since a paid reservation is a much
// stronger "people are going" signal than a save. Ties break on the
// sooner date.
const SPOTLIGHT_SIZE = 5;
const SPOTLIGHT_BOOKING_WEIGHT = 3;
const spotlightScore = (ev) => (ev.bookedCount || 0) * SPOTLIGHT_BOOKING_WEIGHT + (ev.interestCount || 0);

function rankSpotlightEvents(events, today) {
  const upcoming = events.filter((ev) => (ev.endDate || ev.date) >= today && !ev.canceled);
  const byDate = (a, b) => a.date.localeCompare(b.date);
  const popular = upcoming
    .filter((ev) => spotlightScore(ev) > 0)
    .sort((a, b) => spotlightScore(b) - spotlightScore(a) || byDate(a, b));
  const picked = popular.slice(0, SPOTLIGHT_SIZE);
  // Early days, fewer than five events have any bookings/hearts yet --
  // backfill with the soonest upcoming events so the carousel stays full
  // rather than showing one or two lonely slides.
  if (picked.length < SPOTLIGHT_SIZE) {
    const ids = new Set(picked.map((e) => e.id));
    picked.push(...upcoming.filter((ev) => !ids.has(ev.id)).sort(byDate).slice(0, SPOTLIGHT_SIZE - picked.length));
  }
  return picked;
}

function CommunitySpotlight({ events, fields, onOpenEvent }) {
  const { T, display, body, mono } = useTheme();
  const trackRef = useRef(null);
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  const pausedRef = useRef(false);
  const resumeTimerRef = useRef(null);
  const reduceMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const slides = () => (trackRef.current ? Array.from(trackRef.current.querySelectorAll("[data-slide]")) : []);
  const goTo = (i) => {
    const el = trackRef.current;
    const s = slides();
    if (!el || !s[i]) return;
    el.scrollTo({ left: s[i].offsetLeft - s[0].offsetLeft, behavior: reduceMotion ? "auto" : "smooth" });
  };
  const handleScroll = () => {
    const el = trackRef.current;
    const s = slides();
    if (!el || s.length === 0) return;
    let nearest = 0;
    s.forEach((node, i) => {
      if (Math.abs(node.offsetLeft - s[0].offsetLeft - el.scrollLeft) < Math.abs(s[nearest].offsetLeft - s[0].offsetLeft - el.scrollLeft)) nearest = i;
    });
    if (nearest !== activeRef.current) {
      activeRef.current = nearest;
      setActive(nearest);
    }
  };
  // Any touch/press pauses auto-advance; it resumes a while after the
  // player lets go, so it never yanks a slide out from under them.
  const pause = () => {
    pausedRef.current = true;
    clearTimeout(resumeTimerRef.current);
  };
  const resumeLater = () => {
    clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = setTimeout(() => { pausedRef.current = false; }, 8000);
  };

  useEffect(() => {
    if (reduceMotion || events.length < 2) return;
    const id = setInterval(() => {
      if (pausedRef.current || document.visibilityState !== "visible") return;
      goTo((activeRef.current + 1) % events.length);
    }, 5000);
    return () => { clearInterval(id); clearTimeout(resumeTimerRef.current); };
  }, [events.length, reduceMotion]);

  if (events.length === 0) return null;

  return (
    <div className="mb-6">
      <div className="px-6 flex items-center gap-2 mb-3">
        <Flame size={16} color={T.alert} strokeWidth={2} />
        <span className="text-[15px] font-semibold" style={{ ...display, color: T.ash }}>Community Spotlight</span>
      </div>
      <div
        ref={trackRef}
        onScroll={handleScroll}
        onTouchStart={pause}
        onTouchEnd={resumeLater}
        onMouseEnter={pause}
        onMouseLeave={resumeLater}
        className="flex gap-3 overflow-x-auto px-6"
        style={{ scrollSnapType: "x mandatory", scrollPaddingLeft: 24, scrollbarWidth: "none", WebkitOverflowScrolling: "touch" }}
        aria-roledescription="carousel"
        aria-label="Community Spotlight"
      >
        {events.map((ev, i) => {
          const field = fields.find((f) => f.id === ev.fieldId);
          const countsHidden = attendanceHidden(ev);
          const booked = countsHidden ? 0 : ev.bookedCount || 0;
          const interested = countsHidden ? 0 : ev.interestCount || 0;
          return (
            <button
              key={ev.id}
              data-slide
              onClick={() => onOpenEvent(ev)}
              className="text-left flex-shrink-0 p-2.5 transition-transform duration-100 active:scale-[0.98]"
              style={{ width: "86%", scrollSnapAlign: "start", background: T.panel, borderRadius: T.rHero, boxShadow: T.shadowMd }}
              aria-label={`${i + 1} of ${events.length}: ${ev.title}`}
            >
              <div className="h-44 relative" style={{ ...heroStyle(ev.imageUrl || field?.imageUrl, ev.id || ev.title), borderRadius: T.rMedia, overflow: "hidden" }}>
                <div className="absolute top-3 left-3 flex gap-2">
                  <Tag tone="live">#{i + 1}</Tag>
                  {eventTypeTag(ev.type) && <Tag>{eventTypeTag(ev.type)}</Tag>}
                  {(ev.isMajor || ev.showMajorTag) && <Tag>MAJOR</Tag>}
                  {!ev.canceled && salesCutoffPassed(ev, eventStateFor(ev, field)) && <Tag tone="alert">SALES CLOSED</Tag>}
                </div>
                <div className="absolute left-3 right-3 bottom-3">
                  <div className="text-[11px] font-medium" style={{ ...body, color: "rgba(255,255,255,0.8)" }}>{ev.fieldName}<ClaimedBadge claimed={!!field?.ownerId} size={12} /></div>
                  <div className="text-[17px] font-semibold leading-tight" style={{ ...display, color: "#fff" }}>{ev.title}</div>
                  <div className="text-[12px] mt-0.5" style={{ ...mono, color: "rgba(255,255,255,0.85)" }}>{formatDate(ev.date, ev.endDate)}{ev.startTime ? ` · ${formatTimeStr(ev.startTime)}` : ""}</div>
                </div>
              </div>
              <div className="flex items-center justify-between mt-2.5 px-0.5">
                <div className="flex items-center gap-3 text-[11px] font-medium" style={{ ...mono, color: T.ashDim }}>
                  {booked > 0 && <span className="flex items-center gap-1"><Ticket size={11} /> {booked} reserved</span>}
                  {interested > 0 && <span className="flex items-center gap-1"><Heart size={11} /> {interested} interested</span>}
                  {!countsHidden && booked === 0 && interested === 0 && <span style={{ color: T.ashFaint }}>Coming up soon</span>}
                </div>
                {!isPriceHidden(ev) && <div className="text-[12px] font-semibold" style={{ ...mono, color: T.ash }}>{eventPriceLabel(ev, eventStateFor(ev, fields?.find((f) => f.id === ev.fieldId)), fields?.find((f) => f.id === ev.fieldId))}</div>}
              </div>
            </button>
          );
        })}
        {/* Trailing spacer: padding-right on a scroll container is dropped by some browsers, so the last slide would sit flush against the edge without this. */}
        <div className="flex-shrink-0" style={{ width: 12 }} aria-hidden="true" />
      </div>
      {events.length > 1 && (
        <div className="flex justify-center gap-1.5 mt-3">
          {events.map((ev, i) => (
            <button
              key={ev.id}
              onClick={() => { pause(); goTo(i); resumeLater(); }}
              aria-label={`Show spotlight event ${i + 1}`}
              style={{ width: i === active ? 18 : 6, height: 6, borderRadius: 999, background: i === active ? T.cta : T.line, transition: "width 200ms ease, background 200ms ease" }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- map ---------- */
// Custom pin matching the app's palette instead of Leaflet's default blue
// teardrop marker, which would clash badly with the dark theme.
function makePinIcon(color) {
  return L.divIcon({
    className: "",
    html: `<svg width="28" height="36" viewBox="0 0 28 36" xmlns="http://www.w3.org/2000/svg">
      <path d="M14 0C6.3 0 0 6.3 0 14c0 10.5 14 22 14 22s14-11.5 14-22C28 6.3 21.7 0 14 0z" fill="${color}"/>
      <circle cx="14" cy="14" r="5.5" fill="#0A0A0B"/>
    </svg>`,
    iconSize: [28, 36],
    iconAnchor: [14, 36],
    popupAnchor: [0, -32],
  });
}
// Fixed regardless of theme — Leaflet icons are plain JS objects
// outside React's reactivity, and this is a small, low-visibility map
// marker, not worth wiring up to the theme for. Matches LIGHT_T.alert.
const fieldPinIcon = makePinIcon("#BC3327");

// Desktop Community Spotlight: the same ranked events as the phone
// carousel, one at a time, banner beside the details.
function DeskSpotlight({ events, fields, onOpenEvent }) {
  const { T, display, body, mono } = useTheme();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = events.length;
  useEffect(() => {
    if (n < 2 || paused || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    const id = setInterval(() => { if (document.visibilityState === "visible") setI((x) => (x + 1) % n); }, 6000);
    return () => clearInterval(id);
  }, [n, paused]);
  if (n === 0) return null;
  const at = i % n;
  const ev = events[at];
  const field = fields.find((f) => f.id === ev.fieldId);
  const img = ev.imageUrl || field?.imageUrl;
  const fill = deskFill(T);
  const arrow = { width: 44, height: 44, borderRadius: 999, border: `1px solid ${fill.fg}`, color: fill.fg, background: "transparent" };
  return (
    <section aria-label="Community Spotlight" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)} className="flex overflow-hidden mb-6" style={{ background: fill.bg, border: T.heroBorder, borderRadius: T.rHero, boxShadow: T.shadowLg, height: 224 }}>
      <button onClick={() => onOpenEvent(ev)} aria-label={`Open ${ev.title}`} className="min-w-0" style={{ flex: "1.1 1 0", ...(img ? { backgroundImage: `url("${img}")`, backgroundSize: "cover", backgroundPosition: "center" } : heroStyle(null, ev.id)) }} />
      <div className="min-w-0 px-6 py-5 flex flex-col justify-center" style={{ flex: "1 1 0" }}>
        <div className="text-[11px] font-semibold flex items-center gap-1.5" style={{ ...mono, color: fill.fg, opacity: 0.8, letterSpacing: "0.06em" }}><Flame size={13} color={fill.fg} /> SPOTLIGHT{n > 1 ? ` · ${at + 1} OF ${n}` : ""}</div>
        <div className="text-[21px] font-semibold leading-tight mt-2 line-clamp-2" style={{ ...display, color: fill.fg }}>{ev.title}</div>
        <div className="text-[13px] mt-1 truncate" style={{ ...body, color: fill.fg, opacity: 0.85 }}>{[ev.fieldName, formatDate(ev.date, ev.endDate)].filter(Boolean).join(" · ")}</div>
        <div className="flex items-center gap-2 mt-4">
          <button onClick={() => onOpenEvent(ev)} className="px-5 text-[13px] font-semibold whitespace-nowrap" style={{ ...display, height: 44, background: fill.btnBg, color: fill.btnFg, borderRadius: T.rPill }}>View event</button>
          {n > 1 && <>
            <button aria-label="Previous" onClick={() => setI((at - 1 + n) % n)} className="flex items-center justify-center flex-shrink-0" style={arrow}><ChevronLeft size={18} /></button>
            <button aria-label="Next" onClick={() => setI((at + 1) % n)} className="flex items-center justify-center flex-shrink-0" style={arrow}><ChevronRight size={18} /></button>
          </>}
        </div>
      </div>
    </section>
  );
}

// Map tiles for every look. Dark looks used CARTO's dark tiles until CARTO
// began requiring an API key (late Aug 2026) and stamping "API KEY REQUIRED"
// across them. They now use the same OpenStreetMap tiles as Light, darkened
// by .atlas-dark-tiles in index.css, so there's no key to manage.
function MapTiles() {
  const { T } = useTheme();
  return (
    <TileLayer
      key={T.isDark ? "dark" : "light"}
      url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      attribution="&copy; OpenStreetMap contributors"
      className={T.isDark ? "atlas-dark-tiles" : ""}
    />
  );
}

// Recenters the map whenever the set of visible pins changes (e.g. after a
// search or category filter), instead of leaving the view stuck wherever it
// started.
function FitToPins({ points }) {
  const map = useMap();
  React.useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 11);
    } else {
      map.fitBounds(points.map((p) => [p.lat, p.lng]), { padding: [40, 40] });
    }
  }, [points, map]);
  return null;
}

function FieldsMap({ fields, onOpenField, userLocation }) {
  const { T, display, body, mono, theme } = useTheme();
  const pins = fields.filter((f) => typeof f.lat === "number" && typeof f.lng === "number");
  const center = pins.length
    ? [pins[0].lat, pins[0].lng]
    : userLocation
    ? [userLocation.lat, userLocation.lng] // no pins for this filter, but at least center on where the player actually is
    : [43.3, -84.5]; // last resort only — no pins and no known location

  if (pins.length === 0) {
    return (
      <div className="mx-6 mb-4 h-72 flex items-center justify-center" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
        <p className="text-[12px] text-center px-6" style={{ ...body, color: T.ashFaint }}>
          None of the fields matching your current filter have map coordinates yet.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-6 mb-4 h-72 overflow-hidden" style={{ borderRadius: 6, border: `1px solid ${T.line}` }}>
      <MapContainer center={center} zoom={9} style={{ width: "100%", height: "100%", background: T.void }} zoomControl={false} markerZoomAnimation={false}>
        <MapTiles />
        <FitToPins points={pins} />
        <MarkerClusterGroup chunkedLoading spiderfyOnMaxZoom={false} showCoverageOnHover={false} maxClusterRadius={60}>
          {pins.map((f) => (
            <Marker key={f.id} position={[f.lat, f.lng]} icon={fieldPinIcon} eventHandlers={{ click: () => onOpenField(f) }}>
              <Popup>
                <div style={{ ...body, fontSize: 12, fontWeight: 600 }}>{f.name}<ClaimedBadge claimed={f.ownerId} size={12} /></div>
                <div style={{ ...body, fontSize: 11, color: "#666" }}>{f.city}</div>
              </Popup>
            </Marker>
          ))}
        </MarkerClusterGroup>
      </MapContainer>
    </div>
  );
}

// ── Desktop Explore map (2026-12-27) ──
// Fills its panel and stays put while the player browses: it only refits
// when the set of pins to fit changes, never on hover. The hovered/picked
// field's pin is drawn outside the clusters so it always shows.
const fieldPinActiveIcon = makePinIcon("#1554B8");
function MapFit({ points }) {
  const map = useMap();
  const key = points.map((p) => p.id).sort().join("|");
  useEffect(() => {
    if (points.length === 1) map.setView([points[0].lat, points[0].lng], 10, { animate: false });
    else if (points.length > 1) map.fitBounds(points.map((p) => [p.lat, p.lng]), { padding: [50, 50], maxZoom: 11, animate: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map]);
  return null;
}
function ExploreMap({ fields, fitFields, userLocation, active, onPick }) {
  const { T, body } = useTheme();
  const located = (f) => typeof f.lat === "number" && typeof f.lng === "number";
  const pins = fields.filter(located);
  const fit = fitFields.filter(located);
  const center = userLocation ? [userLocation.lat, userLocation.lng] : pins.length ? [pins[0].lat, pins[0].lng] : [43.3, -84.5];
  return (
    <MapContainer center={center} zoom={7} style={{ width: "100%", height: "100%", background: T.panelAlt }} markerZoomAnimation={false}>
      <MapTiles />
      <MapFit points={fit.length ? fit : pins} />
      <MarkerClusterGroup chunkedLoading spiderfyOnMaxZoom={false} showCoverageOnHover={false} maxClusterRadius={50}>
        {pins.map((f) => (
          <Marker key={f.id} position={[f.lat, f.lng]} icon={fieldPinIcon} title={f.name} eventHandlers={{ click: () => onPick(f) }} />
        ))}
      </MarkerClusterGroup>
      {active && located(active) && <Marker position={[active.lat, active.lng]} icon={fieldPinActiveIcon} zIndexOffset={1000} interactive={false} />}
    </MapContainer>
  );
}

// Normalizes a chrono limits value (a field's or, since 2026-12-13, a Major
// event's) to a list of { label, value }. Reads both the current list shape
// and the older fixed { aeg, sniper, dmr } shape; rows with no value drop.
function chronoList(ch) {
  if (Array.isArray(ch)) return ch.filter((item) => item?.value);
  if (ch && typeof ch === "object") {
    return [
      { label: "AEG", value: ch.aeg },
      { label: "Sniper", value: ch.sniper },
      { label: "DMR", value: ch.dmr },
    ].filter((item) => item.value);
  }
  return [];
}

function ChronoGrid({ items }) {
  const { T, body, mono } = useTheme();
  return (
    <div className="grid grid-cols-2 gap-3 text-[12px]" style={{ ...body, color: T.ashDim }}>
      {items.map((ch, i) => (
        <div key={`${ch.label}-${i}`}>
          <div style={{ color: T.ashFaint }}>{ch.label || "Limit"}</div>
          <div style={{ ...mono, color: T.ash }}>{ch.value}</div>
        </div>
      ))}
    </div>
  );
}

// Shared location card used on both Field Detail and Event Detail. An event
// can carry its own venueName/address/lat/lng, which take priority — this is
// what makes an org-hosted event (like a MilSim West game with no home
// field) show its actual game location instead of nothing, or a field's
// location when that's genuinely what applies.
// DEMO/PLACEHOLDER DATA — not scraped or owner-provided yet. Same content
// shown on both the event page and the field page, since amenities/rules/
// chrono limits are genuinely field-level facts, not per-event ones. Each
// section independently uses real field-owner data when present (field.amenities/
// rules/chrono) and only falls back to demo placeholder content — with an
// explicit "DEMO DATA" tag — where a field hasn't provided that section yet.
// rentalsOnly: an organizer (Major) event has no field, so the amenities /
// rules / chrono cards below (which fall back to DEMO placeholders) don't
// apply — only its add-ons list is shown. A Major's own chrono limits
// (event.chrono) show on the event page itself, above this.
// only: "facts" | "rentals" shows just that half (desktop event page).
function FieldFacts({ field, rentalPick, rentalsOnly = false, only = null }) {
  const { T, display, body, mono } = useTheme();
  const hasRealAmenities = Array.isArray(field?.amenities) && field.amenities.length > 0;
  const hasRealRules = Array.isArray(field?.rules) && field.rules.length > 0;
  // field.chrono may be the current list shape (an array of { label, value }
  // pairs an owner can now add to freely) or the older fixed { aeg, sniper,
  // dmr } shape from before that flexibility existed — normalize to a list
  // here so the rendering below doesn't need to care which shape a given
  // field has.
  const chronoItems = chronoList(field?.chrono);
  const hasRealChrono = chronoItems.length > 0;

  const demoAmenities = ["Pro Shop", "HPA Fill Station", "Rentals Available", "Food & Drinks", "Restrooms"];
  const demoRules = [
    "Full face protection required at all times on the field.",
    "Barrel bags required in all staging areas — barrel plugs are not allowed.",
    "Blind fire and physical contact are not permitted.",
    "Minimum engagement distances enforced per game mode.",
  ];

  return (
    <>
      {!rentalsOnly && only !== "rentals" && (
      <>
      <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
        <div className="flex items-center justify-between mb-2">
          <Eyebrow>Amenities</Eyebrow>
          {!hasRealAmenities && (
            <span className="text-[9px] font-semibold px-1.5 py-0.5" style={{ ...mono, color: T.ashFaint, border: `1px solid ${T.line}`, borderRadius: T.rPill }}>DEMO DATA</span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {(hasRealAmenities ? field.amenities : demoAmenities).map((a) => (
            <span
              key={a}
              className="text-[11px] font-semibold px-3 py-1.5 flex items-center gap-1.5"
              style={{ ...body, background: "rgba(15,122,82,0.12)", color: T.good, borderRadius: 999 }}
            >
              <Check size={12} strokeWidth={3} /> {a}
            </span>
          ))}
        </div>
      </div>

      {youthRulesSummary(readYouthRules(field)) && (
        <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
          <Eyebrow>Age &amp; Safety</Eyebrow>
          <div className="text-[13px]" style={{ ...body, color: T.ash }}>{youthRulesSummary(readYouthRules(field))}</div>
        </div>
      )}

      <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
        <div className="flex items-center justify-between mb-2">
          <Eyebrow>Field Rules</Eyebrow>
          {!hasRealRules && (
            <span className="text-[9px] font-semibold px-1.5 py-0.5" style={{ ...mono, color: T.ashFaint, border: `1px solid ${T.line}`, borderRadius: T.rPill }}>DEMO DATA</span>
          )}
        </div>
        <ul className="text-[12px] leading-relaxed pl-4" style={{ ...body, color: T.ashDim, listStyle: "disc" }}>
          {(hasRealRules ? field.rules : demoRules).map((r) => <li key={r}>{r}</li>)}
        </ul>
      </div>

      <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
        <div className="flex items-center justify-between mb-2">
          <Eyebrow>Chrono Limits</Eyebrow>
          {!hasRealChrono && (
            <span className="text-[9px] font-semibold px-1.5 py-0.5" style={{ ...mono, color: T.ashFaint, border: `1px solid ${T.line}`, borderRadius: T.rPill }}>DEMO DATA</span>
          )}
        </div>
        {hasRealChrono ? (
          <ChronoGrid items={chronoItems} />
        ) : (
        <div className="grid grid-cols-2 gap-3 text-[12px]" style={{ ...body, color: T.ashDim }}>
          <div>
            <div style={{ color: T.ashFaint }}>AEG</div>
            <div style={{ ...mono, color: T.ash }}>400 FPS max (0.20g)</div>
          </div>
          <div>
            <div style={{ color: T.ashFaint }}>Sniper</div>
            <div style={{ ...mono, color: T.ash }}>500 FPS max (0.20g)</div>
          </div>
        </div>
        )}
      </div>

      </>
      )}

      {only !== "facts" && Array.isArray(field?.rentals) && field.rentals.length > 0 && (() => {
        const pickable = new Set((rentalPick?.options || []).map((o) => o.id));
        const canPick = pickable.size > 0;
        return (
          <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <Eyebrow>{rentalsOnly ? (canPick ? "Add-ons (optional)" : "Add-ons") : (canPick ? "Rental Gear (optional)" : "Rental Gear")}</Eyebrow>
            {canPick && (
              <p className="text-[12px] mb-1" style={{ ...body, color: T.ashDim }}>
                Tap any item to add it to your reservation.
              </p>
            )}
            <div className="flex flex-col gap-3 mt-2">
              {field.rentals.map((r) => {
                const offered = !!r.id && pickable.has(r.id);
                const qty = offered ? rentalPick.quantities?.[r.id] || 0 : 0;
                const capInfo = offered ? rentalPick.caps?.[r.id] : null;
                const cap = capInfo ? capInfo.cap : 1;
                const left = capInfo ? capInfo.left : null;
                const soldOut = offered && left === 0 && qty === 0;
                const selectable = offered && !soldOut;
                const picked = qty > 0;
                const stockTotal = Number.isInteger(r.quantity) && r.quantity >= 0 ? r.quantity : null;
                const info = (
                  <>
                    <div className="text-[13px] font-semibold" style={{ ...display, color: T.ash }}>{r.name}</div>
                    <div className="text-[12px]" style={{ ...body, color: T.ashDim }}>{r.includes}</div>
                    {r.availability && (
                      <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>{r.availability}</div>
                    )}
                    {offered && left != null ? (
                      <div className="text-[11px] font-semibold mt-0.5" style={{ ...mono, color: left === 0 ? T.alert : left <= 3 ? T.alert : T.good }}>
                        {left === 0 ? "Sold out" : rentalPick.hideLeft ? "Available" : `${left} left`}
                      </div>
                    ) : !offered && stockTotal != null ? (
                      <div className="text-[11px] mt-0.5" style={{ ...mono, color: T.ashFaint }}>{stockTotal} per event</div>
                    ) : null}
                  </>
                );
                const price = (
                  <div className="text-[13px] font-semibold flex-shrink-0" style={{ ...mono, color: T.accent }}>{r.price}</div>
                );
                if (!selectable) {
                  return (
                    <div key={r.id || r.name} className="flex items-start justify-between gap-3">
                      <div>{info}</div>
                      {price}
                    </div>
                  );
                }
                if (cap > 1) {
                  // Quantity stepper — more than one allowed for this booking.
                  const stepBtn = { width: 30, height: 30, borderRadius: 999, border: `1.5px solid ${T.line}`, color: T.ash, background: T.panel };
                  return (
                    <div
                      key={r.id}
                      className="flex items-start gap-3 p-3 w-full"
                      style={{ background: picked ? T.tintGood : "transparent", borderRadius: T.rCard, border: `1.5px ${picked ? "solid" : "dashed"} ${picked ? T.good : T.line}` }}
                    >
                      <div className="flex-1">{info}</div>
                      <div className="flex flex-col items-end gap-2 flex-shrink-0">
                        {price}
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => rentalPick.onSetQty(r.id, Math.max(0, qty - 1))}
                            disabled={qty === 0}
                            aria-label={`Fewer ${r.name}`}
                            className="flex items-center justify-center text-[16px] font-semibold"
                            style={{ ...stepBtn, opacity: qty === 0 ? 0.35 : 1 }}
                          >
                            −
                          </button>
                          <span className="text-[14px] font-semibold text-center" style={{ ...mono, color: T.ash, minWidth: 18 }}>{qty}</span>
                          <button
                            onClick={() => rentalPick.onSetQty(r.id, Math.min(cap, qty + 1))}
                            disabled={qty >= cap}
                            aria-label={`More ${r.name}`}
                            className="flex items-center justify-center text-[16px] font-semibold"
                            style={{ ...stepBtn, opacity: qty >= cap ? 0.35 : 1 }}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                }
                return (
                  <button
                    key={r.id}
                    onClick={() => rentalPick.onSetQty(r.id, picked ? 0 : 1)}
                    className="flex items-start gap-3 p-3 text-left w-full"
                    style={{ background: picked ? T.tintGood : "transparent", borderRadius: T.rCard, border: `1.5px ${picked ? "solid" : "dashed"} ${picked ? T.good : T.line}` }}
                  >
                    <div className="w-5 h-5 mt-0.5 flex-shrink-0 flex items-center justify-center" style={{ borderRadius: 5, border: `1.5px solid ${picked ? T.good : T.line}`, background: picked ? T.good : "transparent" }}>
                      {picked && <Check size={13} color={T.inverse} strokeWidth={3} />}
                    </div>
                    <div className="flex-1">{info}</div>
                    {price}
                  </button>
                );
              })}
            </div>
            {canPick ? (
              <p className="text-[11px] mt-3" style={{ ...body, color: T.ashFaint }}>
                Selected {rentalsOnly ? "add-ons" : "rentals"} are added to your total and paid together with your ticket at checkout.
              </p>
            ) : !rentalPick ? (
              <p className="text-[11px] mt-3" style={{ ...body, color: T.ashFaint }}>
                You can add rentals when you reserve a spot at one of this field's events.
              </p>
            ) : null}
          </div>
        );
      })()}
    </>
  );
}

function LocationCard({ label, name, claimed, address, lat, lng, phone }) {
  const { T, display, body, mono, theme } = useTheme();
  if (!address) return null;
  const hasCoords = typeof lat === "number" && typeof lng === "number";
  const destination = hasCoords ? `${lat},${lng}` : encodeURIComponent(address);
  const mapsHref = /iPad|iPhone|iPod/.test(navigator.userAgent)
    ? `https://maps.apple.com/?daddr=${destination}`
    : `https://www.google.com/maps/dir/?api=1&destination=${destination}`;

  return (
    <a
      href={mapsHref}
      target="_blank"
      rel="noreferrer"
      className="block overflow-hidden"
      style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}
    >
      <div className="p-4 pb-3">
        <Eyebrow>{label}</Eyebrow>
        {name && (
          <div className="text-[13px] font-medium mb-1" style={{ ...display, color: T.ash }}>{name}<ClaimedBadge claimed={claimed} size={13} /></div>
        )}
        <div className="flex items-center gap-2 text-[12px] mb-1" style={{ ...body, color: T.ashDim }}>
          <MapPin size={13} color={T.ashFaint} /> {address}
        </div>
        {phone && (
          <div className="flex items-center gap-2 text-[12px]" style={{ ...mono, color: T.ashFaint }}>
            <Phone size={12} /> {phone}
          </div>
        )}
      </div>

      {hasCoords ? (
        <div className="h-36 pointer-events-none">
          <MapContainer
            center={[lat, lng]}
            zoom={13}
            style={{ width: "100%", height: "100%" }}
            zoomControl={false}
            dragging={false}
            scrollWheelZoom={false}
            doubleClickZoom={false}
            touchZoom={false}
          >
            <MapTiles />
            <Marker position={[lat, lng]} icon={fieldPinIcon} />
          </MapContainer>
        </div>
      ) : (
        <div className="h-16 flex items-center justify-center border-t" style={{ borderColor: T.line }}>
          <span className="text-[11px] font-semibold flex items-center gap-1.5" style={{ ...display, color: T.accent }}>
            Get Directions <ArrowRight size={13} />
          </span>
        </div>
      )}
    </a>
  );
}

// When the home screen's next-game / check-in card goes away (2026-10-25,
// per Michael): at the event's end time on its last day if one is set,
// otherwise at the end of that day. Field's time zone, same as eventClose.js.
// Deliberately NOT eventCloseMs: that one falls back to start + 8h for
// closing bookings, but a booked player's card should last all day.
function checkInCardEndMs(ev, state) {
  const lastDay = ev?.endDate || ev?.date;
  if (!lastDay) return null;
  const start = parseFirstTime(ev.startTime);
  const end = parseFirstTime(ev.endTime);
  let minutes = 1440;
  if (end != null) minutes = !ev.endDate && start != null && end <= start ? end + 1440 : end;
  return wallClockToUtcMs(lastDay, minutes, timeZoneForState(state));
}

// Player-side "you're checked in" chime + haptic (2026-10-25). One shared
// AudioContext, primed when the player taps Show Check-in QR: iOS only
// allows audio from a context started inside a tap, and the check-in
// itself arrives later from a Firestore listener, not a tap. Not primed
// (e.g. they never opened the QR) = silent; the on-screen flip still shows.
// navigator.vibrate is Android-only — iOS has no web vibration API.
let checkInAudioCtx = null;
function primeCheckInAudio() {
  try {
    if (!checkInAudioCtx) checkInAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (checkInAudioCtx.state === "suspended") checkInAudioCtx.resume();
  } catch (err) {
    // no audio available — visual confirmation still carries it
  }
}
function playCheckedInChime() {
  try {
    const ctx = checkInAudioCtx;
    if (ctx && ctx.state === "running") {
      const tone = (freq, t, dur) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.connect(g);
        g.connect(ctx.destination);
        o.type = "sine";
        o.frequency.value = freq;
        g.gain.setValueAtTime(0.001, t);
        g.gain.exponentialRampToValueAtTime(0.3, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o.start(t);
        o.stop(t + dur);
      };
      tone(660, ctx.currentTime, 0.14);
      tone(990, ctx.currentTime + 0.12, 0.22);
    }
  } catch (err) {
    // ignore
  }
  try {
    if (navigator.vibrate) navigator.vibrate([60, 40, 120]);
  } catch (err) {
    // ignore
  }
}

function formatCheckedInTime(ts) {
  try {
    const d = ts?.toDate ? ts.toDate() : ts instanceof Date ? ts : null;
    return d ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";
  } catch {
    return "";
  }
}

function HomeScreen({
  onOpenEvent, onNavigate, events, eventsLoading, fields, profile, onOpenField, favorites, user, myBookings, onOpenYearInReview, unreadAlerts = 0, onOpenNotifications = null,
  // Team Bookings (2026-11-05): "a ticket is waiting for you" countdown card.
  ticketOffersSlot = null,
  // Filter/view state below is owned by AppShell, not local to this screen
  // — HomeScreen unmounts every time the player drills into a field/event
  // (screen leaves "home") and remounts fresh on the way back, so a local
  // useState here would silently reset every filter/view choice on every
  // drill-down. See AppShell's "Explore filter/view state" block.
  search, setSearch,
  activeCat, setActiveCat,
  viewMode, setViewMode,
  activeTodayOnly, setActiveTodayOnly,
  nearbyOnly, setNearbyOnly,
  userLocation, setUserLocation,
  locationStatus, setLocationStatus,
  selectedState, setSelectedState,
  stateDetectAttempted, setStateDetectAttempted,
  dateFrom, setDateFrom,
  dateTo, setDateTo,
  maxPrice, setMaxPrice,
  radiusMiles, setRadiusMiles,
  sortBy, setSortBy,
}) {
  const { T, display, body, mono, theme } = useTheme();
  const isDesktop = useIsDesktop();
  // Desktop map: open by default when there's room for it beside the list;
  // the player's own choice is remembered on this device.
  const roomyMap = useMedia("(min-width: 1280px)");
  const [mapChoice, setMapChoice] = useState(() => { try { return localStorage.getItem("atlas-desktop-map"); } catch { return null; } });
  const mapOpen = mapChoice ? mapChoice === "on" : roomyMap;
  const toggleMap = (on) => { setMapChoice(on ? "on" : "off"); try { localStorage.setItem("atlas-desktop-map", on ? "on" : "off"); } catch { /* storage blocked */ } };
  const [hoverFieldId, setHoverFieldId] = useState(null);
  const [pickedFieldId, setPickedFieldId] = useState(null);

  // Pull-to-refresh. Fields/events are already live via Firestore listeners
  // — nothing here is genuinely stale — so this is honestly about the
  // gesture itself (the interaction people expect from a feed) rather than
  // fixing real staleness. Still gives real, deliberate visual feedback
  // instead of faking an instant flash.
  const PULL_THRESHOLD = 70;
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const pullStartY = useRef(null);
  const scrollRef = useRef(null);

  const handleTouchStart = (e) => {
    if (scrollRef.current && scrollRef.current.scrollTop <= 0 && !refreshing) {
      pullStartY.current = e.touches[0].clientY;
    } else {
      pullStartY.current = null;
    }
  };
  const handleTouchMove = (e) => {
    if (pullStartY.current === null || refreshing) return;
    const delta = e.touches[0].clientY - pullStartY.current;
    if (delta > 0 && scrollRef.current && scrollRef.current.scrollTop <= 0) {
      setPullDistance(Math.min(delta * 0.5, 100)); // damped, so it doesn't feel like 1:1 dragging
    }
  };
  const handleTouchEnd = async () => {
    if (pullStartY.current === null) return;
    if (pullDistance >= PULL_THRESHOLD) {
      setRefreshing(true);
      setPullDistance(PULL_THRESHOLD);
      await new Promise((r) => setTimeout(r, 600)); // real listeners are already current; this is a deliberate, honest pause, not a fake instant flash
      setRefreshing(false);
    }
    setPullDistance(0);
    pullStartY.current = null;
  };

  // State picker for the Fields view — auto-detects once via reverse
  // geocoding (reusing userLocation if Nearby already granted it, so this
  // doesn't trigger a second permission prompt), then falls back to
  // Michigan if detection fails or the browser has no geolocation at all.
  // A manual pick always overrides the auto-detected one.
  const reverseGeocodeState = async (loc) => {
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${loc.lat}&lon=${loc.lng}`);
      const data = await res.json();
      return data?.address?.state || null;
    } catch {
      return null;
    }
  };

  // Approximate home area for organizers' Audience analytics (2026-12-02):
  // the server rounds it to ~7 miles and keeps only that plus the state.
  // Once per app session; signed-out visitors are never saved.
  const saveHomeArea = (loc, stateName) => {
    if (!user?.uid || !loc) return;
    try {
      if (sessionStorage.getItem("atlasHomeAreaSaved") === user.uid) return;
      sessionStorage.setItem("atlasHomeAreaSaved", user.uid);
    } catch {
      // Private mode etc. — still save; the server skips unchanged areas.
    }
    httpsCallable(firebaseFunctions, "saveHomeArea")({ lat: loc.lat, lng: loc.lng, state: stateName || null }).catch(() => {});
  };

  useEffect(() => {
    if ((viewMode === "map" && !isDesktop) || stateDetectAttempted) return;
    setStateDetectAttempted(true);
    if (userLocation) {
      reverseGeocodeState(userLocation).then((name) => {
        setSelectedState(name && Object.values(US_STATES).includes(name) ? name : "Michigan");
        saveHomeArea(userLocation, name);
      });
    } else if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          setUserLocation(loc); // shared with Nearby — no reason to ask twice
          reverseGeocodeState(loc).then((name) => {
            setSelectedState(name && Object.values(US_STATES).includes(name) ? name : "Michigan");
            saveHomeArea(loc, name);
          });
        },
        () => setSelectedState("Michigan"),
        { timeout: 8000 }
      );
    } else {
      setSelectedState("Michigan");
    }
  }, [viewMode, stateDetectAttempted, userLocation, isDesktop]);

  const today = localDateStr();
  const isLiveToday = (ev) => ev.date <= today && (ev.endDate || ev.date) >= today;

  // The player's real next game — their soonest real booking that hasn't
  // ended yet. Booking exists now, so this uses that as the actual "I'm
  // going" signal instead of favorites — a merely-favorited event was
  // never actually booked, and the check-in scanner would correctly
  // reject a QR code generated for one, since there's no real booking to
  // check in against.
  // Re-checked every minute so the card leaves on its own at the event's
  // end time (checkInCardEndMs) without a reload.
  const [cardNow, setCardNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setCardNow(Date.now()), 60000);
    return () => clearInterval(id);
  }, []);
  const nextGame = findNextGame(events, myBookings, fields, cardNow);
  const nextGameIsToday = nextGame ? isLiveToday(nextGame) : false;

  const [showCheckIn, setShowCheckIn] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState(null);
  // Live, not a one-time fetch — this is what makes instant confirmation
  // possible at all. The player is actively looking at this exact screen
  // at the moment they're scanned (they're holding the QR code up right
  // now), so a real-time listener catches the change the instant it
  // happens — no push notifications needed, no reload, nothing to poll.
  const { booking: nextGameBooking } = useMyBooking(user?.uid, nextGame?.id);
  // Backup for when the QR won't scan (bookingCodes, own-only read).
  const nextGameCode = useBookingCode(nextGameBooking ? user?.uid : null, nextGame?.id);
  // Chime + haptic only on a live false -> true flip for the same event
  // while this screen is open — never on first load of an already
  // checked-in booking, never when reopening the app later.
  const lastCheckInSeen = useRef(null); // { eventId, checkedIn }
  useEffect(() => {
    if (!nextGame || !nextGameBooking) {
      lastCheckInSeen.current = null;
      return;
    }
    const now = !!nextGameBooking.checkedIn;
    const prev = lastCheckInSeen.current;
    if (prev && prev.eventId === nextGame.id && prev.checkedIn === false && now) playCheckedInChime();
    lastCheckInSeen.current = { eventId: nextGame.id, checkedIn: now };
  }, [nextGame?.id, nextGameBooking?.checkedIn]);

  const handleCheckIn = async () => {
    if (!nextGame || !user) return;
    primeCheckInAudio(); // inside the tap, so the later check-in chime can play on iOS
    // Minimal payload by design — just enough for a future field-owner
    // scanner to look up the event and player in Firestore. No callsign,
    // email, or other personal info gets embedded in a scannable code.
    const payload = `atlas:checkin:${nextGame.id}:${user.uid}`;
    const dataUrl = await QRCode.toDataURL(payload, {
      width: 280,
      // 4 modules is the actual QR code standard's minimum quiet zone
      // (ISO/IEC 18004) — 1 was well under that, which genuinely does
      // slow down real-world scanning, since the scanning algorithm needs
      // that clear border to isolate the code from its surroundings.
      margin: 4,
      color: { dark: "#002C48", light: "#FFFFFF" } /* fixed — always scannable regardless of theme */, // standard dark-on-white — most reliably scannable, and correct for the light theme (this was inverted, a leftover from before the palette flip)
    });
    setQrDataUrl(dataUrl);
    setShowCheckIn(true);
  };

  const fieldDistance = (field) => {
    if (!userLocation || !field || typeof field.lat !== "number" || typeof field.lng !== "number") return null;
    return distanceMiles(userLocation.lat, userLocation.lng, field.lat, field.lng);
  };

  // Distance for an EVENT. A field event uses its field's coordinates; an Atlas
  // Major carries its own lat/lng only when the organizer prefilled the venue
  // from an Atlas field (otherwise null = distance unknown).
  const eventDistance = (ev) => fieldDistance(ev.isMajor ? ev : fields.find((f) => f.id === ev.fieldId));

  const handleNearbyToggle = () => {
    if (nearbyOnly) {
      setNearbyOnly(false);
      return;
    }
    if (userLocation) {
      setNearbyOnly(true);
      return;
    }
    if (!navigator.geolocation) {
      setLocationStatus("error");
      return;
    }
    setLocationStatus("loading");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocationStatus("idle");
        setNearbyOnly(true);
      },
      () => setLocationStatus("error"),
      { timeout: 10000 }
    );
  };

  // Advanced filters (behind the sliders icon). dateFrom/dateTo/maxPrice/
  // radiusMiles/sortBy are lifted to AppShell (see HomeScreen's props
  // above); showFilters is just this panel's own open/closed UI state,
  // which is fine to reset on every visit.
  const [showFilters, setShowFilters] = useState(false);
  const advancedFiltersActive = dateFrom || dateTo || maxPrice !== null || radiusMiles !== NEARBY_RADIUS_MILES || sortBy !== "date";
  const clearAdvancedFilters = () => {
    setDateFrom("");
    setDateTo("");
    setMaxPrice(null);
    setRadiusMiles(NEARBY_RADIUS_MILES);
    setSortBy("date");
  };
  const eventPassesAdvanced = (ev) => {
    if (dateFrom && (ev.endDate || ev.date) < dateFrom) return false;
    if (dateTo && ev.date > dateTo) return false;
    if (maxPrice !== null) {
      const p = listedPriceNumber(ev, eventStateFor(ev, fields.find((f) => f.id === ev.fieldId)));
      if (p !== null && p > maxPrice) return false;
    }
    return true;
  };

  const cats = [
    { key: "Featured", icon: Star },
    { key: "Open Play", icon: TreePine, type: "OUTDOOR", fieldProp: "outdoor" },
    { key: "MilSim", icon: ChevronsUp, type: "MILSIM" },
    { key: "Indoor", icon: Home, type: "INDOOR", fieldProp: "indoor" },
    { key: "Speedsoft", icon: Zap, type: "SPEEDSOFT" },
    { key: "Tournament", icon: Trophy, type: "TOURNAMENT" },
    { key: "Major", icon: Flag, type: "MAJOR" },
  ];

  let filteredEvents = events.filter((ev) => {
    // Base rule for the whole feed, independent of any toggle: something
    // that's already over never belongs on a discovery page. Multi-day
    // events stay visible through their endDate, not just their start.
    if ((ev.endDate || ev.date) < today) return false;
    if (ev.canceled) return false; // canceled events stay real data (existing bookings/favorites still reference them), just not browsable as if they were still happening
    const cat = cats.find((c) => c.key === activeCat);
    if (cat?.type && ev.type !== cat.type) return false;
    if (activeTodayOnly && !isLiveToday(ev)) return false;
    if (!eventPassesAdvanced(ev)) return false;
    if (nearbyOnly) {
      const dist = eventDistance(ev);
      // A Major with no coordinates is exempt: unknown distance must not mean
      // filtered out. With coordinates it's filtered like any other event.
      if (!(ev.isMajor && dist === null) && (dist === null || dist > radiusMiles)) return false;
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      const haystack = `${ev.title ?? ""} ${ev.fieldName ?? ""} ${ev.venueCity ?? ""}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    if (selectedState) {
      const evField = fields.find((f) => f.id === ev.fieldId);
      if (eventStateName(ev, evField) !== selectedState) return false;
    }
    return true;
  });

  if (sortBy === "distance" && userLocation) {
    filteredEvents = [...filteredEvents].sort(
      (a, b) => (eventDistance(a) ?? Infinity) - (eventDistance(b) ?? Infinity)
    );
  } else if (sortBy === "price") {
    filteredEvents = [...filteredEvents].sort(
      (a, b) => (listedPriceNumber(a, eventStateFor(a, fields.find((f) => f.id === a.fieldId))) ?? Infinity) - (listedPriceNumber(b, eventStateFor(b, fields.find((f) => f.id === b.fieldId))) ?? Infinity)
    );
  } else if (nearbyOnly) {
    // No explicit sort chosen, but Nearby is on — nearest-first is still the
    // more useful default than insertion order.
    filteredEvents = [...filteredEvents].sort(
      (a, b) => (eventDistance(a) ?? Infinity) - (eventDistance(b) ?? Infinity)
    );
  } else {
    filteredEvents = [...filteredEvents].sort((a, b) => a.date.localeCompare(b.date));
  }

  // Deliberately independent of the feed's search/category/state filters --
  // it's a curated shelf (and later a paid placement), so it shouldn't
  // reshuffle or vanish as the player filters the list below it.
  const spotlightEvents = useMemo(() => rankSpotlightEvents(events, today), [events, today]);

  // Every field, filtered by the same criteria as the events feed — this is
  // what makes a field with zero scheduled events still show up here, in
  // the Fields list and on the Map, instead of only being reachable through
  // an event that happens to link to it.
  const fieldPasses = (f, ignoreState = viewMode === "map" && !isDesktop) => {
      // A relocated field has no location worth showing — its old address
      // is defunct, and surfacing it here would send someone toward a
      // place that no longer runs games. It's still reachable directly
      // (e.g. from a favorite or old link) where the relocation notice
      // and redirect to its new home actually shows.
      // "closed" (confirmed shut down / sold, per a 2026-09-08 pass) and
      // "no-airsoft" (an operating business that just doesn't run airsoft,
      // e.g. a paintball-only field) get the same treatment — nothing
      // bookable to send a player toward either way.
      // "delisted" (2026-11-16): a field Atlas has chosen not to promote.
      // Its record stays in Firestore; only its page is reachable, and that
      // page shows the delisted notice instead of the field's details.
      if (["relocated", "closed", "no-airsoft", "delisted"].includes(f.status)) return false;
      const cat = cats.find((c) => c.key === activeCat);
      if (cat?.fieldProp && !(f.indoorOutdoor || "").toLowerCase().includes(cat.fieldProp)) return false;
      // Upcoming events only (item 4, 2026-12-06): past events are no longer
      // all loaded, so a field's category comes from what's still ahead.
      if (cat?.type && !cat.fieldProp && !events.some((ev) => ev.fieldId === f.id && ev.type === cat.type && (ev.endDate || ev.date) >= today)) return false;
      if (activeTodayOnly && !events.some((ev) => ev.fieldId === f.id && isLiveToday(ev))) return false;
      if ((dateFrom || dateTo || maxPrice !== null) && !events.some((ev) => ev.fieldId === f.id && eventPassesAdvanced(ev))) return false;
      if (nearbyOnly) {
        const dist = fieldDistance(f);
        if (dist === null || dist > radiusMiles) return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        if (!`${f.name} ${f.city || ""}`.toLowerCase().includes(q)) return false;
      }
      // The state filter only applies to the list view — the Map tab always
      // shows every matching pin nationwide, regardless of which state is
      // selected in the (hidden-while-on-map) dropdown. Every other filter
      // above (category, search, nearby, date/price) still applies to the
      // map exactly as before.
      if (!ignoreState && selectedState && stateNameFromCity(f.city) !== selectedState) return false;
      return true;
  };
  const filteredFields = fields
    .filter((f) => fieldPasses(f))
    .sort((a, b) =>
      nearbyOnly ? (fieldDistance(a) ?? Infinity) - (fieldDistance(b) ?? Infinity) : a.name.localeCompare(b.name)
    );

  const hPull = (
    <>
      <div
        className="flex items-center justify-center overflow-hidden"
        style={{ height: pullDistance, transition: refreshing ? "none" : "height 200ms ease-out" }}
      >
        <RefreshCw size={18} color={T.ashDim} className={refreshing ? "ptr-spin" : ""} style={{ transform: refreshing ? "none" : `rotate(${pullDistance * 3}deg)` }} />
      </div>
    </>
  );
  const hGreeting = (
    <>
      <div className="px-6 pt-2 pb-4 flex items-center justify-between">
        <div>
          <div className="text-[12px]" style={{ ...body, color: T.ashDim }}>{timeBasedGreeting()},</div>
          <div className="text-[20px] font-semibold" style={{ ...display, color: T.ash }}>{profile?.callsign || "Player"}</div>
        </div>
        <div className="flex items-center gap-3">
        {onOpenNotifications && (
          <button onClick={onOpenNotifications} aria-label={unreadAlerts > 0 ? `Alerts, ${unreadAlerts} new` : "Alerts"} className="relative w-10 h-10 flex items-center justify-center transition-transform duration-100 active:scale-90" style={{ background: T.panel, border: `1px solid ${T.line}`, borderRadius: 999 }}>
            <Bell size={18} color={T.ash} />
            {unreadAlerts > 0 && (
              <span className="absolute flex items-center justify-center text-[10px] font-bold" style={{ top: -3, right: -3, minWidth: 18, height: 18, padding: "0 5px", borderRadius: 999, background: T.alert, color: T.inverse }}>{unreadAlerts > 9 ? "9+" : unreadAlerts}</span>
            )}
          </button>
        )}
        <button onClick={() => onNavigate("profile")}>
          {profile?.avatarUrl ? (
            <div
              className="w-10 h-10"
              style={{ backgroundImage: `url("${profile.avatarUrl}")`, backgroundSize: "cover", backgroundPosition: "center", borderRadius: 4, border: `1px solid ${T.line}` }}
            />
          ) : (
            <div
              className="w-10 h-10 flex items-center justify-center text-[14px] font-semibold"
              style={{ ...display, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }}
            >
              {(profile?.callsign || "?").charAt(0).toUpperCase()}
            </div>
          )}
        </button>
        </div>
      </div>
    </>
  );
  const hYir = (
    <>
      {isReviewWindow() && hasYearInReview(myBookings) && (
        <button
          onClick={onOpenYearInReview}
          className="mx-6 mb-4 p-4 flex items-center gap-3 text-left transition-transform duration-100 active:scale-[0.98]"
          style={{ width: "calc(100% - 48px)", background: "linear-gradient(135deg, #1554B8, #0B2E5C)", borderRadius: T.rCard, boxShadow: T.shadowMd }}
        >
          <div className="flex-1">
            <div className="text-[13px] font-semibold" style={{ ...display, color: "#FFFFFF" }}>Your {reviewYear()} Year in Review is ready</div>
            <div className="text-[11px]" style={{ ...body, color: "rgba(255,255,255,0.75)" }}>See what you got into this year — tap to open.</div>
          </div>
          <ChevronRight size={16} color="#FFFFFF" />
        </button>
      )}
    </>
  );
  const hNext = (
    <>
      {nextGame ? (
        <div
          className="mx-6 p-4 mb-4"
          style={{
            // Per-look tokens (theme.js) — Light/Dark values are exactly
            // what this card drew before; skins add a texture + scrim.
            background: T.heroBg,
            borderRadius: T.rHero,
            boxShadow: T.shadowLg,
            border: T.heroBorder,
            position: "relative",
            overflow: "hidden",
            // Own stacking context, so the texture (z -1) sits under the
            // card's text instead of over it.
            zIndex: 0,
          }}
        >
          {T.texture && <SkinTexture T={T} width={360} height={220} seedOffset={7} style={{ zIndex: -1 }} />}
          {T.heroScrim && <div aria-hidden="true" style={{ position: "absolute", inset: 0, background: T.heroScrim, zIndex: -1, pointerEvents: "none" }} />}
          <div style={{ position: "absolute", top: -30, right: -30, width: 110, height: 110, borderRadius: "50%", background: T.heroGlow }} />
          {T.heroMotif === "radar" && (
            // Night Ops radar motif — dark mode only, matches the concept
            // artboard's hero card. Purely decorative, pointer-events off.
            <svg width="180" height="180" viewBox="0 0 180 180" style={{ position: "absolute", right: -50, top: -30, opacity: 0.4, pointerEvents: "none" }}>
              <circle cx="90" cy="90" r="82" stroke={T.motifColor} strokeWidth="1" strokeDasharray="2 6" fill="none" opacity="0.5" />
              <circle cx="90" cy="90" r="54" stroke={T.motifColor} strokeWidth="1" strokeDasharray="2 6" fill="none" opacity="0.4" />
              <circle cx="90" cy="90" r="26" stroke={T.motifColor} strokeWidth="1" fill="none" opacity="0.3" />
            </svg>
          )}
          <div className="flex items-center justify-between mb-3">
            {nextGameIsToday ? <Tag tone="good">LIVE EVENT</Tag> : <Tag tone="live">UPCOMING EVENT</Tag>}
            {nextGameIsToday && (
              nextGameBooking?.checkedIn ? (
                <span className="text-[11px] font-medium flex items-center gap-1" style={{ ...body, color: T.good }}>
                  <span style={{ width: 6, height: 6, borderRadius: "50%", background: T.good, display: "inline-block" }} /> Checked in
                </span>
              ) : (
                <span className="text-[11px] font-medium flex items-center gap-1" style={{ ...body, color: T.ashDim }}>
                  <span style={{ width: 6, height: 6, borderRadius: "50%", border: `1.5px solid ${T.ashDim}`, display: "inline-block" }} /> Not checked in yet
                </span>
              )
            )}
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="font-semibold text-[17px]" style={{ ...display, color: T.ash }}>{nextGame.title}</div>
            {nextGame.checkInPatch?.imageUrl && (
              <img
                src={nextGame.checkInPatch.imageUrl}
                alt={nextGame.checkInPatch.name}
                title={`Check-in reward: ${nextGame.checkInPatch.name}`}
                className="w-8 h-8 flex-shrink-0"
                style={{ objectFit: "cover", borderRadius: 999, background: T.panelAlt, border: `1px solid ${T.line}` }}
              />
            )}
          </div>
          <div className="text-[12px] mb-4" style={{ ...body, color: T.ashDim }}>
            {nextGame.fieldName}<ClaimedBadge fieldId={nextGame.fieldId} size={12} /> — {formatDate(nextGame.date, nextGame.endDate)}{nextGame.startTime ? ` · ${formatTimeStr(nextGame.startTime)}` : ""}
          </div>

          {nextGameIsToday ? (
            nextGameBooking?.checkedIn ? (
              // Checked first, independent of showCheckIn — that's just
              // local UI state for revealing the QR code, and resets to
              // false on every refresh. Gating this behind it was the
              // actual bug: after a refresh, a genuinely checked-in player
              // would still see "Check In Now" again, since the real
              // checked-in status was never even being looked at.
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 flex items-center justify-center" style={{ background: T.good, borderRadius: 999 }}>
                    <Check size={14} color={T.inverse} strokeWidth={3} />
                  </div>
                  <span className="text-[12px] font-semibold" style={{ ...display, color: T.good }}>
                    Checked in{formatCheckedInTime(nextGameBooking.checkedInAt) ? ` · ${formatCheckedInTime(nextGameBooking.checkedInAt)}` : ""}
                  </span>
                </div>
              </div>
            ) : showCheckIn ? (
              <div className="flex flex-col items-center pt-1">
                <div className="text-[14px] font-semibold text-center mb-2" style={{ ...display, color: T.ash }}>Get this scanned at the field</div>
                {qrDataUrl && <img src={qrDataUrl} alt="Check-in QR code" className="mb-2" style={{ width: 160, height: 160, borderRadius: 4 }} />}
                <p className="text-[11px] text-center mb-2" style={{ ...body, color: T.ashDim }}>
                  You're not checked in until field staff scan this code.{nextGameCode ? " If their scanner won't read it, give them the code below." : ""}
                </p>
                {nextGameCode && (
                  <div className="text-center mb-2">
                    <div className="text-[9px] font-semibold uppercase" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.08em" }}>Check-in code</div>
                    <div className="text-[18px] font-semibold" style={{ ...mono, color: T.ash, letterSpacing: "0.1em" }}>{formatBookingCode(nextGameCode)}</div>
                  </div>
                )}
                <button onClick={() => setShowCheckIn(false)} className="text-[11px] font-medium" style={{ ...body, color: T.accent }}>
                  Hide
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <span className="text-[11px]" style={{ ...body, color: T.ashFaint }}>Staff scan checks you in</span>
                <button
                  onClick={handleCheckIn}
                  className="px-4 py-2 text-[11px] font-semibold transition-transform duration-100 active:scale-95"
                  style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd }}
                >
                  Show Check-in QR
                </button>
              </div>
            )
          ) : (
            <button
              onClick={() => onOpenEvent(nextGame)}
              className="w-full py-2.5 text-[12px] font-semibold"
              style={{ ...body, border: `1px solid ${T.line}`, color: T.ash, borderRadius: T.rPill }}
            >
              View Details
            </button>
          )}
          <ScheduleCardLink ev={nextGame} isToday={nextGameIsToday} />
        </div>
      ) : (
        <div className="mx-6 p-4 mb-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
          <div className="text-[13px] font-semibold mb-1" style={{ ...display, color: T.ash }}>No upcoming games reserved</div>
          <p className="text-[12px]" style={{ ...body, color: T.ashDim }}>
            Reserve a spot at an event and it'll show up here as your next game.
          </p>
        </div>
      )}
    </>
  );
  const hSearch = (
    <>
      <div className="mx-6 mb-4 flex items-center gap-2 px-4 py-3" style={{ background: T.panel, borderRadius: T.rPill, boxShadow: T.shadowMd }}>
        <Search size={16} color={T.ashFaint} />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Where would you like to pew?"
          className="flex-1 text-[13px] bg-transparent outline-none"
          style={{ ...body, color: T.ash }}
        />
        <button onClick={() => setShowFilters(!showFilters)} className="relative flex items-center justify-center flex-shrink-0" style={{ width: 26, height: 26, borderRadius: T.rPill, background: T.tint }}>
          <SlidersHorizontal size={14} color={advancedFiltersActive ? T.accent : T.ashDim} />
          {advancedFiltersActive && (
            <span style={{ position: "absolute", top: -2, right: -2, width: 6, height: 6, borderRadius: "50%", background: T.accent }} />
          )}
        </button>
      </div>
    </>
  );
  const hFilters = (
    <>
      {showFilters && (
        <div className="mx-6 mb-4 p-4 flex flex-col gap-4 overflow-hidden" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
          <div>
            <div className="text-[11px] font-semibold uppercase mb-2" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Date Range</div>
            <div className="flex flex-col gap-2 lg:flex-row lg:[&>div]:flex-1">
              <div>
                <label className="text-[10px] block mb-1" style={{ ...body, color: T.ashFaint }}>Start Date</label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] bg-transparent outline-none"
                  // iOS Safari lays out a native date control's segments
                  // using its own intrinsic sizing that can beat a plain
                  // width:100%, regardless of box-sizing/min-width —
                  // appearance:none is what actually makes it respect the
                  // box (same fix as the owner app's event editor). That
                  // native appearance also enforces a touch-friendly
                  // minimum height, so an explicit height compensates.
                  style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash, colorScheme: T.isDark ? "dark" : "light", boxSizing: "border-box", minWidth: 0, maxWidth: "100%", display: "block", WebkitAppearance: "none", appearance: "none", height: "48px" }}
                />
              </div>
              <div>
                <label className="text-[10px] block mb-1" style={{ ...body, color: T.ashFaint }}>End Date</label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full px-3 py-2 text-[13px] bg-transparent outline-none"
                  style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash, colorScheme: T.isDark ? "dark" : "light", boxSizing: "border-box", minWidth: 0, maxWidth: "100%", display: "block", WebkitAppearance: "none", appearance: "none", height: "48px" }}
                />
              </div>
            </div>
          </div>

          <div>
            <div className="text-[11px] font-semibold uppercase mb-2" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Max Price</div>
            <div className="flex gap-2 flex-wrap">
              {[
                { label: "Any", value: null },
                { label: "Under $25", value: 25 },
                { label: "Under $50", value: 50 },
                { label: "Under $100", value: 100 },
              ].map((opt) => (
                <button
                  key={opt.label}
                  onClick={() => setMaxPrice(opt.value)}
                  className="px-3 py-1.5 text-[12px] font-medium"
                  style={{
                    ...body,
                    border: `1px solid ${maxPrice === opt.value ? T.accent : T.line}`,
                    background: maxPrice === opt.value ? T.accent : "transparent",
                    color: maxPrice === opt.value ? T.inverse : T.ashDim,
                    borderRadius: T.rPill,
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-semibold uppercase mb-2" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Sort By</div>
            <div className="flex gap-2 flex-wrap">
              {[
                { key: "date", label: "Soonest" },
                { key: "price", label: "Price" },
              ].map((opt) => (
                <button
                  key={opt.key}
                  onClick={() => !opt.disabled && setSortBy(opt.key)}
                  disabled={opt.disabled}
                  className="px-3 py-1.5 text-[12px] font-medium"
                  style={{
                    ...body,
                    border: `1px solid ${sortBy === opt.key ? T.accent : T.line}`,
                    background: sortBy === opt.key ? T.accent : "transparent",
                    color: opt.disabled ? T.ashFaint : sortBy === opt.key ? T.inverse : T.ashDim,
                    borderRadius: T.rPill,
                    opacity: opt.disabled ? 0.5 : 1,
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {advancedFiltersActive && (
            <button onClick={clearAdvancedFilters} className="text-[12px] font-medium text-center" style={{ ...body, color: T.alert }}>
              Clear all filters
            </button>
          )}

          <div className="flex gap-2 pt-1">
            <button
              onClick={() => setShowFilters(false)}
              className="flex-1 py-2.5 text-[13px] font-medium"
              style={{ ...body, border: `1px solid ${T.line}`, color: T.ash, borderRadius: T.rPill }}
            >
              Close
            </button>
            <button
              onClick={() => setShowFilters(false)}
              className="flex-1 py-2.5 text-[13px] font-semibold"
              style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd }}
            >
              Run Search
            </button>
          </div>
        </div>
      )}
    </>
  );
  const hLocErr = (
    <>
      {locationStatus === "error" && (
        <div className="mx-6 mb-4 px-3 py-2" style={{ background: "rgba(240,85,74,0.1)", border: `1px solid ${T.alert}`, borderRadius: 4 }}>
          <p className="text-[11px]" style={{ ...body, color: T.ashDim }}>
            Couldn't get your location — check that location access is allowed for this site in your browser settings.
          </p>
        </div>
      )}
    </>
  );
  const hCats = (
    <>
      <div className="flex gap-2 px-6 mb-5 overflow-x-auto">
        {cats.map((cat) => {
          const Icon = cat.icon;
          const active = activeCat === cat.key;
          return (
            <button
              key={cat.key}
              onClick={() => setActiveCat(cat.key)}
              className="flex items-center gap-1.5 flex-shrink-0 px-3.5 py-2.5 transition-transform duration-100 active:scale-95"
              style={{ background: active ? T.cta : T.panel, borderRadius: T.rPill, boxShadow: active ? "0 3px 10px -3px rgba(0,44,72,0.35)" : T.shadowSm }}
            >
              <Icon size={15} color={active ? T.inverse : T.ashDim} strokeWidth={1.9} />
              <span className="text-[12px] font-medium" style={{ ...body, color: active ? T.inverse : T.ashDim }}>{cat.key}</span>
            </button>
          );
        })}
      </div>
    </>
  );
  // ── Desktop (2026-12-27): list beside an always-on map ──
  if (isDesktop) {
    const showFields = viewMode === "fields";
    const mapFields = fields.filter((f) => fieldPasses(f, true));
    const fitFields = selectedState ? mapFields.filter((f) => stateNameFromCity(f.city) === selectedState) : [];
    const activeMapField = fields.find((f) => f.id === (hoverFieldId || pickedFieldId)) || null;
    const fieldNext = (f) => events.filter((e) => e.fieldId === f.id && !e.canceled && (e.endDate || e.date) >= today).sort((x, y) => x.date.localeCompare(y.date))[0];
    const pill = (on) => ({ ...body, height: 44, borderRadius: T.rPill, border: on ? "1px solid transparent" : `1px solid ${T.line}`, background: on ? T.alert : T.panel, color: on ? T.inverse : T.ash });
    return (
      <div className="h-full flex" style={{ backgroundColor: T.void }}>
        <div ref={scrollRef} className="flex-1 min-w-0 h-full overflow-y-auto">
          <div className="px-7 pt-6 pb-8" style={{ position: "relative", zIndex: 0 }}>
            <SkinHeaderBand T={T} />
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 mb-4">
              <h1 className="text-[28px] font-semibold" style={{ ...display, color: T.ash, letterSpacing: "-0.02em" }}>Explore</h1>
              <label className="flex items-center gap-2.5 px-5" style={{ flex: "1 1 240px", height: 48, background: T.panel, borderRadius: T.rPill, boxShadow: T.shadowMd }}>
                <Search size={17} color={T.ashDim} />
                <span className="sr-only">Search events and fields</span>
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Where would you like to pew?" className="flex-1 min-w-0 text-[14px] bg-transparent outline-none" style={{ ...body, color: T.ash }} />
              </label>
              <div className="flex" role="group" aria-label="Show" style={{ background: T.panelAlt, borderRadius: T.rPill, padding: 3 }}>
                {[["list", "Events"], ["fields", "Fields"]].map(([key, label]) => {
                  const on = showFields === (key === "fields");
                  return <button key={key} aria-pressed={on} onClick={() => setViewMode(key)} className="px-5 text-[13px] font-semibold" style={{ ...body, height: 42, background: on ? T.cta : "transparent", color: on ? T.inverse : T.ashDim, borderRadius: T.rPill }}>{label}</button>;
                })}
              </div>
              {!mapOpen && <button onClick={() => toggleMap(true)} className="px-4 text-[13px] font-semibold flex items-center gap-2" style={pill(false)}><MapPin size={15} /> Show map</button>}
            </div>
            <div className="flex flex-wrap gap-2 mb-5">
              {cats.map((cat) => {
                const Icon = cat.icon;
                const on = activeCat === cat.key;
                return (
                  <button key={cat.key} aria-pressed={on} onClick={() => setActiveCat(cat.key)} className="flex items-center gap-1 px-2.5 text-[13px] font-medium" style={{ ...body, height: 44, background: on ? T.cta : T.panel, color: on ? T.inverse : T.ashDim, borderRadius: T.rPill, boxShadow: T.shadowSm }}>
                    <Icon size={14} strokeWidth={1.9} /> {cat.key}
                  </button>
                );
              })}
            </div>
            <div className="-mx-6">
              {ticketOffersSlot}
              {/* Game day only: the check-in card, so its QR is never out of
                  reach on a big tablet. Other days it's in the side rail. */}
              {nextGame && nextGameIsToday && hNext}
              {hLocErr}
            </div>
            {!showFields && !eventsLoading && <DeskSpotlight events={spotlightEvents} fields={fields} onOpenEvent={onOpenEvent} />}
            <div className="flex flex-wrap items-center gap-2 mb-4">
              <h2 className="text-[18px] font-semibold flex-1" style={{ ...display, color: T.ash, minWidth: 130 }}>{showFields ? "All Fields" : "Events Feed"}</h2>
              <button aria-pressed={activeTodayOnly} onClick={() => setActiveTodayOnly(!activeTodayOnly)} className="px-4 text-[13px] font-semibold" style={pill(activeTodayOnly)}>Active Today</button>
              <select aria-label="State" value={selectedState || ""} onChange={(e) => setSelectedState(e.target.value)} className="px-4 text-[13px] font-medium outline-none" style={{ ...pill(false), colorScheme: T.isDark ? "dark" : "light" }}>
                {!selectedState && <option value="">Detecting…</option>}
                {Object.values(US_STATES).sort().map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
              <button aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)} className="px-4 text-[13px] font-semibold flex items-center gap-2" style={{ ...pill(false), color: advancedFiltersActive ? T.accent : T.ash }}><SlidersHorizontal size={15} /> Filters{advancedFiltersActive ? " on" : ""}</button>
            </div>
            <div className="-mx-6">{hFilters}</div>
            {showFields ? (
              filteredFields.length === 0 ? (
                <div className="text-[13px] py-10 text-center" style={{ ...body, color: T.ashFaint }}>
                  {selectedState && !search.trim() && activeCat === "Featured" ? `No fields loaded for ${selectedState} yet.` : `No fields match "${search || activeCat}".`}
                </div>
              ) : (
                <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))" }}>
                  {filteredFields.map((f) => (
                    <button key={f.id} onClick={() => onOpenField(f)} onMouseEnter={() => setHoverFieldId(f.id)} onMouseLeave={() => setHoverFieldId(null)} onFocus={() => setHoverFieldId(f.id)} onBlur={() => setHoverFieldId(null)}
                      className="p-3 flex items-center gap-3 text-left" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: hoverFieldId === f.id ? `0 0 0 2px ${T.accent}` : T.shadowMd }}>
                      <div className="w-16 h-16 flex-shrink-0" style={{ ...heroStyle(f.imageUrl, f.id), borderRadius: 10 }} />
                      <div className="flex-1 min-w-0">
                        <div className="text-[15px] font-semibold" style={{ ...display, color: T.ash }}>{f.name}<ClaimedBadge claimed={f.ownerId} size={14} /></div>
                        <div className="text-[12px]" style={{ ...body, color: T.ashDim }}>{f.city}</div>
                      </div>
                      <ChevronRight size={16} color={T.ashFaint} />
                    </button>
                  ))}
                </div>
              )
            ) : eventsLoading ? (
              <div className="text-[13px] py-10 text-center" style={{ ...body, color: T.ashFaint }}>Loading events…</div>
            ) : filteredEvents.length === 0 ? (
              <div className="text-[13px] py-10 text-center" style={{ ...body, color: T.ashFaint }}>
                {selectedState && !search.trim() && activeCat === "Featured" ? `No upcoming events in ${selectedState} yet. Pick another state, or check the map.` : `No events match "${search || activeCat}".`}
              </div>
            ) : (
              <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(270px, 1fr))" }}>
                {filteredEvents.map((ev) => {
                  const pinId = ev.fieldId || ev.venueFieldId || null;
                  return (
                    <div key={ev.id} onMouseEnter={() => setHoverFieldId(pinId)} onMouseLeave={() => setHoverFieldId(null)} onFocus={() => setHoverFieldId(pinId)} onBlur={() => setHoverFieldId(null)} className="desk-event-card" style={{ borderRadius: T.rHero, "--hl": T.accent }}>
                      <EventCard
                        ev={ev}
                        fallbackImageUrl={fields.find((f) => f.id === ev.fieldId)?.imageUrl}
                        distanceMi={nearbyOnly ? eventDistance(ev) ?? undefined : undefined}
                        claimed={!!fields.find((f) => f.id === ev.fieldId)?.ownerId}
                        priceState={eventStateFor(ev, fields.find((f) => f.id === ev.fieldId))}
                        onClick={() => onOpenEvent(ev)}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
        {mapOpen && (
          <section aria-label="Map of fields" className="flex-shrink-0 h-full relative" style={{ width: "clamp(300px, 34%, 620px)", borderLeft: `1px solid ${T.line}`, zIndex: 0 }}>
            <ExploreMap fields={mapFields} fitFields={fitFields} userLocation={userLocation} active={activeMapField} onPick={(f) => setPickedFieldId(f.id)} />
            <button onClick={() => toggleMap(false)} className="absolute px-4 text-[13px] font-semibold" style={{ ...body, top: 20, right: 20, height: 44, zIndex: 1000, background: T.panel, color: T.ash, borderRadius: T.rPill, boxShadow: T.shadowFloat }}>Hide map</button>
            {activeMapField && (
              <div className="absolute p-4 flex items-center gap-3" style={{ left: 20, right: 20, bottom: 24, zIndex: 1000, background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowFloat }}>
                <div className="flex-1 min-w-0">
                  <div className="text-[16px] font-semibold" style={{ ...display, color: T.ash }}>{activeMapField.name}<ClaimedBadge claimed={activeMapField.ownerId} size={14} /></div>
                  <div className="text-[12px]" style={{ ...body, color: T.ashDim }}>{activeMapField.city}{fieldNext(activeMapField) ? ` · Next: ${formatDate(fieldNext(activeMapField).date)}` : ""}</div>
                </div>
                <button onClick={() => onOpenField(activeMapField)} className="px-5 text-[13px] font-semibold flex-shrink-0" style={{ ...display, height: 44, background: T.cta, color: T.inverse, borderRadius: T.rPill }}>View field</button>
              </div>
            )}
          </section>
        )}
      </div>
    );
  }

  return (
    <div
      ref={scrollRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="h-full overflow-y-auto pb-24"
      style={{ backgroundColor: T.void }}
    >
      {/* Positioned wrapper for the skin band. It must NOT be the scroller
          itself: BottomNav is absolute, and a positioned scroller makes it
          anchor to the scrolling content instead of the screen. */}
      <div style={{ position: "relative", zIndex: 0 }}>
      {/* Skins with a texture fade it in behind the greeting (z -1, under everything). */}
      <SkinHeaderBand T={T} />
      {hPull}
      {hGreeting}
      {hYir}
      {ticketOffersSlot}
      {hNext}
      {hSearch}
      {hFilters}
      <div className="mx-6 mb-2 flex items-center gap-2">
        <button
          onClick={() => setActiveTodayOnly(!activeTodayOnly)}
          className="px-3.5 py-2 text-[12px] font-semibold transition-transform duration-100 active:scale-95"
          style={{
            ...body,
            border: activeTodayOnly ? "none" : `1px solid ${T.line}`,
            background: activeTodayOnly ? T.alert : T.panel,
            color: activeTodayOnly ? T.inverse : T.ashDim,
            borderRadius: T.rPill,
            boxShadow: activeTodayOnly ? "0 3px 10px -3px rgba(188,51,39,0.4)" : T.shadowSm,
          }}
        >
          Active Today
        </button>
        <div className="flex-1" />
        <div className="flex" style={{ background: T.panelAlt, borderRadius: T.rPill, padding: 3 }}>
          <button
            onClick={() => setViewMode("list")}
            className="px-3.5 py-1.5 text-[12px] font-semibold transition-transform duration-100 active:scale-95"
            style={{ ...body, background: viewMode === "list" ? T.cta : "transparent", color: viewMode === "list" ? T.inverse : T.ashDim, borderRadius: T.rPill, boxShadow: viewMode === "list" ? "0 1px 3px rgba(0,44,72,0.25)" : "none" }}
          >
            Events
          </button>
          <button
            onClick={() => setViewMode("fields")}
            className="px-3.5 py-1.5 text-[12px] font-medium transition-transform duration-100 active:scale-95"
            style={{ ...body, background: viewMode === "fields" ? T.cta : "transparent", color: viewMode === "fields" ? T.inverse : T.ashDim, borderRadius: T.rPill, boxShadow: viewMode === "fields" ? "0 1px 3px rgba(0,44,72,0.25)" : "none" }}
          >
            Fields
          </button>
          <button
            onClick={() => setViewMode("map")}
            className="px-3.5 py-1.5 text-[12px] font-medium transition-transform duration-100 active:scale-95"
            style={{ ...body, background: viewMode === "map" ? T.cta : "transparent", color: viewMode === "map" ? T.inverse : T.ashDim, borderRadius: T.rPill, boxShadow: viewMode === "map" ? "0 1px 3px rgba(0,44,72,0.25)" : "none" }}
          >
            Map
          </button>
        </div>
      </div>
      {hLocErr}
      {hCats}
      {viewMode === "list" && !eventsLoading && (
        <CommunitySpotlight events={spotlightEvents} fields={fields} onOpenEvent={onOpenEvent} />
      )}
      <div className="px-6 flex items-center justify-between mb-3">
        <span className="text-[15px] font-semibold" style={{ ...display, color: T.ash }}>
          {viewMode === "map" ? "Fields on Map" : viewMode === "fields" ? "All Fields" : "Events Feed"}
        </span>
        {viewMode !== "map" && (
          <select
            value={selectedState || ""}
            onChange={(e) => setSelectedState(e.target.value)}
            className="text-[12px] font-medium px-2 py-1 outline-none"
            style={{ ...body, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash, colorScheme: T.isDark ? "dark" : "light" }}
          >
            {!selectedState && <option value="">Detecting…</option>}
            {Object.values(US_STATES)
              .sort()
              .map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
          </select>
        )}
      </div>
      {viewMode === "map" ? (
        <FieldsMap fields={filteredFields} onOpenField={onOpenField} userLocation={userLocation} />
      ) : viewMode === "fields" ? (
        <div className="px-6">
          {filteredFields.length === 0 ? (
            <div className="text-[13px] py-6 text-center px-6" style={{ ...body, color: T.ashFaint }}>
              {selectedState && selectedState !== "Michigan" && !search.trim() && activeCat === "Featured"
                ? `No fields loaded for ${selectedState} yet — coverage starts with Michigan and is expanding.`
                : `No fields match "${search || activeCat}".`}
            </div>
          ) : (
            filteredFields.map((f) => {
              const dist = nearbyOnly ? fieldDistance(f) : null;
              return (
                <button
                  key={f.id}
                  onClick={() => onOpenField(f)}
                  className="w-full mb-3 p-3 flex items-center gap-3 text-left transition-transform duration-100 active:scale-[0.98]"
                  style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}
                >
                  <div className="w-14 h-14 flex-shrink-0" style={{ ...heroStyle(f.imageUrl, f.id), borderRadius: 4 }} />
                  <div className="flex-1">
                    <div className="text-[14px] font-semibold" style={{ ...display, color: T.ash }}>{f.name}<ClaimedBadge claimed={f.ownerId} size={14} /></div>
                    <div className="text-[12px]" style={{ ...body, color: T.ashFaint }}>{f.city}</div>
                    {typeof dist === "number" && (
                      <div className="text-[11px] font-medium flex items-center gap-1 mt-0.5" style={{ ...mono, color: T.ashDim }}>
                        <MapPin size={10} /> {dist < 1 ? "<1 mi" : `${Math.round(dist)} mi`}
                      </div>
                    )}
                  </div>
                  <ChevronRight size={16} color={T.ashFaint} />
                </button>
              );
            })
          )}
        </div>
      ) : (
      <div className="px-6">
        {eventsLoading ? (
          <div className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>Loading events…</div>
        ) : events.length === 0 ? (
          <div className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>
            No events loaded yet — check the Firestore connection.
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>
            No events match "{search || activeCat}".
          </div>
        ) : (
          filteredEvents.map((ev) => (
            <EventCard
              key={ev.id}
              ev={ev}
              fallbackImageUrl={fields.find((f) => f.id === ev.fieldId)?.imageUrl}
              distanceMi={nearbyOnly ? eventDistance(ev) ?? undefined : undefined}
              claimed={!!fields.find((f) => f.id === ev.fieldId)?.ownerId}
              priceState={eventStateFor(ev, fields.find((f) => f.id === ev.fieldId))}
              field={fields.find((f) => f.id === ev.fieldId)}
              onClick={() => onOpenEvent(ev)}
            />
          ))
        )}
      </div>
      )}
      </div>
      <BottomNav active="home" onNavigate={onNavigate} />
    </div>
  );
}

// Full-screen viewer for field/event banner images (2026-11-09). Banners
// often carry event details or a field map, so players need to read them
// at full size. The app's viewport meta sets user-scalable=no, so native
// pinch-zoom is unavailable — this handles pinch, pan, double-tap and
// mouse-wheel zoom itself. Closes via the X button or Escape only (not a
// backdrop tap) so panning around a map can't accidentally dismiss it.
// AO / field maps (2026-12-08, project doc claude/atlas-ao-maps-scope.md).
// mapsOf returns an owner/organizer's uploaded maps ({ id, title, path, url })
// with anything malformed dropped. buildMapSets gives the viewer its sets in
// display order: the event's AO map first, then the field (or, for a Major,
// the linked venue field) map, which is reached from the ⋯ menu.
const mapsOf = (doc) => (doc && Array.isArray(doc.maps) ? doc.maps.filter((m) => m && typeof m.url === "string" && m.url) : []);
function buildMapSets({ ev = null, field = null, isMajor = false }) {
  const sets = [];
  const ao = mapsOf(ev);
  const fm = mapsOf(field);
  if (ao.length) sets.push({ key: "ao", label: "AO Map", menuLabel: "View AO map", maps: ao });
  if (fm.length) sets.push({ key: "field", label: "Field Map", menuLabel: isMajor ? "View venue field map" : "View field map", maps: fm });
  return sets;
}

// Full-screen map viewer: the banner ImageViewer (zoom/pan) plus a title,
// previous/next when a set has more than one map, and a ⋯ menu to switch
// to the other set. key={url} on ImageViewer resets zoom on every switch.
function MapViewer({ sets, onClose }) {
  const { body } = useTheme();
  const [si, setSi] = useState(0);
  const [mi, setMi] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const set = sets[si] || sets[0];
  const list = set ? set.maps : [];
  const idx = Math.min(mi, Math.max(0, list.length - 1));
  const m = list[idx];
  if (!m) return null;
  const others = sets.map((s, i) => ({ s, i })).filter((o) => o.i !== si);
  const circle = { background: "rgba(255,255,255,0.15)", borderRadius: 999 };
  return (
    <ImageViewer key={m.url} src={m.url} alt={m.title || set.label} onClose={onClose}>
      <div className="absolute left-4 flex items-center gap-3" style={{ top: "calc(env(safe-area-inset-top, 0px) + 12px)", right: 68 }}>
        {others.length > 0 && (
          <div className="relative shrink-0">
            <button onClick={() => setMenuOpen((o) => !o)} aria-label="More maps" aria-expanded={menuOpen} className="w-10 h-10 flex items-center justify-center transition-transform duration-100 active:scale-90" style={circle}>
              <MoreHorizontal size={20} color="#FFFFFF" />
            </button>
            {menuOpen && (
              <div className="absolute left-0 mt-2 py-1" style={{ background: "#1C1F24", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 12, minWidth: 210, boxShadow: "0 8px 24px rgba(0,0,0,0.5)" }}>
                {others.map(({ s, i }) => (
                  <button key={s.key} onClick={() => { setSi(i); setMi(0); setMenuOpen(false); }} className="block w-full text-left px-4 py-3 text-[14px]" style={{ ...body, color: "#FFFFFF" }}>
                    {s.menuLabel}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="min-w-0">
          <div className="text-[14px] font-semibold truncate" style={{ ...body, color: "#FFFFFF" }}>{m.title || set.label}</div>
          <div className="text-[11px] truncate" style={{ ...body, color: "rgba(255,255,255,0.6)" }}>
            {set.label}{list.length > 1 ? ` · ${idx + 1} of ${list.length}` : ""}
          </div>
        </div>
      </div>
      {list.length > 1 && (
        <>
          <button onClick={() => setMi((idx - 1 + list.length) % list.length)} aria-label="Previous map" className="absolute left-3 w-10 h-10 flex items-center justify-center transition-transform duration-100 active:scale-90" style={{ ...circle, top: "50%", marginTop: -20 }}>
            <ChevronLeft size={22} color="#FFFFFF" />
          </button>
          <button onClick={() => setMi((idx + 1) % list.length)} aria-label="Next map" className="absolute right-3 w-10 h-10 flex items-center justify-center transition-transform duration-100 active:scale-90" style={{ ...circle, top: "50%", marginTop: -20 }}>
            <ChevronRight size={22} color="#FFFFFF" />
          </button>
        </>
      )}
    </ImageViewer>
  );
}

// The one Map card on an event or field page: thumbnail of the first map in
// the first set, tap to open the viewer. Other maps stay behind the viewer's
// ⋯ menu (standing "contextual menus over more options" stance).
function MapCard({ sets, onOpen }) {
  const { T, body } = useTheme();
  const first = sets[0];
  if (!first) return null;
  const m = first.maps[0];
  const count = first.maps.length;
  return (
    <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
      <Eyebrow>{first.label}</Eyebrow>
      <button onClick={onOpen} className="relative block w-full overflow-hidden text-left" style={{ borderRadius: 8, background: T.panelAlt || T.void }} aria-label={`Open ${first.label}`}>
        <img src={m.url} alt={m.title || first.label} className="w-full" style={{ maxHeight: 220, objectFit: "cover", display: "block" }} />
        <div className="absolute right-2 bottom-2 w-8 h-8 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.55)", borderRadius: 999 }}>
          <Maximize2 size={15} color="#FFFFFF" />
        </div>
      </button>
      <div className="text-[12px] mt-2" style={{ ...body, color: T.ashFaint }}>
        {m.title ? `${m.title} · ` : ""}{count > 1 ? `${count} maps · ` : ""}Tap to zoom{sets.length > 1 ? " · more in ⋯" : ""}
      </div>
    </div>
  );
}

// Field gallery (2027-01-02). The owners app saves `galleryPhotos: [{ url,
// path, caption? }]` on the field doc, in the owner's chosen order (first =
// cover). Skips any entry without a url, so a half-written one never
// renders as a broken tile.
function galleryOf(field) {
  return (Array.isArray(field?.galleryPhotos) ? field.galleryPhotos : []).filter((p) => p && typeof p.url === "string" && p.url);
}

// Full-screen gallery: the banner ImageViewer (zoom/pan) plus a counter,
// the photo's caption, previous/next buttons and arrow keys.
function GalleryViewer({ photos, start = 0, title = "Gallery", onClose }) {
  const { body } = useTheme();
  const [i, setI] = useState(Math.min(Math.max(0, start), Math.max(0, photos.length - 1)));
  const n = photos.length;
  useEffect(() => {
    if (n < 2) return undefined;
    const onKey = (e) => {
      if (e.key === "ArrowLeft") setI((x) => (x - 1 + n) % n);
      else if (e.key === "ArrowRight") setI((x) => (x + 1) % n);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [n]);
  const p = photos[i];
  if (!p) return null;
  const circle = { background: "rgba(255,255,255,0.15)", borderRadius: 999 };
  return (
    <ImageViewer key={p.url} src={p.url} alt={p.caption || `${title} photo ${i + 1}`} onClose={onClose}>
      <div className="absolute left-4 min-w-0" style={{ top: "calc(env(safe-area-inset-top, 0px) + 12px)", right: 68 }}>
        <div className="text-[14px] font-semibold truncate" style={{ ...body, color: "#FFFFFF" }}>{title}</div>
        <div className="text-[11px]" style={{ ...body, color: "rgba(255,255,255,0.6)" }}>{i + 1} of {n}</div>
      </div>
      {p.caption && (
        <div className="absolute left-0 right-0 px-5 text-center pointer-events-none" style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 56px)" }}>
          <span className="inline-block px-3 py-1.5 text-[13px]" style={{ ...body, color: "#FFFFFF", background: "rgba(0,0,0,0.6)", borderRadius: 8 }}>{p.caption}</span>
        </div>
      )}
      {n > 1 && (
        <>
          <button onClick={() => setI((i - 1 + n) % n)} aria-label="Previous photo" className="absolute left-3 w-10 h-10 flex items-center justify-center transition-transform duration-100 active:scale-90" style={{ ...circle, top: "50%", marginTop: -20 }}>
            <ChevronLeft size={22} color="#FFFFFF" />
          </button>
          <button onClick={() => setI((i + 1) % n)} aria-label="Next photo" className="absolute right-3 w-10 h-10 flex items-center justify-center transition-transform duration-100 active:scale-90" style={{ ...circle, top: "50%", marginTop: -20 }}>
            <ChevronRight size={22} color="#FFFFFF" />
          </button>
        </>
      )}
    </ImageViewer>
  );
}

// Gallery card on a field page: a swipeable row of thumbnails, tap one to
// open the viewer at that photo. Renders nothing when there are no photos.
function GalleryCard({ photos, onOpen }) {
  const { T, body } = useTheme();
  if (!photos.length) return null;
  return (
    <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
      <div className="flex items-baseline justify-between">
        <Eyebrow>Gallery</Eyebrow>
        <span className="text-[11px]" style={{ ...body, color: T.ashFaint }}>{photos.length} photo{photos.length === 1 ? "" : "s"}</span>
      </div>
      <div className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-1" style={{ scrollSnapType: "x mandatory", WebkitOverflowScrolling: "touch", scrollbarWidth: "none" }}>
        {photos.map((p, i) => (
          <button
            key={p.path || p.url}
            onClick={() => onOpen(i)}
            aria-label={p.caption ? `Open photo: ${p.caption}` : `Open photo ${i + 1} of ${photos.length}`}
            className="relative shrink-0 overflow-hidden transition-transform duration-100 active:scale-95"
            style={{ width: i === 0 ? 200 : 132, height: 132, borderRadius: 8, background: T.panelAlt || T.void, scrollSnapAlign: "start" }}
          >
            <img src={p.url} alt={p.caption || ""} loading="lazy" className="w-full h-full" style={{ objectFit: "cover", display: "block" }} />
          </button>
        ))}
      </div>
    </div>
  );
}

function ImageViewer({ src, alt = "", onClose, children = null }) {
  const { body } = useTheme();
  const [t, setT] = useState({ s: 1, x: 0, y: 0 });
  const [gesturing, setGesturing] = useState(false);
  const tRef = useRef(t);
  tRef.current = t;
  const stageRef = useRef(null);
  const imgRef = useRef(null);
  const pointers = useRef(new Map());
  const gesture = useRef(null);
  const moved = useRef(false);
  const lastTap = useRef(0);
  const MAX = 5;

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const clampT = (s, x, y) => {
    s = Math.min(MAX, Math.max(1, s));
    if (s === 1) return { s: 1, x: 0, y: 0 };
    const stage = stageRef.current, img = imgRef.current;
    if (!stage || !img) return { s, x, y };
    const maxX = Math.max(0, (img.offsetWidth * s - stage.clientWidth) / 2);
    const maxY = Math.max(0, (img.offsetHeight * s - stage.clientHeight) / 2);
    return { s, x: Math.min(maxX, Math.max(-maxX, x)), y: Math.min(maxY, Math.max(-maxY, y)) };
  };
  // Zoom to scale s, keeping the screen point (px, py) fixed under the finger/cursor.
  const zoomAbout = (from, s, px, py) => {
    const r = stageRef.current.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const lx = (px - cx - from.x) / from.s, ly = (py - cy - from.y) / from.s;
    return clampT(s, px - cx - s * lx, py - cy - s * ly);
  };
  const pts = () => Array.from(pointers.current.values());
  const startGesture = () => {
    const p = pts(), cur = tRef.current;
    if (p.length >= 2) {
      gesture.current = { type: "pinch", d0: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1, mx0: (p[0].x + p[1].x) / 2, my0: (p[0].y + p[1].y) / 2, from: cur };
    } else if (p.length === 1) {
      gesture.current = { type: "pan", sx: p[0].x, sy: p[0].y, x0: cur.x, y0: cur.y };
    } else gesture.current = null;
  };
  const onPointerDown = (e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) moved.current = false;
    else moved.current = true; // a second finger is never a tap
    setGesturing(true);
    startGesture();
  };
  const onPointerMove = (e) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (!g) return;
    const p = pts();
    if (g.type === "pinch" && p.length >= 2) {
      const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      const mx = (p[0].x + p[1].x) / 2, my = (p[0].y + p[1].y) / 2;
      const s = Math.min(MAX, Math.max(1, g.from.s * (d / g.d0)));
      const z = zoomAbout(g.from, s, g.mx0, g.my0);
      setT(clampT(z.s, z.x + (mx - g.mx0), z.y + (my - g.my0)));
    } else if (g.type === "pan") {
      const dx = e.clientX - g.sx, dy = e.clientY - g.sy;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved.current = true;
      if (tRef.current.s > 1) setT(clampT(tRef.current.s, g.x0 + dx, g.y0 + dy));
    }
  };
  const onPointerUp = (e) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size > 0) { startGesture(); return; }
    gesture.current = null;
    setGesturing(false);
    if (!moved.current) {
      const now = Date.now();
      if (now - lastTap.current < 300) {
        lastTap.current = 0;
        const cur = tRef.current;
        setT(cur.s > 1 ? { s: 1, x: 0, y: 0 } : zoomAbout(cur, 2.5, e.clientX, e.clientY));
      } else lastTap.current = now;
    }
  };
  const onWheel = (e) => {
    const cur = tRef.current;
    setT(zoomAbout(cur, cur.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Full-size image"
      className="fixed inset-0 flex flex-col"
      style={{ background: "rgba(0,0,0,0.94)", zIndex: 2000 }}
    >
      <div
        ref={stageRef}
        className="flex-1 relative flex items-center justify-center overflow-hidden"
        style={{ touchAction: "none", cursor: t.s > 1 ? "grab" : "zoom-in" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
      >
        <img
          ref={imgRef}
          src={src}
          alt={alt}
          draggable={false}
          style={{
            maxWidth: "100%",
            maxHeight: "100%",
            objectFit: "contain",
            transform: `translate(${t.x}px, ${t.y}px) scale(${t.s})`,
            transition: gesturing ? "none" : "transform 180ms ease-out",
            userSelect: "none",
            WebkitUserSelect: "none",
            WebkitTouchCallout: "none",
          }}
        />
      </div>
      <button
        onClick={onClose}
        aria-label="Close image"
        className="absolute right-4 w-10 h-10 flex items-center justify-center transition-transform duration-100 active:scale-90"
        style={{ top: "calc(env(safe-area-inset-top, 0px) + 12px)", background: "rgba(255,255,255,0.15)", borderRadius: 999 }}
      >
        <X size={20} color="#FFFFFF" />
      </button>
      {children}
      <div
        className="flex items-center justify-between px-5 pt-3"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 14px)" }}
      >
        <span className="text-[12px]" style={{ ...body, color: "rgba(255,255,255,0.6)" }}>
          Pinch or double-tap to zoom
        </span>
        <a
          href={src}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[12px] font-semibold"
          style={{ ...body, color: "#FFFFFF" }}
        >
          Open original
        </a>
      </div>
    </div>
  );
}

function EventDetailScreen({ ev, field, fieldsLoading, onBack, onOpenField, favorited, onToggleFavorite, user, profile, signature, signWaiver, dependents = [], signedDependentIds = [], signedAbsentDependentIds = [],
  venueSignature = null, signedVenueDependentIds = [], signAbsentAck,
  myBooking, myBookingLoading, whosGoing, whosGoingLoading, whosInterested, whosInterestedLoading, friendUids = [], bookEvent, cancelBooking, createBookingCheckout,
  fieldVouchers, redeemVoucher, teamTicketsSlot = null, venueField = null, embedded = false, onEquipLook = null, onPreviewPerk = null, restoreDraft = null,
  followingHost = false, onToggleFollowHost = null, onOpenOrganizer = null }) {
  const { T, display, body, mono, theme, savedTheme } = useTheme();
  // embedded = shown beside the Schedule list on desktop.
  const isDesktop = useIsDesktop();
  const roomy = useMedia(DESKTOP_SPLIT_QUERY);
  const wide = embedded ? roomy : isDesktop;
  const statusLabel = field ? STATUS_LABEL[field.status] : null;
  // Major event rules + links (2026-12-07, scope: claude/atlas-major-event-rules-links-scope.md).
  // Field rules show too when the venue is a claimed Atlas field the event is
  // linked to; event rules take priority where they differ.
  const majorRules = ev.isMajor && Array.isArray(ev.rules) ? ev.rules.filter(Boolean) : [];
  const venueRules = ev.isMajor && venueField?.ownerId && Array.isArray(venueField.rules) ? venueField.rules.filter(Boolean) : [];
  // Major chrono limits (2026-12-13): the organizer's own list for this event
  // wins outright (two sets of FPS numbers would be confusing at the chrono
  // station); with none set, a claimed venue field's own limits show instead.
  const majorChrono = ev.isMajor ? chronoList(ev.chrono) : [];
  const venueChrono = ev.isMajor && majorChrono.length === 0 && venueField?.ownerId ? chronoList(venueField.chrono) : [];
  // AO map first; otherwise the field's map (a Major's linked venue field).
  const mapSets = buildMapSets({ ev, field: ev.isMajor ? venueField : field, isMajor: !!ev.isMajor });
  const [mapViewerOpen, setMapViewerOpen] = useState(false);
  // Organizer links (hostLinks) + this event's links, in the organizer's
  // saved order (lib/eventLinks.js).
  const eventLinkPills = eventLinkList(ev);
  const heroImageUrl = ev.imageUrl || field?.imageUrl || null;
  const [heroViewerOpen, setHeroViewerOpen] = useState(false);
  // isPast (calendar date) still decides how long a booked player's check-in
  // code shows (until midnight, so late check-ins work). Taking NEW bookings
  // stops earlier: at the event's end time, or start + 8h when there's no end
  // time (2026-10-24 — see lib/eventClose.js; the server enforces the same).
  const isPast = (ev.endDate || ev.date) < localDateStr();
  const closeAtMs = eventCloseMs(ev, ev.isMajor ? ev.venueState : stateFromCity(field?.city));
  // Ticket sales cutoff (2026-11-28): new purchases stop here; booked
  // players keep their ticket, check-in code and cancel options.
  const salesCutAtMs = salesCutoffMs(ev, ev.isMajor ? ev.venueState : stateFromCity(field?.city));
  const [closeTick, setCloseTick] = useState(() => Date.now());
  useEffect(() => {
    // Wake at whichever of the two moments comes next.
    const now = Date.now();
    const next = [salesCutAtMs, closeAtMs].filter((t) => t != null && t > now).sort((a, b) => a - b)[0];
    if (next == null) return undefined;
    const wait = next - now;
    if (wait > 86400000) return undefined;
    const timer = setTimeout(() => setCloseTick(Date.now()), wait + 500);
    return () => clearTimeout(timer);
  }, [closeAtMs, salesCutAtMs, closeTick]);
  const bookingClosed = isPast || (closeAtMs != null && closeTick >= closeAtMs);
  const salesCutPassed = salesCutAtMs != null && closeTick >= salesCutAtMs;
  // Every "can I buy a ticket now?" check below reads this one.
  const salesClosed = bookingClosed || salesCutPassed;
  const salesCutLabel = salesCutAtMs != null
    ? new Date(salesCutAtMs).toLocaleString("en-US", { timeZone: timeZoneForState(ev.isMajor ? ev.venueState : stateFromCity(field?.city)), weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" })
    : null;
  // Still needed to determine whether this is a paid event at all (for
  // routing to the right booking flow) — the fee/total display itself
  // was removed from the button, so only this piece survives.
  // Prepay vs. day-of (2026-10-30): the base price in effect right now —
  // same rule the server uses in resolveEntryPrice. Add-ons are unaffected.
  const priceState = ev.isMajor ? ev.venueState : stateFromCity(field?.city);
  const nowPriceText = currentPriceText(ev, priceState);
  const dayOfPending = !!ev.dayOfPrice && /\d/.test(String(ev.dayOfPrice)) && !isDayOfPricing(ev, priceState);
  const basePriceCents = Math.round(parseFloat(String(nowPriceText || "").replace(/[^0-9.]/g, "")) * 100) || 0;

  const [showWaiver, setShowWaiver] = useState(false);
  // Which child profiles are coming. The guardian is always an attendee, so
  // this only tracks children; the server re-validates all of it.
  const [selectedDependentIds, setSelectedDependentIds] = useState(restoreDraft?.selectedDependentIds ?? []);
  // Child-only bookings: a parent with child profiles can untick themselves
  // and book only the kids (drop-off, or watching without playing).
  const [includeSelf, setIncludeSelf] = useState(restoreDraft?.includeSelf ?? true);
  // Best-effort location, used only for the Walk-On Survivor check
  // server-side — kicked off the moment this screen mounts rather than
  // when the player actually taps Book/Sign, so the up-to-4s GPS wait
  // (see getQuickLocation) overlaps with the player reading the page /
  // signing a waiver instead of sitting in front of the Stripe checkout
  // call. proceedToBook/proceedToRedeemVoucher await this same promise
  // instead of starting a fresh fetch.
  const locationPromiseRef = useRef(null);
  useEffect(() => {
    locationPromiseRef.current = getQuickLocation();
  }, []);
  // Event analytics (2026-12-02): one page view for the organizer's Funnel.
  // Deduped server-side (once per player per event per day); signed-out
  // visitors, owners previewing their own events and test events are
  // skipped there too. Fire-and-forget — never shown to the player.
  const viewerUid = user?.uid || null;
  useEffect(() => {
    if (!viewerUid || !ev?.id) return;
    httpsCallable(firebaseFunctions, "logEventView")({ eventId: ev.id }).catch(() => {});
  }, [ev?.id, viewerUid]);
  // Price Options — a group of player-picked, differently-priced choices
  // (weapon class, BB weight, etc.), set by the field owner on the event.
  // Absent for a normal flat-price or free event.
  const [selectedChoiceId, setSelectedChoiceId] = useState(null);
  const priceOptions = ev.priceOptions;
  const selectedChoice = priceOptions?.choices?.find((c) => c.id === selectedChoiceId) || null;
  // Selection groups (organizer events): team / role / attendee type etc.
  // One pick per group applies to the whole party. Absent on every
  // field-owner event, which keeps using the single Price Options group
  // above untouched.
  // Phase B2 (2026-12-09): Majors book per ticket — you and each child
  // profile get their own team/role, add-ons and answers (TicketCard). The
  // shared one-pick-for-the-party UI below stays for field events.
  const ticketMode = !!ev.isMajor;
  const selectionGroups = (Array.isArray(ev.selectionGroups) ? ev.selectionGroups : [])
    .filter((g) => g && g.id && Array.isArray(g.choices) && g.choices.length > 0);
  const [groupPicks, setGroupPicks] = useState({}); // { groupId: choiceId }
  // Teams & Roles (2026-11-23): a group with showIf (a team's roles) only
  // applies once that team is picked. Inactive groups are hidden, never
  // required, and their picks are never sent (the server refuses them).
  const groupIsActive = (g, picks = groupPicks) => !g.showIf || !g.showIf.groupId || !g.showIf.choiceId || picks[g.showIf.groupId] === g.showIf.choiceId;
  const activeGroups = selectionGroups.filter((g) => groupIsActive(g));
  const pruneInactivePicks = (picks) => {
    const next = { ...picks };
    selectionGroups.forEach((g) => { if (!groupIsActive(g, next)) delete next[g.id]; });
    return next;
  };
  const sentGroupPicks = pruneInactivePicks(groupPicks);
  const groupPicksCents = activeGroups.reduce((sum, g) => sum + (g.choices.find((c) => c.id === groupPicks[g.id])?.priceCents || 0), 0);
  const missingGroup = activeGroups.find((g) => g.required && !g.choices.some((c) => c.id === groupPicks[g.id])) || null;
  const groupTitle = (g) => {
    if (g.kind === "team") return "Choose your team";
    if (g.kind === "role") {
      const tg = selectionGroups.find((x) => x.id === g.showIf?.groupId);
      const team = tg?.choices.find((c) => c.id === g.showIf?.choiceId);
      return team ? `Choose your role · ${team.label}` : "Choose your role";
    }
    return g.label;
  };
  // A required team group with a single team is picked for the player.
  useEffect(() => {
    const solo = selectionGroups.filter((g) => g.kind === "team" && g.required && g.choices.length === 1 && !groupPicks[g.id]);
    if (solo.length === 0) return;
    setGroupPicks((prev) => {
      const next = { ...prev };
      solo.forEach((g) => { next[g.id] = g.choices[0].id; });
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ev.id, selectionGroups.length]);
  const entryPriceCents = basePriceCents + (selectedChoice?.priceCents || 0) + groupPicksCents;
  const choiceMissing = !ticketMode && ((!!priceOptions?.required && !selectedChoice) || !!missingGroup);
  // Booking-bar price label. basePriceCents/entryPriceCents already treat
  // any non-numeric ev.price (blank, or owner text with no digits) as $0 —
  // but $0 is ambiguous on its own: it could mean "genuinely free" or "no
  // price text was ever set, we don't actually know." Only call it "Free"
  // once nothing is left unresolved (no required Price Options still
  // needing a pick) and ev.price isn't owner-authored ambiguous text like
  // "Price varies" (has no digits, but isn't empty either). A leftover "$"
  // — what a brand-new event's price field used to default to if the owner
  // never touched it — doesn't count as ambiguous text; isBlankPriceText
  // treats it exactly like a genuinely blank price, so it falls through to
  // "Free" below instead of printing the bare "$".
  const priceTextHasDigits = /\d/.test(String(nowPriceText || ""));
  const priceIsAmbiguousText = !isBlankPriceText(nowPriceText) && !priceTextHasDigits;
  const formattedEntryPrice = entryPriceCents % 100 === 0 ? `$${entryPriceCents / 100}` : `$${(entryPriceCents / 100).toFixed(2)}`;
  // Blank while hidden (unclaimed field, or fields still loading); once
  // fields load, an unclaimed field's bar says "Booking Unavailable" instead.
  const priceDisplayText = isPriceHidden(ev)
    ? ""
    : isPriceTBA(ev)
    ? "Price TBA"
    : choiceMissing
    ? (nowPriceText || field?.admission || "Choose an option above")
    : entryPriceCents > 0
      ? formattedEntryPrice
      : priceIsAmbiguousText
        ? nowPriceText
        : "Free";
  // Rental gear selection — an owner-defined catalog on the field itself
  // (field.rentals), not the event. On/off only (no quantity): rentals
  // have no stock/inventory concept today, just a free-text "availability
  // note", so letting a player pick a quantity would silently invite
  // overselling gear with no way to detect it. Only items with a real
  // priceCents (set by the owner app at save time) are selectable — an
  // item saved before this feature shipped, with no priceCents yet, isn't
  // offered here until its owner re-saves it.
  // Organizer (Major) events have no field, so their add-ons live on the
  // event itself in the same shape.
  const rentalCatalog = (ev.isMajor ? ev.rentals : field?.rentals) || [];
  const rentalOptions = rentalCatalog.filter((r) => typeof r.priceCents === "number" && r.priceCents > 0);
  // 2026-10-24: quantities + per-event stock. { rentalId: qty }; an item's
  // `quantity` is its stock per event (missing = unlimited) and
  // `maxPerPerson` (default 1) x attendees caps one booking. The server
  // re-checks both (createBookingCheckout's hold transaction).
  const [rentalQty, setRentalQty] = useState({});
  // Skin add-on (2026-11-09): optional skins on this booking's checkout.
  const [skinPick, setSkinPick] = useState(EMPTY_SKIN_PICK);
  const { owned: ownedSkinsHere } = useOwnedSkins(user?.uid);
  const setRentalCount = (id, qty) => setRentalQty((prev) => {
    const next = { ...prev };
    if (qty > 0) next[id] = qty; else delete next[id];
    return next;
  });
  const rentalsCents = rentalOptions.reduce((sum, r) => sum + r.priceCents * (rentalQty[r.id] || 0), 0);
  const selectedRentalPicks = rentalOptions.filter((r) => (rentalQty[r.id] || 0) > 0).map((r) => ({ id: r.id, qty: rentalQty[r.id] }));
  // Lifted up from inside proceedToBook so the click handlers below can
  // read it synchronously, before any awaits — needed to decide whether
  // to pre-open a blank tab for Stripe Checkout at click time (see
  // handlePrimaryAction/handleSign).
  const isPaidSingle = entryPriceCents + rentalsCents > 0;
  const [showPatchViewer, setShowPatchViewer] = useState(false);
  const [scrolledToEnd, setScrolledToEnd] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [signing, setSigning] = useState(false);
  const [signError, setSignError] = useState("");
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingError, setBookingError] = useState("");
  // Whether the player has opted to apply their voucher to THIS booking —
  // a single toggle inline with the normal reserve flow, not a separate
  // button/action. One shared busy/error state (bookingBusy/bookingError
  // above) covers both the voucher and normal-payment paths now, since
  // there's only ever one primary action button below.
  const [applyVoucher, setApplyVoucher] = useState(false);
  // Tracks whether the currently-open waiver sheet was opened while the
  // voucher toggle was on, so handleSign (below) knows which action to
  // resume once the signature saves — signing is a shared first step for
  // either path.
  const [pendingVoucherRedeem, setPendingVoucherRedeem] = useState(false);
  // Best-fit voucher for this event's field — largest balance first, since
  // that's the one most likely to cover this event's ticket price. A
  // voucher never has a fee added back onto what it needs to cover (the
  // player already paid Atlas's fee once, on the original canceled
  // booking), so unlike the real Stripe total, "does it cover this?" is
  // exact, client-computable math — no server round-trip needed just to
  // decide whether to show the option.
  // Youth rules (2026-11-28): minimum age, an optional "with a legal guardian
  // on site" age band, and an optional full-face age. A Major keeps them on
  // the event; a field event on the field. The server repeats every check.
  const youth = readYouthRules(ev.isMajor ? ev : field);
  const hasGuardianPhone = !!normalizeUSPhone(profile?.phone);
  // Why a child can't be selected for this event (null = eligible). Age is
  // counted on the event's start date, not today.
  const dependentBlockReason = (d) => {
    const age = ageOnDate(d.dob, ev.date);
    if (age === null) return "Birthdate missing";
    if (age >= ADULT_AGE) return "Turns 18 by this event — needs their own account";
    if (childYouthStatus(age, youth).blocked) return `Minimum age here is ${youth.minAgeWithGuardian || youth.minAge}`;
    return null;
  };
  const dependentYouth = (d) => childYouthStatus(ageOnDate(d.dob, ev.date), youth);
  const selectedDependents = dependents.filter((d) => selectedDependentIds.includes(d.id) && !dependentBlockReason(d));
  // Without child profiles there's no picker, so the player is always on.
  const guardianPlaying = includeSelf || dependents.length === 0;
  const [guardianOnSiteTick, setGuardianOnSiteTick] = useState(restoreDraft?.guardianOnSiteTick ?? false);
  const [fullFaceTick, setFullFaceTick] = useState(restoreDraft?.fullFaceTick ?? false);
  const guardianBandKids = selectedDependents.filter((d) => dependentYouth(d).needsGuardian);
  const fullFaceKids = selectedDependents.filter((d) => dependentYouth(d).needsFullFace);
  const needsOnSiteTick = !guardianPlaying && guardianBandKids.length > 0;
  const needsFullFaceTick = fullFaceKids.length > 0;
  const youthAcks = { guardianOnSite: needsOnSiteTick && guardianOnSiteTick, fullFaceAck: needsFullFaceTick && fullFaceTick };
  const youthMissing = (needsOnSiteTick && !guardianOnSiteTick) || (needsFullFaceTick && !fullFaceTick);
  // "I'm not playing" (child-only bookings): one standalone tick, separate
  // from the waivers (RealSim decision 13, 2026-11-28). Each child gets an
  // acknowledgement doc the first time; the server requires it on every
  // child-only booking, waiver or not.
  const [absentTick, setAbsentTick] = useState(restoreDraft?.absentTick ?? false);
  const absentKidsTodo = guardianPlaying ? [] : selectedDependents.filter((d) => !signedAbsentDependentIds.includes(d.id));
  const needsAbsentTick = absentKidsTodo.length > 0;
  const absentMissing = needsAbsentTick && !absentTick;
  const nobodySelected = !guardianPlaying && selectedDependents.length === 0;
  const attendeeCount = (guardianPlaying ? 1 : 0) + selectedDependents.length;
  const attendeeDependentIds = selectedDependents.map((d) => d.id);
  // Stock left per rental, from this event's live (publicly readable)
  // bookings. Doesn't see other players' 30-min checkout holds, so it can
  // read slightly high; the server's check is the real gate.
  const rentalCaps = useMemo(() => {
    const booked = {};
    (whosGoing || []).forEach((b) => (b.selectedRentals || []).forEach((r) => {
      if (r?.id) booked[r.id] = (booked[r.id] || 0) + (Number.isInteger(r.qty) && r.qty > 0 ? r.qty : 1);
    }));
    const caps = {};
    rentalOptions.forEach((r) => {
      const stock = Number.isInteger(r.quantity) && r.quantity >= 0 ? r.quantity : null;
      const left = stock == null ? null : Math.max(0, stock - (booked[r.id] || 0));
      const perPerson = Number.isInteger(r.maxPerPerson) && r.maxPerPerson >= 1 ? r.maxPerPerson : 1;
      const perBooking = perPerson * Math.max(1, attendeeCount);
      caps[r.id] = { left, cap: left == null ? perBooking : Math.min(perBooking, left) };
    });
    return caps;
  }, [whosGoing, rentalOptions.map((r) => `${r.id}:${r.quantity}:${r.maxPerPerson}`).join("|"), attendeeCount]);
  // Party got smaller or stock ran out: pull picks down to what's allowed.
  useEffect(() => {
    setRentalQty((prev) => {
      let changed = false;
      const next = {};
      for (const [id, q] of Object.entries(prev)) {
        const cap = rentalCaps[id]?.cap ?? 0;
        const v = Math.min(q, cap);
        if (v !== q) changed = true;
        if (v > 0) next[id] = v;
      }
      return changed ? next : prev;
    });
  }, [rentalCaps]);
  // Seats already taken per capped choice, read from the event's (publicly
  // readable) bookings once. The server re-checks as the real gate; this
  // only drives the "Full" display. Refreshed after a failed booking.
  const hasCappedChoice = selectionGroups.some((g) => g.choices.some((c) => typeof c.capacity === "number"));
  const [seatsTaken, setSeatsTaken] = useState({}); // { "groupId:choiceId": heads }
  const [seatsRefresh, setSeatsRefresh] = useState(0);
  useEffect(() => {
    if (!hasCappedChoice) return;
    let alive = true;
    getEventBookingsOnce(ev.id).then((docs) => {
      if (!alive) return;
      const tally = {};
      docs.forEach((b) => {
        // Per-ticket bookings (Phase B) count each ticket's own picks.
        if (Array.isArray(b.attendeePicks) && b.attendeePicks.length > 0) {
          b.attendeePicks.forEach((tk) => (Array.isArray(tk?.selections) ? tk.selections : []).forEach((x) => {
            const k = `${x.groupId}:${x.choiceId}`;
            tally[k] = (tally[k] || 0) + 1;
          }));
          return;
        }
        const heads = Math.max(1, Number(b.attendeeCount) || 1);
        (Array.isArray(b.selections) ? b.selections : []).forEach((x) => {
          const k = `${x.groupId}:${x.choiceId}`;
          tally[k] = (tally[k] || 0) + heads;
        });
      });
      setSeatsTaken(tally);
    }).catch((err) => console.error("seat tally failed:", err.code || err.message || err));
    return () => { alive = false; };
  }, [ev.id, hasCappedChoice, seatsRefresh]);
  // Seats left on a choice (Infinity when uncapped).
  const seatsLeft = (g, c) => (typeof c.capacity === "number" ? Math.max(0, c.capacity - (seatsTaken[`${g.id}:${c.id}`] || 0)) : Infinity);
  // A pick that stops fitting the party (a child profile was ticked, or
  // someone else took the seats) is dropped so the player re-chooses
  // rather than hitting a server rejection.
  useEffect(() => {
    setGroupPicks((prev) => {
      let changed = false;
      const next = { ...prev };
      selectionGroups.forEach((g) => {
        const c = g.choices.find((x) => x.id === prev[g.id]);
        if (c && seatsLeft(g, c) < attendeeCount) { delete next[g.id]; changed = true; }
      });
      return changed ? next : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seatsTaken, attendeeCount]);
  const fmtCents = (cents) => (cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`);
  // All-in price (legal review 2026-12-13, FTC fee rule): the booking bar
  // shows the total with the Atlas Fee the player pays, for Majors that
  // pass all or part of it (2026-11-24) and, now, field events whose owner
  // passes it (fields/{id}.playerPaysFee). Fee math lives in
  // lib/ticketCheckout.js (allInCents), mirroring the server.
  const allInNow = allInCents(ev, field, { entryCents: entryPriceCents, count: attendeeCount, extrasCents: rentalsCents });
  const addedFeeCents = entryPriceCents + rentalsCents > 0 ? allInNow.feeCents : 0;
  const dayOfCents = dayOfPending ? Math.round(parseFloat(String(ev.dayOfPrice).replace(/[^0-9.]/g, "")) * 100) || 0 : 0;
  const dayOfAllInCents = dayOfCents > 0 ? allInCents(ev, field, { entryCents: dayOfCents + Math.max(0, entryPriceCents - basePriceCents) }).totalCents : 0;
  // ---- Per-ticket checkout (Majors, Phase B2) -----------------------------
  const regForm = ticketMode && ev.registration && typeof ev.registration === "object" ? ev.registration : null;
  const ticketList = !ticketMode ? [] : [
    ...(guardianPlaying ? [{ key: SELF_KEY, name: profile?.callsign ? `You (${profile.callsign})` : "You", tag: "Adult" }] : []),
    ...selectedDependents.map((d) => ({ key: d.id, name: d.callsign || d.fullName || "Child", tag: "Child" })),
  ];
  const [ticketData, setTicketData] = useState(restoreDraft?.ticketData ?? {}); // key -> { picks, addons, answers, copy }
  const [openTicketKey, setOpenTicketKey] = useState(restoreDraft?.openTicketKey); // undefined = first ticket with something left
  const [rulesAgreed, setRulesAgreed] = useState(restoreDraft?.rulesAgreed ?? false);
  const updTicket = (key, fn) => setTicketData((prev) => ({ ...prev, [key]: fn(prev[key] || { picks: {}, addons: {}, answers: {}, copy: false }) }));
  const copyIds = useMemo(() => copyableQuestionIds(regForm), [regForm]);
  const ticketViews = (() => {
    // Pass 1: picks (a required team with one choice is picked for you).
    const base = ticketList.map((t) => {
      const d = ticketData[t.key] || {};
      const p0 = { ...(d.picks || {}) };
      selectionGroups.forEach((g) => { if (g.kind === "team" && g.required && g.choices.length === 1 && !p0[g.id]) p0[g.id] = g.choices[0].id; });
      const picks = prunePicks(selectionGroups, p0);
      const roleKeys = roleKeysFor(selectionGroups, picks);
      return { ...t, d, picks, roleKeys, addons: pruneAddons(rentalCatalog, roleKeys, d.addons) };
    });
    const buyerAnswers = base[0]?.d.answers || {};
    // Pass 2: answers, what's still needed, prices.
    return base.map((v, i) => {
      const copying = i > 0 && !!v.d.copy && copyIds.size > 0;
      const answers = copying ? effectiveAnswers(regForm, v.d.answers, buyerAnswers, true) : (v.d.answers || {});
      const qs = ticketQuestionState(regForm, { roleKeys: v.roleKeys, addonIds: Object.keys(v.addons), answers });
      const roleGroup = activeGroupsFor(selectionGroups, v.picks).find((g) => g.kind === "role");
      return {
        ...v, index: i, copying, answers, ...qs,
        missingGroups: missingGroupsFor(selectionGroups, v.picks),
        entryCents: ticketEntryCents(basePriceCents, selectionGroups, v.picks),
        addonCents: addonsCents(rentalCatalog, v.addons),
        summary: picksLabel(selectionGroups, v.picks),
        roleLabel: roleGroup ? pickedChoice(roleGroup, v.picks)?.label || "" : "",
      };
    });
  })();
  // Discount code (Phase B4): checked by previewDiscountCode, applied here
  // with the server's own math (applyDiscount) so the total matches Stripe.
  const [codeInput, setCodeInput] = useState("");
  const [appliedCode, setAppliedCode] = useState(restoreDraft?.appliedCode ?? null); // previewDiscountCode result
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeError, setCodeError] = useState("");
  const addonsCombined = (() => {
    const m = new Map();
    ticketViews.forEach((v) => Object.entries(v.addons).forEach(([id, qty]) => {
      const item = rentalCatalog.find((r) => r.id === id);
      if (!item) return;
      const priceCents = item.priceCents > 0 ? item.priceCents : 0;
      const cur = m.get(id) || { id, name: item.name, priceCents, qty: 0 };
      cur.qty += qty;
      m.set(id, cur);
    }));
    return [...m.values()];
  })();
  const discountApplied = ticketMode && appliedCode
    ? applyDiscount({ entries: ticketViews.map((v) => v.entryCents), addons: addonsCombined, code: appliedCode })
    : null;
  const orderDiscountCents = discountApplied?.discountCents || 0;
  const orderEntries = discountApplied ? discountApplied.entries : ticketViews.map((v) => v.entryCents);
  const orderTicketsCents = orderEntries.reduce((s, e) => s + e, 0);
  const orderAddonsCents = discountApplied
    ? discountApplied.addons.reduce((s, a) => s + a.priceCents * a.qty, 0)
    : ticketViews.reduce((s, v) => s + v.addonCents, 0);
  const orderFeeCents = playerFeeCents({ feeModel: ev.feeModel, entries: orderEntries, rentalsCents: orderAddonsCents });
  const applyCode = async () => {
    const code = codeInput.trim();
    if (!code) return;
    setCodeBusy(true);
    setCodeError("");
    try {
      const res = await httpsCallable(firebaseFunctions, "previewDiscountCode")({ eventId: ev.id, code });
      if (res.data?.ok) { setAppliedCode(res.data); setCodeInput(""); } else setCodeError(res.data?.reason || "That code isn't recognized.");
    } catch (err) {
      setCodeError(err.message || "Couldn't check that code — try again.");
    } finally {
      setCodeBusy(false);
    }
  };
  // Everything still needed, in order: each ticket's picks and answers, then the rules box.
  const checkoutNeeds = !ticketMode ? [] : [
    ...ticketViews.flatMap((v) => [
      ...v.missingGroups.map((g) => ({ ticketKey: v.key, domId: questionDomId(v.key, `g_${g.id}`) })),
      ...v.missing.map((m) => ({ ticketKey: v.key, domId: questionDomId(v.key, m.id) })),
    ]),
    ...(majorRules.length > 0 && !rulesAgreed ? [{ ticketKey: null, domId: "checkout-rules-agree" }] : []),
  ];
  const openKey = openTicketKey !== undefined ? openTicketKey : (ticketViews.find((v) => v.missingGroups.length + v.missing.length > 0)?.key ?? null);
  const goToNeed = (need) => {
    if (need.ticketKey) setOpenTicketKey(need.ticketKey);
    setTimeout(() => document.getElementById(need.domId)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
  };
  // Seats left on a choice for one ticket, after the other tickets in this purchase.
  const choiceLeftFor = (key) => (g, c) => {
    const left = seatsLeft(g, c);
    if (left === Infinity) return Infinity;
    return left - ticketViews.filter((v) => v.key !== key && v.picks[g.id] === c.id).length;
  };
  // Stock left on an add-on for one ticket (null = unlimited).
  const addonBooked = useMemo(() => {
    const out = {};
    (whosGoing || []).forEach((b) => (b.selectedRentals || []).forEach((r) => {
      if (r?.id) out[r.id] = (out[r.id] || 0) + (Number.isInteger(r.qty) && r.qty > 0 ? r.qty : 1);
    }));
    return out;
  }, [whosGoing]);
  const addonLeftFor = (key) => (item) => {
    const stock = Number.isInteger(item.quantity) && item.quantity >= 0 ? item.quantity : null;
    if (stock == null) return null;
    const others = ticketViews.reduce((s, v) => s + (v.key !== key ? v.addons[item.id] || 0 : 0), 0);
    return Math.max(0, stock - (addonBooked[item.id] || 0) - others);
  };
  const ticketPayload = () => ticketViews.map((v) => ({
    key: v.key,
    selections: v.picks,
    addons: Object.entries(v.addons).map(([id, qty]) => ({ id, qty })),
    answers: v.answers,
  }));
  const isPaidEvent = ticketMode ? orderTicketsCents + orderAddonsCents > 0 : isPaidSingle;

  const toggleDependent = (id) =>
    setSelectedDependentIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : (guardianPlaying ? 1 : 0) + prev.length < MAX_ATTENDEES_PER_BOOKING ? [...prev, id] : prev
    );
  // 2026-10-24: vouchers come in two kinds now — dollar balances (no
  // `kind`) and gifted free entries (kind "freeEntry": one person, any
  // price). Of the ones that cover this booking, use the one expiring
  // soonest; if none covers, show the biggest one with a "why not" note.
  const voucherCovers = (v) =>
    v.kind === "freeEntry"
      ? attendeeCount === 1 && entryPriceCents > 0
      : entryPriceCents > 0 && v.amountCents >= entryPriceCents * attendeeCount;
  const voucherExpiryMs = (v) => (v.expiresAt?.toDate ? v.expiresAt.toDate().getTime() : Infinity);
  const voucherPool = ticketMode ? [] : (fieldVouchers || []);
  const coveringVouchers = voucherPool.filter(voucherCovers).sort((a, b) => voucherExpiryMs(a) - voucherExpiryMs(b));
  const bestFieldVoucher = coveringVouchers[0] || (voucherPool.length > 0
    ? [...voucherPool].sort((a, b) => (b.kind === "freeEntry" ? 1 : 0) - (a.kind === "freeEntry" ? 1 : 0) || b.amountCents - a.amountCents)[0]
    : null);
  const voucherCoversCost = !!bestFieldVoucher && voucherCovers(bestFieldVoucher);
  const bestVoucherIsFreeEntry = bestFieldVoucher?.kind === "freeEntry";
  const usingVoucher = applyVoucher && voucherCoversCost;
  // Skins only ride along on a booking that goes through Stripe: hidden on
  // voucher-paid and $0 bookings (no payment to attach them to — the
  // Appearance screen sells them there instead).
  // Also hidden on an event that comes with its own skin (ePerk below).
  const perkSkin = eventPerkSkin(ev.id);
  const skinAddonOn = !perkSkin && isPaidEvent && !usingVoucher && !myBooking && !salesClosed && !ev.canceled;
  const [checkoutOpenedInfo, setCheckoutOpenedInfo] = useState(false);
  // The Stripe Checkout URL, once the waiver is saved and the session is
  // created. The player opens it with a second tap on "Continue to
  // Payment" (a real link), so no tab is ever opened while work is still
  // in flight — see proceedToBook.
  const [pendingCheckoutUrl, setPendingCheckoutUrl] = useState(null);
  // Whether the player has tapped "Continue to Payment" yet. Switches the
  // bottom bar from that button to "Confirming Payment…".
  const [paymentTabOpened, setPaymentTabOpened] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [showAttendees, setShowAttendees] = useState(false);
  const myBookingCode = useBookingCode(myBooking ? user?.uid : null, ev.id);
  // A parent's child-only booking shows the kids who are actually playing,
  // not the parent who booked them.
  // Host turned attendance off: only the player's own friends, no totals.
  const hideAttendance = attendanceHidden(ev);
  const whosGoingEntries = hideAttendance ? friendBookings(whosGoing, friendUids) : (whosGoing || []).flatMap((b) =>
    b.guardianPlaying === false && Array.isArray(b.attendees)
      ? b.attendees.filter((a) => a?.kind === "minor").map((a, i) => ({ uid: `${b.uid}-child-${i}`, callsign: a.callsign || "Player", avatarUrl: null }))
      : [b]
  );
  const interestedEntries = hideAttendance ? [] : whosInterested;
  const [shareState, setShareState] = useState(null); // "copied" briefly, to confirm the clipboard fallback

  // Soft cap: reservations never lock. Past the cap we just tell the player
  // up top that the field may still say yes — payment is always accepted.
  const capacityReached = !!ev.maxCapacity && (ev.bookedCount || 0) >= ev.maxCapacity && !myBooking && !salesClosed && !ev.canceled;
  // Waivers still to sign for this booking, in the order they're shown:
  // a Major's venue waiver first, then the event's own (2026-11-28). Each is
  // its own step in the waiver sheet.
  const venueWaiverOn = hasVenueWaiver(ev);
  const pendingWaiverKinds = [
    venueWaiverOn && (!venueSignature || selectedDependents.some((d) => !signedVenueDependentIds.includes(d.id))) ? "venue" : null,
    ev.waiver && (!signature || selectedDependents.some((d) => !signedDependentIds.includes(d.id))) ? "event" : null,
  ].filter(Boolean);
  const waiverBlocking = pendingWaiverKinds.length > 0;
  // Signing after booking (Phase C4, 2026-12-10): a guest-checkout ticket,
  // or any booking made before a waiver was signed, still needs the
  // booker's signature and one per booked child before the player can play.
  // Booked children come from the booking's tickets (attendeePicks), or its
  // attendeeDetails for older bookings.
  const [bookedKidIds, setBookedKidIds] = useState([]);
  const [signingAfterBooking, setSigningAfterBooking] = useState(false);
  // A guest ticket bought by another adult: their answers and agreements
  // were filled in by the buyer (registrations {uid}_self .answeredBy).
  const [answeredForMe, setAnsweredForMe] = useState(null);
  useEffect(() => {
    if (!myBooking || (myBooking.source !== "guest" && myBooking.source !== "import") || !user?.uid) { setAnsweredForMe(null); return; }
    let live = true;
    fetchMyAnswers(ev.id, user.uid)
      .then(({ regs }) => {
        const r = regs?.[SELF_KEY];
        if (!live) return;
        if (!r?.answeredBy || r.agreementsConfirmedAt) { setAnsweredForMe(null); return; }
        const agrees = [];
        for (const s of Array.isArray(ev.registration?.sections) ? ev.registration.sections : []) {
          for (const q of s.questions || []) if (q?.type === "agree" && r.answers?.[q.id] === true) agrees.push(q.label || "Agreement");
        }
        if (r.ackedForYou?.guardianOnSite) agrees.push("I'll be on site with my child for the whole event.");
        if (r.ackedForYou?.fullFace) agrees.push("My child will wear full face protection.");
        setAnsweredForMe(agrees.length ? { by: r.answeredBy, agrees } : null);
      })
      .catch(() => {});
    return () => { live = false; };
  }, [!!myBooking, myBooking?.source, user?.uid, ev.id]);
  const myBookingPickKeys = Array.isArray(myBooking?.attendeePicks) ? myBooking.attendeePicks.map((pk) => pk?.key).join(",") : "";
  useEffect(() => {
    if (!myBooking || !user?.uid || !(ev.waiver || hasVenueWaiver(ev))) { setBookedKidIds([]); return; }
    if (myBookingPickKeys) { setBookedKidIds(myBookingPickKeys.split(",").filter((k) => k && k !== SELF_KEY)); return; }
    if ((myBooking.attendeeCount || 1) <= 1 && myBooking.guardianPlaying !== false) { setBookedKidIds([]); return; }
    let live = true;
    fetchMyAnswers(ev.id, user.uid)
      .then(({ booking, detailIds }) => { if (live) setBookedKidIds(bookingTicketKeys(booking, detailIds).filter((k) => k !== SELF_KEY)); })
      .catch(() => {});
    return () => { live = false; };
  }, [!!myBooking, myBookingPickKeys, myBooking?.attendeeCount, myBooking?.guardianPlaying, user?.uid, ev.id, !!ev.waiver]);
  const bookedDependents = dependents.filter((d) => bookedKidIds.includes(d.id));
  const pendingAfterKinds = myBooking ? [
    venueWaiverOn && (!venueSignature || bookedDependents.some((d) => !signedVenueDependentIds.includes(d.id))) ? "venue" : null,
    ev.waiver && (!signature || bookedDependents.some((d) => !signedDependentIds.includes(d.id))) ? "event" : null,
  ].filter(Boolean) : [];
  const needsWaiverAfterBooking = !!myBooking && !ev.canceled && !bookingClosed && pendingAfterKinds.length > 0;
  // Who the open waiver sheet is signing for.
  const sheetDependents = signingAfterBooking ? bookedDependents : selectedDependents;
  // Snapshot of the steps when the sheet opened, so a step's own signature
  // landing mid-flow can't renumber "Step 1 of 2".
  const [waiverQueue, setWaiverQueue] = useState([]);
  const [waiverStepTotal, setWaiverStepTotal] = useState(0);
  const currentWaiverKind = waiverQueue[0] || null;
  const venueDisplayName = ev.venueWaiver?.venueName || ev.venueName || "Venue";
  const currentWaiver = currentWaiverKind === "venue" ? ev.venueWaiver : currentWaiverKind === "event" ? ev.waiver : null;
  const openWaiverSheet = () => {
    setSigningAfterBooking(false);
    setWaiverQueue(pendingWaiverKinds);
    setWaiverStepTotal(pendingWaiverKinds.length);
    setScrolledToEnd(false);
    setAgreed(false);
    setSignError("");
    setShowWaiver(true);
  };
  const openWaiverAfterBooking = () => {
    setSigningAfterBooking(true);
    setWaiverQueue(pendingAfterKinds);
    setWaiverStepTotal(pendingAfterKinds.length);
    setScrolledToEnd(false);
    setAgreed(false);
    setSignError("");
    setShowWaiver(true);
  };
  // Writes the "I'm not playing" acknowledgement docs, if any are missing,
  // right before the booking call (both proceed paths below).
  const ensureAbsentAcks = async () => {
    if (!needsAbsentTick) return;
    await signAbsentAck({
      uid: user.uid,
      eventId: ev.id,
      fieldId: ev.fieldId ?? null,
      hostOwnerId: ev.hostOwnerId ?? null,
      signedName: legalName.trim() || profile?.callsign || "Guardian",
      dependents: absentKidsTodo.map((d) => ({ id: d.id, fullName: d.fullName })),
    });
  };
  // An unclaimed field has no owner on Atlas to see or honor a booking —
  // block new ones here regardless of price, the same way the backend
  // now does (bookFreeEvent/createBookingCheckout). Gated on fieldsLoading
  // so this never flashes true during the brief window before useFields()
  // resolves.
  const fieldUnclaimed = !fieldsLoading && !!field && !field.ownerId;
  // Payout readiness (2026-11-10). fields/{id}.bookingsLive is a server-owned
  // mirror of the field owner's Stripe payout status (syncFieldBookingsLiveOn*
  // Cloud Functions) — the player app can't read owners/{uid} itself. When
  // it's true, every event at that field gets the green "Bookings are now
  // open" banner (per Michael: the visible sign a field has set up payouts).
  // When a claimed field hasn't finished payouts yet, paid events show a
  // blue "finishing setup" banner and a grayed button instead of a Reserve
  // tap that can only fail. Free events don't need payouts (bookFreeEvent
  // never checks), so they stay bookable. Majors are hosted by an organizer
  // (hostOwnerId), not the field, so they're out of scope here.
  const fieldHostedEvent = !(ev.isMajor && ev.hostOwnerId);
  const fieldBookingsLive = fieldHostedEvent && !!field?.bookingsLive;
  const eventMayCost = basePriceCents > 0
    || (priceOptions?.choices || []).some((ch) => (ch.priceCents || 0) > 0)
    || rentalsCents > 0;
  const awaitingPayoutSetup = fieldHostedEvent && !fieldsLoading && !!field?.ownerId && !field.bookingsLive
    && eventMayCost && !myBooking && !ev.canceled && !salesClosed
    // bookEventWithVoucher never touches Stripe, so a player holding credit
    // for this field keeps the normal Reserve/Redeem button.
    && !bestFieldVoucher;

  // Extracted so both a normal "Reserve This Event" tap AND a just-completed
  // waiver signature can trigger the same real booking action — signing is
  // now step one of booking, not a separate standalone thing on this page.
  const proceedToBook = async () => {
    setBookingBusy(true);
    setBookingError("");
    setPendingCheckoutUrl(null);
    // Grabbed once, up front, for either path — best-effort only (resolves
    // to null rather than blocking or failing booking if location isn't
    // available or granted). The server decides whether it's actually
    // close enough and whether this is even a first-ever booking; this is
    // just the one thing only the client can supply, and it applies to a
    // walk-on paying at the gate in cash just as much as one booking free.
    const location = await (locationPromiseRef.current || getQuickLocation());
    try {
      await ensureAbsentAcks();
      if (isPaidEvent) {
        const url = ticketMode
          ? await createBookingCheckout(ev.id, null, location, [], attendeeDependentIds, null, guardianPlaying, skinAddonOn ? skinPickRequest(skinPick) : null, youthAcks, ticketPayload(), orderDiscountCents > 0 ? appliedCode.key : null)
          : await createBookingCheckout(ev.id, selectedChoiceId, location, selectedRentalPicks, attendeeDependentIds, sentGroupPicks, guardianPlaying, skinAddonOn ? skinPickRequest(skinPick) : null, youthAcks);
        // Two-tap checkout (2026-10-14). This used to pre-open a blank tab
        // at tap time and point it at Stripe once the URL came back. On
        // some phones, opening that tab backgrounded Atlas and paused it
        // before the waiver save or this call finished, leaving the player
        // on a blank tab with no waiver on file. Now nothing opens until
        // all the work is done: the URL is held here and the player taps
        // "Continue to Payment" (a plain target=_blank link, its own fresh
        // gesture, so no popup blocker gets in the way).
        setPendingCheckoutUrl(url);
        setPaymentTabOpened(false);
        setCheckoutOpenedInfo(true);
        setBookingBusy(false);
      } else {
        if (ticketMode) await bookEvent(user.uid, profile, ev, null, location, attendeeDependentIds, null, guardianPlaying, youthAcks, ticketPayload());
        else await bookEvent(user.uid, profile, ev, selectedChoice, location, attendeeDependentIds, sentGroupPicks, guardianPlaying, youthAcks);
        setBookingBusy(false);
      }
    } catch (err) {
      // Every HttpsError createBookingCheckout/bookFreeEvent actually
      // throw (failed-precondition, already-exists, not-found,
      // invalid-argument, unauthenticated) is already a complete,
      // player-facing sentence — "This field hasn't finished payment
      // setup yet.", "This event is full.", "Waiver must be signed
      // before booking.", etc. Surfacing those beats a one-size-fits-all
      // "try again" that can't tell a player whether retrying will ever
      // help. Only truly unexpected failures (offline, functions/internal,
      // functions/unavailable, or anything with no message at all) fall
      // back to the generic text, since those aren't written to be shown.
      const errCode = String(err.code || "").replace(/^functions\//, "");
      const knownFriendlyCode = ["failed-precondition", "already-exists", "not-found", "invalid-argument", "unauthenticated"].includes(errCode);
      console.error("booking failed:", err.code || err.message || err);
      if (hasCappedChoice) setSeatsRefresh((n) => n + 1); // a choice may have just filled up
      if (appliedCode && /code/i.test(err.message || "")) setAppliedCode(null);
      setBookingError(
        knownFriendlyCode && err.message
          ? err.message
          : (isPaidEvent ? "Couldn't start checkout — try again." : "Couldn't reserve this event — try again.")
      );
      setBookingBusy(false);
    }
  };

  // Redeems the best-fit field voucher instead of going through
  // bookEvent/createBookingCheckout — no Stripe involved at all here, so
  // there's no checkout tab to open and no webhook to wait on, and no
  // platform fee gets added either (the player already paid one, on the
  // original canceled booking). A successful call means the booking
  // already exists by the time this returns. A voucher that doesn't
  // cover this event's ticket price throws failed-precondition with a
  // message that's safe to show as-is.
  //
  // Split the same way proceedToBook is: this half does the actual work
  // with no gating re-checks, so handleSign below can resume straight
  // into it right after a waiver signature saves without racing the
  // `signature` prop's own listener catching up.
  const proceedToRedeemVoucher = async () => {
    if (!bestFieldVoucher) return;
    setBookingBusy(true);
    setBookingError("");
    const location = await (locationPromiseRef.current || getQuickLocation());
    try {
      await ensureAbsentAcks();
      await redeemVoucher(ev.id, bestFieldVoucher.id, selectedChoiceId, location, attendeeDependentIds, sentGroupPicks, guardianPlaying, youthAcks);
      setBookingBusy(false);
    } catch (err) {
      console.error("voucher redemption failed:", err.code || err.message || err);
      if (hasCappedChoice) setSeatsRefresh((n) => n + 1);
      setBookingError(err.message || "Couldn't apply that voucher — try again, or book normally.");
      setBookingBusy(false);
    }
  };

  // The single primary-action handler for the bottom bar's one button —
  // this is the "one flow" unification: applying a voucher isn't a
  // separate action anymore, it's a toggle (applyVoucher/usingVoucher)
  // that this same Reserve/Redeem button reacts to at the moment it's
  // tapped, exactly like a real checkout's "apply promo code" would feed
  // into its one "Complete Purchase" button rather than needing a second
  // button of its own.
  const handlePrimaryAction = () => {
    if (choiceMissing) return; // button is already disabled for this case — just a defensive no-op
    if (nobodySelected) {
      setBookingError("Pick who's attending — tick yourself, a child, or both.");
      return;
    }
    if (checkoutNeeds.length > 0) {
      setBookingError("");
      goToNeed(checkoutNeeds[0]);
      return;
    }
    if (selectedDependents.length > 0 && !hasGuardianPhone) {
      setBookingError("Add a 10-digit phone number (with area code) in My Account to book with a child — the field needs a number to reach you.");
      return;
    }
    if (youthMissing) {
      setBookingError(needsOnSiteTick && !guardianOnSiteTick
        ? `${guardianBandKids[0].callsign || "Your child"} needs their legal guardian on site. Tick "I'll be on site for the whole event" above.`
        : "Tick the full face protection box above to continue.");
      return;
    }
    if (absentMissing) {
      setBookingError("Tick \"I'm not playing\" above to book for your child only.");
      return;
    }
    if (usingVoucher) {
      if (waiverBlocking) {
        setPendingVoucherRedeem(true);
        openWaiverSheet();
        return;
      }
      proceedToRedeemVoucher();
      return;
    }
    setPendingVoucherRedeem(false); // defensive — a stale voucher-toggle-on-waiver-open shouldn't hijack a normal Reserve
    if (waiverBlocking) {
      openWaiverSheet();
      return;
    }
    proceedToBook();
  };

  const handleCancel = async () => {
    // Defensive, not just the UI gate above — this function should never
    // silently cancel a paid booking, regardless of how it gets called.
    if (myBooking?.paid) return;
    setBookingBusy(true);
    try {
      await cancelBooking(user.uid, ev.id);
      setConfirmCancel(false);
    } catch (err) {
      setBookingError("Couldn't cancel — try again.");
    } finally {
      setBookingBusy(false);
    }
  };

  const handleShare = async () => {
    const result = await shareContent(ev.title, `${ev.title} at ${ev.fieldName} — ${formatDate(ev.date, ev.endDate)}.`);
    if (result === "copied") {
      setShareState("copied");
      setTimeout(() => setShareState(null), 2000);
    }
  };

  // Pulled straight from the account, not typed — this is what makes it
  // meaningful as a security measure: a player can only ever sign as
  // themselves, never anyone else, because there's nowhere to type a
  // different name.
  const legalName = profile?.firstName && profile?.lastName ? `${profile.firstName} ${profile.lastName}` : profile?.callsign || "";

  const handleWaiverScroll = (e) => {
    const el = e.target;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 20) setScrolledToEnd(true);
  };

  const handleSign = async () => {
    if (!legalName.trim() || !agreed || !user || !currentWaiver) return;
    setSigning(true);
    setSignError("");
    try {
      await signWaiver({
        uid: user.uid,
        eventId: ev.id,
        fieldId: ev.fieldId ?? null,
        hostOwnerId: ev.hostOwnerId ?? null,
        signedName: legalName.trim(),
        waiverVersion: currentWaiver.version,
        dependents: sheetDependents.map((d) => ({ id: d.id, fullName: d.fullName })),
        kind: currentWaiverKind,
        venueName: currentWaiverKind === "venue" ? venueDisplayName : null,
      });
      // More than one waiver: move on to the next step instead of booking.
      if (waiverQueue.length > 1) {
        setWaiverQueue((q) => q.slice(1));
        setScrolledToEnd(false);
        setAgreed(false);
        setSigning(false);
        return;
      }
      setShowWaiver(false);
      // Already booked: signing is all there is to do.
      if (signingAfterBooking) {
        setSigningAfterBooking(false);
        if (answeredForMe) {
          confirmMyAgreements(ev.id).then(() => setAnsweredForMe(null)).catch((err) => console.error("confirmMyAgreements:", err));
        }
        return;
      }
      // Signing is step one of booking now, not a standalone action —
      // proceed straight into the real booking (or voucher redemption,
      // whichever this signature was actually for) the moment the
      // signature saves, rather than making the player tap a second time.
      if (pendingVoucherRedeem) {
        setPendingVoucherRedeem(false);
        await proceedToRedeemVoucher();
      } else {
        await proceedToBook();
      }
    } catch (err) {
      setSignError("Couldn't save your signature — try again.");
    } finally {
      setSigning(false);
    }
  };

  const eSales = (
    <>
          {salesCutLabel && !bookingClosed && !ev.canceled && (
            salesCutPassed ? (
              <div className="p-4" style={{ background: T.panel, border: `1px solid ${T.line}`, borderRadius: 6 }}>
                <p className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>Ticket sales closed {salesCutLabel}.</p>
                <p className="text-[12px] mt-1" style={{ ...body, color: T.ashDim }}>
                  {myBooking ? "You're booked — your ticket and check-in code work as normal." : "The organizer isn't taking new bookings for this event, including at the gate."}
                </p>
              </div>
            ) : (
              <div className="p-3 flex items-center gap-2" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                <CalendarDays size={15} color={T.ashDim} />
                <p className="text-[12px]" style={{ ...body, color: T.ashDim }}>Ticket sales close {salesCutLabel}.</p>
              </div>
            )
          )}
    </>
  );
  const eCapacity = (
    <>
          {capacityReached && (
            <div className="p-4" style={{ background: "rgba(21,84,184,0.08)", border: `1px solid ${T.accent}`, borderRadius: 6 }}>
              <div className="text-[13px] font-semibold mb-1" style={{ ...display, color: T.accent }}>Event capacity reached</div>
              <p className="text-[12px] leading-relaxed" style={{ ...body, color: T.ashDim }}>
                Reservations are still open, but this event has hit its listed capacity. Reach out to the field owner — the field may allow additional bookings.
              </p>
            </div>
          )}
    </>
  );
  const eOpen = (
    <>
          {awaitingPayoutSetup ? (
            <div className="p-4" style={{ background: "rgba(21,84,184,0.08)", border: `1px solid ${T.accent}`, borderRadius: 6 }}>
              <p className="text-[13px] font-medium" style={{ ...body, color: T.accent }}>
                Bookings aren't open yet — this field is finishing its payment setup on Atlas.
              </p>
            </div>
          ) : !ev.canceled && (ev.bookingOpensAt || (fieldBookingsLive && !salesClosed)) && (
            ev.bookingOpensAt && localDateStr() < ev.bookingOpensAt ? (
              <div className="p-4" style={{ background: "rgba(21,84,184,0.08)", border: `1px solid ${T.accent}`, borderRadius: 6 }}>
                <p className="text-[13px] font-medium" style={{ ...body, color: T.accent }}>
                  Bookings will begin starting {formatDate(ev.bookingOpensAt)}.
                </p>
              </div>
            ) : (
              <div className="p-4 flex items-center gap-2" style={{ background: "rgba(52,211,153,0.08)", border: `1px solid ${T.good}`, borderRadius: 6 }}>
                <Check size={15} color={T.good} />
                <p className="text-[13px] font-medium" style={{ ...body, color: T.good }}>
                  Bookings are now open for this event.
                </p>
              </div>
            )
          )}
    </>
  );
  const eCanceled = (
    <>
          {ev.canceled && (
            <div className="p-4" style={{ background: "rgba(188,51,39,0.1)", border: `1px solid ${T.alert}`, borderRadius: 6 }}>
              <div className="text-[13px] font-semibold mb-1" style={{ ...display, color: T.alert }}>This event has been canceled</div>
              <p className="text-[12px] leading-relaxed" style={{ ...body, color: T.ashDim }}>The field owner has canceled this event. If you had reserved or were interested, no action is needed on your end.</p>
            </div>
          )}
    </>
  );
  const eStatus = (
    <>
          {statusLabel && field?.notes && (
            <div className="p-4" style={{ background: "rgba(240,85,74,0.1)", border: `1px solid ${T.alert}`, borderRadius: 6 }}>
              <div className="text-[12px] font-semibold mb-1" style={{ ...display, color: T.alert }}>{statusLabel}</div>
              <p className="text-[12px] leading-relaxed" style={{ ...body, color: T.ashDim }}>{field.notes}</p>
            </div>
          )}
    </>
  );
  const eWhen = (
    <>
          <div className="p-4 flex flex-col gap-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <div className="flex gap-3 items-start">
              <Calendar size={17} color={T.ashDim} className="mt-0.5" />
              <div>
                <div className="text-[14px] font-medium" style={{ ...body, color: T.ash }}>{formatDate(ev.date, ev.endDate)}</div>
                {(ev.startTime || ev.endTime) && (
                  <div className="text-[12px]" style={{ ...mono, color: T.ashDim }}>
                    {formatTimeStr(ev.startTime)}{ev.endTime ? ` – ${formatTimeStr(ev.endTime)}` : ""}
                  </div>
                )}
              </div>
            </div>
            {/* Organizer row (2027-01-02, Michael): a Major's organizer, right in
                the top card, opening the organizer page. */}
            {ev.isMajor && ev.hostName && (
              <>
                <div className="h-px" style={{ background: T.line }} />
                <button onClick={onOpenOrganizer || undefined} className="flex gap-3 items-center text-left w-full" disabled={!onOpenOrganizer}>
                  <Flag size={17} color={T.ashDim} className="flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-[14px] font-medium truncate" style={{ ...body, color: T.ash }}>{ev.hostName}</div>
                    <div className="text-[12px]" style={{ ...body, color: T.ashFaint }}>Organizer</div>
                  </div>
                  {onOpenOrganizer && <ChevronRight size={16} color={T.ashFaint} className="flex-shrink-0" />}
                </button>
              </>
            )}
            <div className="h-px" style={{ background: T.line }} />
            <button onClick={onOpenField} className="flex gap-3 items-start text-left" disabled={!field}>
              <MapPin size={17} color={T.ashDim} className="mt-0.5" />
              <div>
                <div className="text-[14px] font-medium" style={{ ...body, color: T.ash }}>{ev.fieldName}<ClaimedBadge claimed={field?.ownerId} size={14} /></div>
                {ev.isMajor
                  ? ([ev.venueCity, ev.venueState].filter(Boolean).length > 0 && <div className="text-[12px]" style={{ ...body, color: T.ashFaint }}>{[ev.venueCity, ev.venueState].filter(Boolean).join(", ")}</div>)
                  : (field?.city && <div className="text-[12px]" style={{ ...body, color: T.ashFaint }}>{field.city}</div>)}
              </div>
            </button>
            {ev.interestCount > 0 && !hideAttendance && (
              <>
                <div className="h-px" style={{ background: T.line }} />
                <button onClick={() => setShowAttendees(true)} className="flex gap-3 items-center text-left w-full">
                  <Heart size={17} color={T.ashDim} />
                  <div className="text-[14px] font-medium flex-1" style={{ ...body, color: T.ash }}>
                    {ev.interestCount} {ev.interestCount === 1 ? "player" : "players"} interested
                  </div>
                  <ChevronRight size={16} color={T.ashFaint} />
                </button>
              </>
            )}
          </div>
    </>
  );
  const eOrganizer = (
    <>
          {(ev.hostName || eventLinkPills.length > 0 || (ev.isMajor && onToggleFollowHost)) && (
            <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <Eyebrow>Organizer</Eyebrow>
              {/* Organizer page (2027-01-01): a Major's organizer card opens it. */}
              {ev.hostName && (ev.isMajor && ev.hostOwnerId && onOpenOrganizer ? (
                <button onClick={onOpenOrganizer} className="w-full flex items-center gap-3 text-left">
                  {ev.hostLogoUrl && (
                    <div className="flex items-center justify-center flex-shrink-0" style={{ width: 36, height: 36, borderRadius: 8, background: "#002C48" }}>
                      <img src={ev.hostLogoUrl} alt="" style={{ maxWidth: 28, maxHeight: 28, objectFit: "contain" }} />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="text-[14px] font-medium truncate" style={{ ...body, color: T.ash }}>{ev.hostName}</div>
                    <div className="text-[12px]" style={{ ...body, color: T.accent }}>See all their events</div>
                  </div>
                  <ChevronRight size={16} color={T.ashFaint} />
                </button>
              ) : (
                <div className="text-[14px] font-medium" style={{ ...body, color: T.ash }}>{ev.hostName}</div>
              ))}
              {eventLinkPills.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {eventLinkPills.map((l) => (
                    <a key={l.url} href={l.url} target="_blank" rel="noreferrer noopener"
                      className="px-3 py-1.5 text-[12px] font-semibold"
                      style={{ ...body, border: `1px solid ${T.line}`, color: T.accent, borderRadius: T.rPill }}>
                      {l.label}
                    </a>
                  ))}
                </div>
              )}
              {/* Follow alerts (2027-01-01): Majors are followed by organizer. */}
              {ev.isMajor && ev.hostOwnerId && onToggleFollowHost && (
                <div className="mt-3">
                  <FollowAlertButton following={followingHost} onToggle={onToggleFollowHost} name={ev.hostName || "this organizer"} />
                </div>
              )}
            </div>
          )}
    </>
  );
  const eDetails = (
    <>
          {ev.description && (
            <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <Eyebrow>Event Details</Eyebrow>
              <p className="text-[13px] leading-relaxed" style={{ ...body, color: T.ashDim }}>{ev.description}</p>
            </div>
          )}
    </>
  );
  const eMap = (
    <>
          <MapCard sets={mapSets} onOpen={() => setMapViewerOpen(true)} />
    </>
  );
  const eYouth = (
    <>
          {/* A field event shows this inside FieldFacts below; a Major has no field. */}
          {ev.isMajor && youthRulesSummary(youth) && (
            <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <Eyebrow>Age &amp; Safety</Eyebrow>
              <div className="text-[13px]" style={{ ...body, color: T.ash }}>{youthRulesSummary(youth)}</div>
            </div>
          )}
    </>
  );
  const ePacking = (
    <>
          {/* Packing List (Majors, 2026-11-28): public preview before booking, the player's own checklist after. */}
          {ev.isMajor && hasPackingList(ev) && !ev.canceled && (
            myBooking && user
              ? <PackingListCard ev={ev} list={ev.packingList} user={user} myBooking={myBooking} />
              : <PackingListPreview list={ev.packingList} />
          )}
    </>
  );
  const eSchedule = (
    <>
          <ScheduleSection ev={ev} Eyebrow={Eyebrow} />
    </>
  );
  const eRules = (
    <>
          {majorRules.length > 0 && (
            <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <Eyebrow>Event Rules</Eyebrow>
              {venueRules.length > 0 && (
                <p className="text-[11px] mb-2" style={{ ...body, color: T.ashFaint }}>Event rules take priority where they differ from the field&rsquo;s rules.</p>
              )}
              <ul className="text-[12px] leading-relaxed pl-4" style={{ ...body, color: T.ashDim, listStyle: "disc" }}>
                {majorRules.map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            </div>
          )}
    </>
  );
  const eVenueRules = (
    <>
          {venueRules.length > 0 && (
            <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <Eyebrow>Field Rules · {venueField.name}</Eyebrow>
              <ul className="text-[12px] leading-relaxed pl-4" style={{ ...body, color: T.ashDim, listStyle: "disc" }}>
                {venueRules.map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            </div>
          )}
    </>
  );
  const eChrono = (
    <>
          {(majorChrono.length > 0 || venueChrono.length > 0) && (
            <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <Eyebrow>{majorChrono.length > 0 ? "Chrono Limits" : `Chrono Limits · ${venueField.name}`}</Eyebrow>
              <ChronoGrid items={majorChrono.length > 0 ? majorChrono : venueChrono} />
            </div>
          )}
    </>
  );
  const eLocation = (
    <>
          <LocationCard
            label="Event Location"
            name={ev.venueName || field?.name}
            claimed={!ev.venueName && !!field?.ownerId}
            // A Major's address is usually street-only on the event; append city/
            // state so the directions link (which searches by this text when
            // there are no coordinates) lands in the right town. fullAddress
            // skips the append when the address already names the city (e.g.
            // an address copied from an Atlas field).
            address={ev.isMajor
              ? fullAddress({ address: ev.address, city: [ev.venueCity, ev.venueState].filter(Boolean).join(", ") })
              : (ev.address || fullAddress(field))}
            lat={typeof ev.lat === "number" ? ev.lat : field?.lat}
            lng={typeof ev.lng === "number" ? ev.lng : field?.lng}
          />
    </>
  );
  const eGoing = (
    <>
          {!whosGoingLoading && whosGoingEntries.length > 0 && (
            <button onClick={() => setShowAttendees(true)} className="p-4 text-left w-full" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <Eyebrow>{hideAttendance ? "Friends Going" : `Who's Going (${whosGoingEntries.length})`}</Eyebrow>
              <div className="flex flex-wrap gap-2 mt-1">
                {whosGoingEntries.slice(0, 12).map((b) => (
                  b.avatarUrl ? (
                    <div key={b.uid} title={b.callsign} className="w-9 h-9" style={{ backgroundImage: `url("${b.avatarUrl}")`, backgroundSize: "cover", backgroundPosition: "center", borderRadius: 999, border: `1px solid ${T.line}` }} />
                  ) : (
                    <div key={b.uid} title={b.callsign} className="w-9 h-9 flex items-center justify-center text-[12px] font-semibold" style={{ ...display, background: T.panelAlt, borderRadius: 999, color: T.ash }}>
                      {b.callsign.charAt(0).toUpperCase()}
                    </div>
                  )
                ))}
                {whosGoingEntries.length > 12 && (
                  <div className="w-9 h-9 flex items-center justify-center text-[11px] font-semibold" style={{ ...body, background: T.panelAlt, borderRadius: 999, color: T.ashFaint }}>
                    +{whosGoingEntries.length - 12}
                  </div>
                )}
              </div>
            </button>
          )}
    </>
  );
  const bGroups = (
    <>
          {!ticketMode && activeGroups.length > 0 && !myBooking && !salesClosed && !ev.canceled && !fieldUnclaimed && activeGroups.map((g) => (
            <div key={g.id} className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd, outline: missingGroup?.id === g.id ? `1.5px solid ${T.accent}` : "none", outlineOffset: -1 }}>
              <Eyebrow>{groupTitle(g)}{g.required ? "" : " (optional)"}</Eyebrow>
              <div className="flex flex-wrap gap-2">
                {g.choices.map((c) => {
                  const picked = groupPicks[g.id] === c.id;
                  const left = seatsLeft(g, c);
                  const unavailable = !picked && left < attendeeCount;
                  const extra = c.priceCents > 0 ? ` +${fmtCents(c.priceCents)}` : "";
                  return (
                    <button
                      key={c.id}
                      disabled={unavailable}
                      onClick={() => setGroupPicks((prev) => {
                        const next = { ...prev };
                        if (picked) { if (!g.required) delete next[g.id]; } else { next[g.id] = c.id; }
                        return pruneInactivePicks(next);
                      })}
                      className="px-3 py-2 text-[12px] font-semibold"
                      style={{ ...body, color: picked ? T.inverse : T.ashDim, background: picked ? T.cta : T.panelAlt, borderRadius: 999, opacity: unavailable ? 0.45 : 1 }}
                    >
                      {c.label}{extra}{unavailable ? (left === 0 ? " — Full" : hideAttendance ? " — Not enough spots" : ` — ${left} left`) : ""}
                    </button>
                  );
                })}
              </div>
              {missingGroup?.id === g.id && (
                <p className="text-[11px] mt-2" style={{ ...body, color: T.accent }}>Choose one to continue.</p>
              )}
            </div>
          ))}
    </>
  );
  const bPrice = (
    <>
          {priceOptions?.choices?.length > 0 && !myBooking && !salesClosed && !ev.canceled && !fieldUnclaimed && (
            <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd, outline: choiceMissing ? `1.5px solid ${T.accent}` : "none", outlineOffset: -1 }}>
              <Eyebrow>{priceOptions.label}{priceOptions.required ? "" : " (optional)"}</Eyebrow>
              <div className="flex flex-wrap gap-2">
                {priceOptions.choices.map((c) => {
                  const picked = selectedChoiceId === c.id;
                  const priceLabel = c.priceCents === 0 ? "Free" : c.priceCents % 100 === 0 ? `$${c.priceCents / 100}` : `$${(c.priceCents / 100).toFixed(2)}`;
                  return (
                    <button
                      key={c.id}
                      onClick={() => setSelectedChoiceId(picked ? (priceOptions.required ? c.id : null) : c.id)}
                      className="px-3 py-2 text-[12px] font-semibold"
                      style={{ ...body, color: picked ? T.inverse : T.ashDim, background: picked ? T.cta : T.panelAlt, borderRadius: 999 }}
                    >
                      {c.label} — {priceLabel}
                    </button>
                  );
                })}
              </div>
              {choiceMissing && (
                <p className="text-[11px] mt-2" style={{ ...body, color: T.accent }}>Choose one to continue.</p>
              )}
            </div>
          )}
    </>
  );
  const bAttending = (
    <>
          {dependents.length > 0 && !myBooking && !salesClosed && !ev.canceled && !fieldUnclaimed && (
            <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <Eyebrow>Who's attending?</Eyebrow>
              <div className="flex flex-col gap-2 mt-1">
                {(() => {
                  // Unticking yourself = book only the kids (you're not playing).
                  const selfAtMax = !includeSelf && selectedDependents.length >= MAX_ATTENDEES_PER_BOOKING;
                  const selfDisabled = bookingBusy || selfAtMax;
                  return (
                    <button
                      onClick={() => setIncludeSelf((v) => !v)}
                      disabled={selfDisabled}
                      className="flex items-center gap-3 p-2 text-left"
                      style={{ background: includeSelf ? T.tintGood : T.panelAlt, borderRadius: 6, opacity: selfDisabled && !includeSelf ? 0.55 : 1 }}
                    >
                      <div className="w-5 h-5 flex items-center justify-center flex-shrink-0" style={{ borderRadius: 5, border: `1.5px solid ${includeSelf ? T.good : T.line}`, background: includeSelf ? T.good : "transparent" }}>
                        {includeSelf && <Check size={13} color={T.inverse} strokeWidth={3} />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>You</div>
                        <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>
                          {selfAtMax ? `Max ${MAX_ATTENDEES_PER_BOOKING} per booking` : includeSelf ? "Playing" : "Not playing — booking only for your child"}
                        </div>
                      </div>
                    </button>
                  );
                })()}
                {dependents.map((d) => {
                  const reason = dependentBlockReason(d) || (!hasGuardianPhone ? "Add a 10-digit phone number in My Account first" : null);
                  const picked = selectedDependentIds.includes(d.id) && !reason;
                  const atMax = !picked && attendeeCount >= MAX_ATTENDEES_PER_BOOKING;
                  const disabled = !!reason || atMax || bookingBusy;
                  return (
                    <button
                      key={d.id}
                      onClick={() => toggleDependent(d.id)}
                      disabled={disabled}
                      className="flex items-center gap-3 p-2 text-left"
                      style={{ background: picked ? T.tintGood : T.panelAlt, borderRadius: 6, opacity: disabled && !picked ? 0.55 : 1 }}
                    >
                      <div className="w-5 h-5 flex items-center justify-center flex-shrink-0" style={{ borderRadius: 5, border: `1.5px solid ${picked ? T.good : T.line}`, background: picked ? T.good : "transparent" }}>
                        {picked && <Check size={13} color={T.inverse} strokeWidth={3} />}
                      </div>
                      <ChildAvatar id={d.avatar} size={28} />
                      <div className="flex-1 min-w-0">
                        <div className="text-[13px] font-medium truncate" style={{ ...body, color: T.ash }}>{d.callsign || d.fullName}</div>
                        {(reason || atMax) && (
                          <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>{reason || `Max ${MAX_ATTENDEES_PER_BOOKING} per booking`}</div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
              {attendeeCount > 1 && !ticketMode && (
                <p className="text-[12px] mt-3" style={{ ...body, color: T.ashDim }}>
                  {attendeeCount} tickets{entryPriceCents + rentalsCents > 0 ? ` · ${fmtCents(allInNow.totalCents)} total${addedFeeCents > 0 ? `, including the ${fmtCents(addedFeeCents)} Atlas Fee` : ""}` : ""}. Children's tickets are the same price.
                </p>
              )}
              {!guardianPlaying && selectedDependents.length > 0 && (
                <p className="text-[12px] mt-2" style={{ ...body, color: T.ashDim }}>
                  No ticket for you. Check {selectedDependents.length === 1 ? (selectedDependents[0].callsign || "them") : "them"} in with your code before you leave, or the field can check them in by name. The field will have your phone number.
                </p>
              )}
              {nobodySelected && (
                <p className="text-[12px] mt-2" style={{ ...body, color: T.accent }}>Pick who's attending.</p>
              )}
              {needsOnSiteTick && (
                <button
                  onClick={() => setGuardianOnSiteTick((v) => !v)}
                  disabled={bookingBusy}
                  className="w-full flex items-start gap-3 p-2 mt-3 text-left"
                  style={{ background: guardianOnSiteTick ? T.tintGood : T.panelAlt, borderRadius: 6 }}
                >
                  <div className="w-5 h-5 mt-0.5 flex items-center justify-center flex-shrink-0" style={{ borderRadius: 5, border: `1.5px solid ${guardianOnSiteTick ? T.good : T.line}`, background: guardianOnSiteTick ? T.good : "transparent" }}>
                    {guardianOnSiteTick && <Check size={13} color={T.inverse} strokeWidth={3} />}
                  </div>
                  <div className="text-[12px]" style={{ ...body, color: T.ash }}>
                    I'll be on site for the whole event. Ages {youth.minAgeWithGuardian}–{youth.minAge - 1} need their legal guardian on site ({guardianBandKids.map((d) => d.callsign || d.fullName).join(", ")}).
                  </div>
                </button>
              )}
              {needsFullFaceTick && (
                <button
                  onClick={() => setFullFaceTick((v) => !v)}
                  disabled={bookingBusy}
                  className="w-full flex items-start gap-3 p-2 mt-2 text-left"
                  style={{ background: fullFaceTick ? T.tintGood : T.panelAlt, borderRadius: 6 }}
                >
                  <div className="w-5 h-5 mt-0.5 flex items-center justify-center flex-shrink-0" style={{ borderRadius: 5, border: `1.5px solid ${fullFaceTick ? T.good : T.line}`, background: fullFaceTick ? T.good : "transparent" }}>
                    {fullFaceTick && <Check size={13} color={T.inverse} strokeWidth={3} />}
                  </div>
                  <div className="text-[12px]" style={{ ...body, color: T.ash }}>
                    I understand {fullFaceKids.map((d) => d.callsign || d.fullName).join(" and ")} must wear full face protection. Required here for players under {youth.fullFaceUnderAge}.
                  </div>
                </button>
              )}
              {needsAbsentTick && (
                <button
                  onClick={() => setAbsentTick((v) => !v)}
                  disabled={bookingBusy}
                  className="w-full flex items-start gap-3 p-2 mt-2 text-left"
                  style={{ background: absentTick ? T.tintGood : T.panelAlt, borderRadius: 6 }}
                >
                  <div className="w-5 h-5 mt-0.5 flex items-center justify-center flex-shrink-0" style={{ borderRadius: 5, border: `1.5px solid ${absentTick ? T.good : T.line}`, background: absentTick ? T.good : "transparent" }}>
                    {absentTick && <Check size={13} color={T.inverse} strokeWidth={3} />}
                  </div>
                  <div className="text-[12px]" style={{ ...body, color: T.ash }}>
                    <div className="font-semibold mb-1">I'm not playing</div>
                    <div style={{ color: T.ashDim }}>{guardianAbsentNoticeText(ev.venueName || ev.fieldName || field?.name)}</div>
                  </div>
                </button>
              )}
            </div>
          )}
    </>
  );
  const bTickets = (
    <>
          {ticketMode && user && !myBooking && !salesClosed && !ev.canceled && !checkoutOpenedInfo && ticketViews.map((v) => (
            <TicketCard
              key={v.key}
              index={v.index}
              ticket={v}
              open={openKey === v.key}
              onOpen={() => setOpenTicketKey(v.key)}
              onClose={() => setOpenTicketKey(null)}
              groups={activeGroupsFor(selectionGroups, v.picks)}
              groupTitle={groupTitle}
              picks={v.picks}
              onPick={(g, choiceId) => updTicket(v.key, (d) => {
                const next = { ...(d.picks || {}), ...v.picks };
                if (choiceId) next[g.id] = choiceId; else delete next[g.id];
                return { ...d, picks: prunePicks(selectionGroups, next) };
              })}
              choiceLeft={choiceLeftFor(v.key)}
              hideLeft={hideAttendance}
              catalog={rentalCatalog}
              addons={v.addons}
              onAddonQty={(id, qty) => updTicket(v.key, (d) => {
                const next = { ...(d.addons || {}) };
                if (qty > 0) next[id] = qty; else delete next[id];
                return { ...d, addons: next };
              })}
              addonLeft={addonLeftFor(v.key)}
              roleKeys={v.roleKeys}
              roleLabel={v.roleLabel}
              reg={regForm}
              showing={v.showing}
              answers={v.answers}
              onAnswer={(id, value) => updTicket(v.key, (d) => {
                const next = { ...(d.answers || {}) };
                if (value === undefined) delete next[id]; else next[id] = value;
                return { ...d, answers: next };
              })}
              copy={v.index > 0 && regForm && copyIds.size > 0 ? {
                on: v.copying,
                from: ticketViews[0].key === SELF_KEY ? "yours" : ticketViews[0].name,
                ids: copyIds,
                count: v.showing.filter((s) => copyIds.has(s.question.id)).length,
                // Turning it off keeps the copied answers, now editable here.
                onToggle: () => updTicket(v.key, (d) => (d.copy ? { ...d, copy: false, answers: { ...v.answers } } : { ...d, copy: true })),
              } : null}
              missingGroups={v.missingGroups}
              missing={v.missing}
              entryCents={v.entryCents}
              summary={v.summary}
              disabled={bookingBusy}
            />
          ))}
    </>
  );
  const bCode = (
    <>
          {ticketMode && user && !myBooking && !salesClosed && !ev.canceled && !checkoutOpenedInfo && ticketViews.length > 0 && orderTicketsCents + orderAddonsCents + orderDiscountCents > 0 && (
            <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <Eyebrow>Discount code</Eyebrow>
              {appliedCode ? (
                <div className="flex items-center gap-3">
                  <Check size={16} color={T.good} />
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-semibold" style={{ ...body, color: T.ash }}>{appliedCode.code} · {appliedCode.label}</div>
                    <div className="text-[11px]" style={{ ...body, color: T.ashDim }}>
                      {orderDiscountCents > 0 ? `−${fmtCents(orderDiscountCents)}` : "No discount on this order"}
                      {discountApplied?.clamped ? " · orders can't go below $1.50" : ""}
                    </div>
                  </div>
                  <button onClick={() => setAppliedCode(null)} disabled={bookingBusy} className="text-[12px] font-semibold" style={{ ...body, color: T.accent }}>Remove</button>
                </div>
              ) : (
                <>
                  <div className="flex gap-2">
                    <input value={codeInput} onChange={(e) => { setCodeInput(e.target.value.toUpperCase()); setCodeError(""); }}
                      onKeyDown={(e) => { if (e.key === "Enter") applyCode(); }}
                      placeholder="Enter code" autoCapitalize="characters" autoCorrect="off" spellCheck={false} maxLength={30}
                      className="flex-1 min-w-0 px-3 py-2 text-[13px] outline-none"
                      style={{ ...body, color: T.ash, background: T.panelAlt, border: `1px solid ${codeError ? T.alert : T.line}`, borderRadius: 6 }} />
                    <button onClick={applyCode} disabled={codeBusy || !codeInput.trim()} className="px-4 text-[13px] font-semibold"
                      style={{ ...body, color: T.inverse, background: T.cta, borderRadius: 999, opacity: codeBusy || !codeInput.trim() ? 0.5 : 1 }}>
                      {codeBusy ? "…" : "Apply"}
                    </button>
                  </div>
                  {codeError && <p className="text-[12px] mt-2" style={{ ...body, color: T.alert }}>{codeError}</p>}
                </>
              )}
            </div>
          )}
    </>
  );
  const bRulesAgree = (
    <>
          {ticketMode && user && !myBooking && !salesClosed && !ev.canceled && !checkoutOpenedInfo && ticketViews.length > 0 && majorRules.length > 0 && (
            <button id="checkout-rules-agree" onClick={() => setRulesAgreed((x) => !x)} disabled={bookingBusy}
              className="w-full p-4 flex items-start gap-3 text-left"
              style={{ background: rulesAgreed ? T.tintGood : T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <div className="w-5 h-5 mt-0.5 flex items-center justify-center flex-shrink-0" style={{ borderRadius: 5, border: `1.5px solid ${rulesAgreed ? T.good : T.line}`, background: rulesAgreed ? T.good : "transparent" }}>
                {rulesAgreed && <Check size={13} color={T.inverse} strokeWidth={3} />}
              </div>
              <div className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>
                I have read and agree to the event rules{ticketViews.length > 1 ? " for everyone on this booking" : ""}.
              </div>
            </button>
          )}
    </>
  );
  const bAnswers = (
    <>
          {ev.isMajor && myBooking && user && !ev.canceled && (
            <MyAnswersCard ev={ev} user={user} dependents={dependents} salesClosed={salesCutPassed} eventOver={bookingClosed} organizerName={ev.hostName} />
          )}
    </>
  );
  const bCheckIn = (
    <>
          {myBooking && myBookingCode && !isPast && !ev.canceled && (
            <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <Eyebrow>Check-in Code</Eyebrow>
              <div className="text-[22px] font-semibold mt-1" style={{ ...mono, color: T.ash, letterSpacing: "0.1em" }}>{formatBookingCode(myBookingCode)}</div>
              <p className="text-[11px] mt-1" style={{ ...body, color: T.ashFaint }}>
                {myBooking.guardianPlaying === false
                  ? `Give this code to ${(myBooking.attendees || []).filter((a) => a.kind === "minor").map((a) => a.callsign).join(" and ") || "your child"} — they can give it at check-in without you there. It checks in everyone on this booking.`
                  : (myBooking.attendees?.length || 0) > 1
                  ? "If your QR won't scan, give this code at check-in. It checks in your whole party — your child can use it too."
                  : "If your QR won't scan, give this code at check-in."}
              </p>
            </div>
          )}
    </>
  );
  const bParty = (
    <>
          {(myBooking?.attendees?.length > 1 || (myBooking?.guardianPlaying === false && myBooking?.attendees?.length > 0)) && (
            <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <Eyebrow>{myBooking.guardianPlaying === false ? `Booked For (${myBooking.attendees.length})` : `Your Party (${myBooking.attendees.length})`}</Eyebrow>
              <div className="flex flex-col gap-1 mt-1">
                {myBooking.attendees.map((a, i) => (
                  <div key={i} className="text-[13px]" style={{ ...body, color: T.ash }}>
                    {a.callsign}{a.kind === "minor" ? " · child" : ""}{a.fullFace ? " · full face required" : ""}{a.guardianOnSite ? " · guardian on site" : ""}
                  </div>
                ))}
              </div>
              <p className="text-[11px] mt-2" style={{ ...body, color: T.ashFaint }}>
                {myBooking.guardianPlaying === false
                  ? "You're not playing. Your check-in QR or the check-in code covers them — scan before you leave, or give them the code."
                  : "One check-in QR covers everyone."}
              </p>
            </div>
          )}
    </>
  );
  const bVoucher = (
    <>
          {bestFieldVoucher && !myBooking && !salesClosed && !ev.canceled && (entryPriceCents > 0 || choiceMissing) && (
            voucherCoversCost ? (
              // A toggle, not a second action button — applying the
              // voucher is now a single step inside the one Reserve/
              // Redeem flow below, the same way a real checkout's promo-
              // code field feeds into its one "Complete Purchase" button
              // rather than needing a purchase button of its own.
              <button
                onClick={() => setApplyVoucher((v) => !v)}
                disabled={bookingBusy}
                className="w-full p-4 flex items-center gap-3 text-left"
                style={{ background: usingVoucher ? T.tintGood : T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd, outline: usingVoucher ? `1.5px solid ${T.good}` : "none", outlineOffset: -1 }}
              >
                <div className="w-5 h-5 flex-shrink-0 flex items-center justify-center" style={{ borderRadius: 5, border: `1.5px solid ${usingVoucher ? T.good : T.line}`, background: usingVoucher ? T.good : "transparent" }}>
                  {usingVoucher && <Check size={13} color={T.inverse} strokeWidth={3} />}
                </div>
                <Ticket size={16} color={T.good} className="flex-shrink-0" />
                <div className="text-[12px] font-medium flex-1 min-w-0" style={{ ...body, color: T.ash }}>
                  {bestVoucherIsFreeEntry
                    ? "Apply my free entry for this field — covers this event in full, no fee"
                    : `Apply my ${bestFieldVoucher.amountCents % 100 === 0 ? `$${bestFieldVoucher.amountCents / 100}` : `$${(bestFieldVoucher.amountCents / 100).toFixed(2)}`} voucher for this field — covers this event in full, no fee`}
                </div>
              </button>
            ) : (
              // Exists but doesn't fully cover this particular selection
              // (e.g. a pricier event, or a Price Options choice that
              // pushed the cost up) — v1 doesn't combine a voucher with a
              // card charge, so it's just not offered here, but the
              // player should still know why their voucher isn't showing
              // up as usable rather than wondering where it went.
              <div className="p-3 flex items-center gap-2" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                <Ticket size={14} color={T.ashFaint} className="flex-shrink-0" />
                <p className="text-[11px]" style={{ ...body, color: T.ashFaint }}>
                  {bestVoucherIsFreeEntry
                    ? (attendeeCount > 1
                        ? "You have a free entry for this field. It covers one person, so it can't be used when booking more than one attendee — it's still saved for later."
                        : "You have a free entry for this field — pick an option above and it'll cover it.")
                    : `You have a ${bestFieldVoucher.amountCents % 100 === 0 ? `$${bestFieldVoucher.amountCents / 100}` : `$${(bestFieldVoucher.amountCents / 100).toFixed(2)}`} voucher for this field, but it doesn't cover this event's price — it's still saved for a future event here.`}
                </p>
              </div>
            )
          )}
    </>
  );
  const bWaiverDue = (
    <>
          {needsWaiverAfterBooking && (
            <div className="p-3" style={{ background: T.panel, border: `1px solid ${T.alert}`, borderRadius: 6 }}>
              <div className="flex items-center gap-2 mb-1">
                <FileSignature size={15} color={T.alert} />
                <div className="text-[13px] font-semibold" style={{ ...display, color: T.ash }}>
                  {pendingAfterKinds.length > 1 ? "Sign your waivers — required to play" : "Sign your waiver — required to play"}
                </div>
              </div>
              <p className="text-[12px] mb-2" style={{ ...body, color: T.ashDim }}>
                {bookedDependents.length > 0
                  ? `You're booked. Sign for yourself and for ${bookedDependents.map((d) => d.callsign || d.fullName).join(" and ")} before the event, or check-in will be held up.`
                  : "You're booked. Sign before the event, or check-in will be held up."}
              </p>
              <button
                onClick={openWaiverAfterBooking}
                className="w-full py-2.5 text-[13px] font-semibold"
                style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill }}
              >
                {pendingAfterKinds.length > 1 ? "Sign Waivers" : "Sign Waiver"}
              </button>
            </div>
          )}
    </>
  );
  const bWaiver = (
    <>
          {(ev.waiver || venueWaiverOn) && !needsWaiverAfterBooking && (
            (!venueWaiverOn || venueSignature) && (!ev.waiver || signature) ? (
              <div className="p-3 flex items-center gap-2" style={{ background: "rgba(52,211,153,0.08)", border: `1px solid ${T.good}`, borderRadius: 6 }}>
                <Check size={15} color={T.good} />
                <div className="text-[12px] font-medium" style={{ ...body, color: T.ash }}>
                  {venueWaiverOn && ev.waiver ? "Venue and event waivers" : "Waiver"} signed as {(signature || venueSignature).signedName}
                </div>
              </div>
            ) : !salesClosed && (
              <div className="p-3 flex items-center gap-2" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                <FileSignature size={15} color={T.ashDim} />
                <div className="text-[12px]" style={{ ...body, color: T.ashDim }}>
                  {venueWaiverOn && ev.waiver
                    ? `This event requires two signed waivers — the ${venueDisplayName} venue waiver and the event waiver. You'll sign both when you reserve.`
                    : "This event requires a signed waiver — you'll sign it when you reserve."}
                </div>
              </div>
            )
          )}
    </>
  );
  const bTeam = (
    <>
          {teamTicketsSlot}
    </>
  );
  const eAbout = (
    <>
          {field?.about && (
            <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <Eyebrow>About {field.name}</Eyebrow>
              <p className="text-[13px] leading-relaxed" style={{ ...body, color: T.ashDim }}>{field.about}</p>
            </div>
          )}
    </>
  );
  const ePatch = (
    <>
          {ev.checkInPatch?.imageUrl && (
            <div className="p-4 flex items-center gap-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <button onClick={() => setShowPatchViewer(true)} className="w-14 h-14 flex-shrink-0 flex items-center justify-center overflow-hidden" style={{ background: T.panelAlt, borderRadius: T.rPill }}>
                <img src={ev.checkInPatch.imageUrl} alt={ev.checkInPatch.name} className="w-full h-full" style={{ objectFit: "cover" }} />
              </button>
              <div className="flex-1">
                <Eyebrow>Check-In Reward</Eyebrow>
                <div className="text-[13px] font-semibold" style={{ ...display, color: T.ash }}>{ev.checkInPatch.name}</div>
                <p className="text-[11px]" style={{ ...body, color: T.ashFaint }}>You'll earn this automatically once you're checked in at this event.</p>
              </div>
            </div>
          )}
    </>
  );
  // Trying the skin on leaves this page, so the half-filled ticket goes with
  // it and comes back on exit (restoreDraft). Off once a checkout exists.
  const previewPerk = onPreviewPerk && !bookingBusy && !pendingCheckoutUrl && !checkoutOpenedInfo
    ? (id) => onPreviewPerk(id, { eventId: ev.id, selectedDependentIds, includeSelf, guardianOnSiteTick, fullFaceTick, absentTick, ticketData, openTicketKey, rulesAgreed, appliedCode })
    : null;
  const ePerk = (
    <>
          {perkSkin && !ev.canceled && (myBooking || !salesClosed) && (
            <EventPerkCard eventId={ev.id} booked={!!myBooking} owned={ownedSkinsHere} equipped={savedTheme === perkSkin.id} onEquip={onEquipLook} onPreview={previewPerk} />
          )}
    </>
  );
  const eFacts = (
    <>
          {/* DEMO/PLACEHOLDER DATA — not scraped or owner-provided yet.
              Kept here for showcase purposes per explicit request; swap for
              real field-owner-entered data once that flow exists. */}
          <FieldFacts
            field={ev.isMajor ? { rentals: ev.rentals } : field}
            rentalsOnly={!!ev.isMajor}
            rentalPick={{
              options: !ticketMode && rentalOptions.length > 0 && !myBooking && !salesClosed && !ev.canceled && !usingVoucher && !fieldUnclaimed ? rentalOptions : [],
              quantities: rentalQty,
              caps: rentalCaps,
              hideLeft: hideAttendance,
              onSetQty: setRentalCount,
            }}
          />
    </>
  );
  const bSkins = (
    <>
          {skinAddonOn && !fieldUnclaimed && !checkoutOpenedInfo && user && (
            <SkinAddonPanel owned={ownedSkinsHere} value={skinPick} onChange={setSkinPick} />
          )}
    </>
  );
  const eSource = (
    <>
          {ev.sourceUrl && (
            <a
              href={ev.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="p-4 flex items-center justify-between"
              style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}
            >
              <span className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>View original listing</span>
              <ArrowRight size={16} color={T.ashDim} />
            </a>
          )}
    </>
  );
  const eHero = (
        <div className={wide ? "relative overflow-hidden" : "h-60 relative"} style={{ ...heroStyle(ev.imageUrl || field?.imageUrl, ev.id || ev.title), ...(wide ? { height: 300, borderRadius: T.rHero } : {}) }}>
          {heroImageUrl && (
            <button
              onClick={() => setHeroViewerOpen(true)}
              aria-label="View banner full size"
              className="absolute inset-0 w-full h-full"
              style={{ background: "transparent", cursor: "zoom-in" }}
            />
          )}
          {T.heroMotif === "radar" && (
            // Night Ops radar motif — dark mode only, matches the concept
            // artboard's Event Detail hero. Purely decorative.
            <svg width="300" height="300" viewBox="0 0 300 300" style={{ position: "absolute", left: "50%", top: -20, transform: "translateX(-50%)", opacity: 0.3, pointerEvents: "none" }}>
              <circle cx="150" cy="150" r="140" stroke={T.motifColor} strokeWidth="1" strokeDasharray="2 7" fill="none" />
              <circle cx="150" cy="150" r="98" stroke={T.motifColor} strokeWidth="1" strokeDasharray="2 7" fill="none" opacity="0.7" />
              <circle cx="150" cy="150" r="56" stroke={T.motifColor} strokeWidth="1" fill="none" opacity="0.5" />
            </svg>
          )}
          {!wide && <div className="absolute top-0 left-0 right-0 flex items-center justify-between px-5 pt-3">
            <button onClick={onBack} className={`w-9 h-9 flex items-center justify-center ${embedded ? "invisible" : ""}`} style={{ background: T.onImageFill, border: T.onImageBorder, backdropFilter: T.onImageBlur, WebkitBackdropFilter: T.onImageBlur, borderRadius: T.rPill, boxShadow: "0 2px 8px rgba(0,0,0,0.18)" }}>
              <ChevronLeft color={T.ash} size={19} />
            </button>
            <div className="flex gap-2">
              <button onClick={onToggleFavorite} className="w-9 h-9 flex items-center justify-center transition-transform duration-100 active:scale-90" style={{ background: T.onImageFill, border: T.onImageBorder, backdropFilter: T.onImageBlur, WebkitBackdropFilter: T.onImageBlur, borderRadius: T.rPill, boxShadow: "0 2px 8px rgba(0,0,0,0.18)" }}>
                <Heart size={17} color={favorited ? T.alert : T.ash} fill={favorited ? T.alert : "none"} />
              </button>
              <button onClick={handleShare} className="w-9 h-9 flex items-center justify-center transition-transform duration-100 active:scale-90" style={{ background: T.onImageFill, border: T.onImageBorder, backdropFilter: T.onImageBlur, WebkitBackdropFilter: T.onImageBlur, borderRadius: T.rPill, boxShadow: "0 2px 8px rgba(0,0,0,0.18)" }}>
                {shareState === "copied" ? <Check size={17} color={T.good} /> : <Share2 size={16} color={T.ash} />}
              </button>
            </div>
          </div>}
          {heroImageUrl && (
            <div className="absolute bottom-4 right-5 w-8 h-8 flex items-center justify-center pointer-events-none" style={{ background: T.onImageFill, border: T.onImageBorder, backdropFilter: T.onImageBlur, WebkitBackdropFilter: T.onImageBlur, borderRadius: T.rPill }}>
              <Maximize2 size={14} color={T.ash} />
            </div>
          )}
          <div className={`absolute bottom-4 left-5 ${heroImageUrl ? "right-16" : "right-5"} pointer-events-none`}>
            <div className="flex gap-2 mb-2">
              {eventTypeTag(ev.type) && <Tag>{eventTypeTag(ev.type)}</Tag>}
              {(ev.isMajor || ev.showMajorTag) && <Tag>MAJOR</Tag>}
              {statusLabel && <Tag tone="live">{statusLabel}</Tag>}
            </div>
            <div
              className="text-[24px] font-semibold"
              style={{ ...display, color: "#FFFFFF", textShadow: "0 1px 4px rgba(0,0,0,0.65)", WebkitTextStroke: "0.4px rgba(0,0,0,0.35)" }}
            >
              {ev.title}
            </div>
          </div>
        </div>
  );
  const eViewers = (
    <>
      {mapViewerOpen && mapSets.length > 0 && (
        <MapViewer sets={mapSets} onClose={() => setMapViewerOpen(false)} />
      )}
      {heroViewerOpen && heroImageUrl && (
        <ImageViewer src={heroImageUrl} alt={ev.title || "Event banner"} onClose={() => setHeroViewerOpen(false)} />
      )}
    </>
  );
  const eBar = (
      <div
        className={wide ? "px-5 py-4 flex items-center justify-between gap-3 flex-shrink-0" : "absolute bottom-4 left-4 right-4 px-5 py-3 flex items-center justify-between"}
        style={wide
          ? { background: T.panel, borderRadius: T.rHero, boxShadow: T.shadowLg, border: T.heroBorder }
          : { background: T.glassFill, backdropFilter: T.glassBlur, WebkitBackdropFilter: T.glassBlur, border: T.glassBorder, borderRadius: T.rFloat, boxShadow: T.shadowFloat, zIndex: 1000 }}
      >
        <div>
          {fieldUnclaimed ? (
            <>
              <div className="text-[10px]" style={{ ...body, color: T.ashFaint }}>Booking Unavailable</div>
              <div className="text-[12px] max-w-[180px]" style={{ ...body, color: T.ashDim }}>This field hasn't been claimed by an owner yet.</div>
            </>
          ) : (
            <>
              {ticketMode && !myBooking && ticketViews.length > 0 ? (
                <>
                  <div className="text-[10px]" style={{ ...body, color: T.ashFaint }}>Total</div>
                  <div className="text-[18px] font-semibold" style={{ ...mono, color: T.ash }}>
                    {orderTicketsCents + orderAddonsCents + orderFeeCents > 0 ? fmtCents(orderTicketsCents + orderAddonsCents + orderFeeCents) : "Free"}
                  </div>
                  <div className="text-[10px]" style={{ ...mono, color: T.ashFaint }}>
                    {ticketViews.length} {ticketViews.length === 1 ? "ticket" : "tickets"}{orderFeeCents > 0 ? ` · includes ${fmtCents(orderFeeCents)} Atlas Fee` : ""}{orderDiscountCents > 0 ? ` · ${fmtCents(orderDiscountCents)} off` : ""}
                  </div>
                  {checkoutNeeds.length > 0 && (
                    <div className="text-[10px]" style={{ ...mono, color: T.accent }}>{checkoutNeeds.length} {checkoutNeeds.length === 1 ? "answer" : "answers"} left</div>
                  )}
                </>
              ) : (<>
              {/* Legal review 2026-12-13: the big number is the all-in total
                  (entry x tickets + rentals + the Atlas Fee the player pays),
                  never a lower "before fees" price. */}
              <div className="text-[10px]" style={{ ...body, color: T.ashFaint }}>{!usingVoucher && !choiceMissing && entryPriceCents + rentalsCents > 0 ? "Total" : "Entry Cost"}</div>
              <div className="text-[18px] font-semibold" style={{ ...mono, color: usingVoucher ? T.good : T.ash }}>
                {usingVoucher ? "$0 (voucher)" : choiceMissing ? priceDisplayText : entryPriceCents + rentalsCents > 0 ? fmtCents(allInNow.totalCents) : priceDisplayText}
              </div>
              {!usingVoucher && !choiceMissing && (attendeeCount > 1 || addedFeeCents > 0) && (
                <div className="text-[10px]" style={{ ...mono, color: T.ashFaint }}>
                  {[attendeeCount > 1 ? `${attendeeCount} tickets` : null, addedFeeCents > 0 ? `includes ${fmtCents(addedFeeCents)} Atlas Fee` : null].filter(Boolean).join(" · ")}
                </div>
              )}
              {dayOfPending && !usingVoucher && !myBooking && !isPriceHidden(ev) && (
                <div className="text-[10px]" style={{ ...mono, color: T.ashFaint }}>Prepay price · {dayOfAllInCents > 0 ? `${fmtCents(dayOfAllInCents)}${addedFeeCents > 0 ? " incl. fee" : ""}` : displayPrice(ev.dayOfPrice)} on game day</div>
              )}
              {typeof ev.maxCapacity === "number" && !hideAttendance && (
                <div className="text-[10px]" style={{ ...mono, color: T.ashFaint }}>{ev.bookedCount || 0} / {ev.maxCapacity} reserved</div>
              )}
              </>)}
            </>
          )}
        </div>
        {ev.canceled ? (
          <span className="px-6 py-3 font-semibold text-[13px]" style={{ ...display, color: T.alert, border: `1px solid ${T.alert}`, borderRadius: T.rPill }}>
            Event Canceled
          </span>
        ) : bookingClosed ? (
          <span className="px-6 py-3 font-semibold text-[13px]" style={{ ...display, color: T.ashFaint, border: `1px solid ${T.line}`, borderRadius: T.rPill }}>
            Event Ended
          </span>
        ) : salesCutPassed && !myBooking ? (
          <span className="px-6 py-3 font-semibold text-[13px]" style={{ ...display, color: T.ashFaint, border: `1px solid ${T.line}`, borderRadius: T.rPill }}>
            Ticket Sales Closed
          </span>
        ) : isPriceTBA(ev) && !myBooking ? (
          // priceTBD (2026-12-14): the field hasn't set a price yet, so
          // booking stays closed instead of reading as a free event. The
          // server refuses it too (assertSalesOpen). Clears when the owner
          // saves a price (or ticks Free) in the owner app's event editor.
          <span className="px-6 py-3 font-semibold text-[13px]" style={{ ...display, color: T.ashFaint, border: `1px solid ${T.line}`, borderRadius: T.rPill }}>
            Price Coming Soon
          </span>
        ) : myBooking ? (
          confirmCancel ? (
            myBooking.paid ? (
              // Self-serve cancellation isn't safe to offer yet for a
              // paid booking — the old cancel flow was just a Firestore
              // delete with zero Stripe awareness, meaning a player could
              // cancel and their money would just sit wherever it was
              // paid, with no refund, no voucher, and no signal to either
              // side that anything needed attention. Blocking this
              // outright until the real voucher/refund design exists is
              // safer than quietly letting that happen.
              <div className="px-4 py-3 max-w-xs" style={{ background: T.panel, borderRadius: T.rTight, boxShadow: T.shadowSm }}>
                <p className="text-[12px] mb-2" style={{ ...body, color: T.ashDim }}>
                  Canceling a paid booking isn't self-serve yet. Reach out on Discord and we'll take care of it directly.
                </p>
                <button onClick={() => setConfirmCancel(false)} className="text-[12px] font-medium" style={{ ...body, color: T.accent }}>
                  Never mind
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <button onClick={() => setConfirmCancel(false)} disabled={bookingBusy} className="px-3 py-3 text-[12px] font-medium" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>
                  Never mind
                </button>
                <button onClick={handleCancel} disabled={bookingBusy} className="px-4 py-3 font-semibold text-[13px]" style={{ ...display, background: T.alert, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowSm, opacity: bookingBusy ? 0.6 : 1 }}>
                  {bookingBusy ? "…" : "Cancel Reservation"}
                </button>
              </div>
            )
          ) : (
            <button onClick={() => setConfirmCancel(true)} className="px-6 py-3 font-semibold text-[13px] flex items-center gap-2" style={{ ...display, background: T.good, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowSm }}>
              <Check size={15} /> Reserved
            </button>
          )
        ) : checkoutOpenedInfo ? (
          // Real gap this closes: bookingBusy clears the instant the Stripe
          // tab opens, so without this branch "Reserve This Event" goes right
          // back to being a live, clickable button while myBooking is
          // still null (webhook hasn't landed yet) — nothing stopped a
          // second real charge from an impatient re-tap. The idempotency
          // key on the backend is the actual hard guarantee against that;
          // this is the UI half, so it doesn't even look tappable in the
          // meantime. "Didn't finish, try again?" below is the escape
          // hatch for someone who genuinely canceled on Stripe's page.
          pendingCheckoutUrl && !paymentTabOpened ? (
            <a
              href={pendingCheckoutUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setPaymentTabOpened(true)}
              className="px-6 py-3 font-semibold text-[13px] transition-transform duration-100 active:scale-95"
              style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd }}
            >
              Continue to Payment
            </a>
          ) : (
            <span className="px-6 py-3 font-semibold text-[13px]" style={{ ...display, color: T.ashFaint, border: `1px solid ${T.line}`, borderRadius: T.rPill }}>
              Confirming Payment…
            </span>
          )
        ) : fieldUnclaimed ? (
          <span className="px-6 py-3 font-semibold text-[13px]" style={{ ...display, color: T.ashFaint, border: `1px solid ${T.line}`, borderRadius: T.rPill }}>
            Not Available
          </span>
        ) : awaitingPayoutSetup ? (
          <span className="px-6 py-3 font-semibold text-[13px]" style={{ ...display, color: T.ashFaint, border: `1px solid ${T.line}`, borderRadius: T.rPill }}>
            Bookings Not Open Yet
          </span>
        ) : (
          <button
            onClick={handlePrimaryAction}
            disabled={bookingBusy || choiceMissing || nobodySelected}
            className="px-6 py-3 font-semibold text-[13px] transition-transform duration-100 active:scale-95"
            style={{ ...display, background: usingVoucher ? T.good : T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd, opacity: bookingBusy || choiceMissing || nobodySelected ? 0.6 : 1 }}
          >
            {bookingBusy ? "…" : choiceMissing ? `Choose ${missingGroup ? missingGroup.label : priceOptions.label}` : nobodySelected ? "Pick Who's Attending" : checkoutNeeds.length > 0 ? "Finish Answers" : waiverBlocking ? (pendingWaiverKinds.length > 1 ? "Sign Waivers to Reserve" : "Sign Waiver to Reserve") : usingVoucher ? "Redeem Voucher" : "Reserve This Event"}
          </button>
        )}
      </div>
  );
  const eBarNotes = (
    <>
      {bookingError && (
        <div className={wide ? "flex-shrink-0 mb-2" : "absolute bottom-20 left-0 right-0 px-5"}>
          <p className="text-[12px] text-center py-2" style={{ ...body, color: T.alert, background: T.panel, borderRadius: 4, border: `1px solid ${T.alert}` }}>{bookingError}</p>
        </div>
      )}
      {checkoutOpenedInfo && !myBooking && (
        <div className={wide ? "flex-shrink-0 mb-2" : "absolute bottom-20 left-0 right-0 px-5"}>
          <p className="text-[12px] text-center py-2 px-2" style={{ ...body, color: T.ash, background: T.panel, borderRadius: 4, border: `1px solid ${T.line}` }}>
            {paymentTabOpened
              ? "Complete your payment in the new tab — this page will update on its own once it's confirmed."
              : "Checkout is ready. Tap Continue to Payment to pay securely with Stripe."}
          </p>
          <button
            onClick={() => { setCheckoutOpenedInfo(false); setPendingCheckoutUrl(null); setPaymentTabOpened(false); }}
            className="w-full text-center text-[11px] font-medium mt-1.5"
            style={{ ...body, color: T.accent }}
          >
            Didn't finish, or need to try again?
          </button>
        </div>
      )}
    </>
  );
  const eOverlays = (
    <>
      {showWaiver && currentWaiver && (
        <div
          onClick={() => !signing && setShowWaiver(false)}
          className="fixed inset-0 flex items-end"
          style={{ background: "rgba(0,0,0,0.5)", zIndex: 1500 }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[85vh] overflow-y-auto"
            style={{ background: T.void, borderTopLeftRadius: 16, borderTopRightRadius: 16 }}
          >
            <div className="sticky top-0 px-5 pt-4 pb-3 flex items-center justify-between" style={{ background: T.void, borderBottom: `1px solid ${T.line}` }}>
              <div>
                <h2 className="text-[16px] font-semibold" style={{ ...display, color: T.ash }}>
                  {venueWaiverOn ? (currentWaiverKind === "venue" ? "Venue Waiver" : "Event Waiver") : signingAfterBooking ? "Sign Your Waiver" : "Sign to Reserve"}
                </h2>
                <p className="text-[11px]" style={{ ...body, color: T.ashFaint }}>
                  {waiverStepTotal > 1 ? `Step ${waiverStepTotal - waiverQueue.length + 1} of ${waiverStepTotal} · ` : ""}
                  {currentWaiverKind === "venue" ? `${venueDisplayName} Waiver` : venueWaiverOn ? `${ev.title} Waiver` : `${field?.name || ev.venueName || ev.fieldName} Waiver`}
                </p>
              </div>
              <button onClick={() => !signing && setShowWaiver(false)} className="w-8 h-8 flex items-center justify-center">
                <X size={18} color={T.ashDim} />
              </button>
            </div>
            <div className="px-5 py-4">
              {currentWaiver.isDemo !== false && (
                <span className="inline-block text-[9px] font-semibold px-1.5 py-0.5 mb-3" style={{ ...mono, color: T.ashFaint, border: `1px solid ${T.line}`, borderRadius: T.rPill }}>DEMO DATA</span>
              )}
              <div
                key={currentWaiverKind}
                // A waiver short enough not to scroll counts as read.
                ref={(el) => { if (el && !scrolledToEnd && el.scrollHeight - el.clientHeight < 20) setScrolledToEnd(true); }}
                onScroll={handleWaiverScroll}
                className="text-[12px] leading-relaxed p-3 mb-3"
                style={{ ...body, color: T.ashDim, background: T.panelAlt, borderRadius: 4, maxHeight: 220, overflowY: "auto", whiteSpace: "pre-wrap" }}
              >
                {currentWaiver.text}
              </div>
              {!scrolledToEnd && (
                <p className="text-[11px] mb-3" style={{ ...body, color: T.ashFaint }}>Scroll to the bottom to continue.</p>
              )}
              {scrolledToEnd && (
                <>
                  {signingAfterBooking && answeredForMe && waiverQueue.length === 1 && (
                    <div className="p-3 mb-3 text-[12px] leading-relaxed" style={{ ...body, color: T.ashDim, background: T.panelAlt, borderRadius: 4, border: `1px solid ${T.line}` }}>
                      <div className="text-[10px] font-semibold uppercase mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>
                        Agreed for you by {answeredForMe.by}
                      </div>
                      {answeredForMe.by} bought your ticket and agreed to these for you. Signing confirms you agree to them yourself:
                      <ul className="mt-1.5 pl-4" style={{ listStyle: "disc" }}>
                        {answeredForMe.agrees.map((a, i) => <li key={i}>{a}</li>)}
                      </ul>
                    </div>
                  )}
                  {sheetDependents.length > 0 && (
                    <div className="p-3 mb-3 text-[12px] leading-relaxed" style={{ ...body, color: T.ashDim, background: T.panelAlt, borderRadius: 4, border: `1px solid ${T.line}` }}>
                      <div className="text-[10px] font-semibold uppercase mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>
                        Signing for {sheetDependents.map((d) => d.callsign || d.fullName).join(", ")}
                      </div>
                      {GUARDIAN_NOTICE_TEXT}
                    </div>
                  )}
                  <label className="flex items-start gap-2 mb-3 text-[12px]" style={{ ...body, color: T.ashDim }}>
                    <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5" />
                    {sheetDependents.length > 0 ? "I have read and agree to the terms above, and to the guardian notice." : signingAfterBooking && answeredForMe && waiverQueue.length === 1 ? "I have read and agree to the terms and agreements above." : "I have read and agree to the terms above."}
                  </label>
                  <div className="mb-3">
                    <div className="text-[10px] font-semibold uppercase mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Signing As</div>
                    <div
                      className="px-3 py-2.5 text-[14px] font-medium"
                      style={{ ...display, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: legalName ? T.ash : T.alert }}
                    >
                      {legalName || "Add your name in My Account to sign"}
                    </div>
                    <p className="text-[10px] mt-1" style={{ ...body, color: T.ashFaint }}>
                      Matches your account — this can't be changed here.
                    </p>
                  </div>
                  {signError && <p className="text-[11px] mb-2" style={{ ...body, color: T.alert }}>{signError}</p>}
                  <button
                    onClick={handleSign}
                    disabled={!agreed || !legalName.trim() || signing}
                    className="w-full py-3 text-[13px] font-semibold"
                    style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd, opacity: !agreed || !legalName.trim() || signing ? 0.5 : 1 }}
                  >
                    {waiverQueue.length > 1 ? (signing ? "Signing…" : "Sign & Continue") : signingAfterBooking ? (signing ? "Signing…" : "Sign Waiver") : (signing ? "Signing & Reserving…" : "Sign & Reserve")}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
      {showAttendees && (
        <div
          onClick={() => setShowAttendees(false)}
          className="fixed inset-0 flex items-end"
          style={{ background: "rgba(0,0,0,0.5)", zIndex: 1500 }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[75vh] overflow-y-auto"
            style={{ background: T.void, borderTopLeftRadius: 16, borderTopRightRadius: 16 }}
          >
            <div className="sticky top-0 px-5 pt-4 pb-3 flex items-center justify-between" style={{ background: T.void, borderBottom: `1px solid ${T.line}` }}>
              <h2 className="text-[16px] font-semibold" style={{ ...display, color: T.ash }}>{hideAttendance ? "Friends Going" : "Who's In"}</h2>
              <button onClick={() => setShowAttendees(false)} className="w-8 h-8 flex items-center justify-center">
                <X size={18} color={T.ashDim} />
              </button>
            </div>
            <div className="px-5 py-4">
              {whosGoingLoading || whosInterestedLoading ? (
                <p className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>Loading…</p>
              ) : (
                <>
                  {whosGoingEntries.length > 0 && (
                    <>
                      {!hideAttendance && <Eyebrow>Reserved ({whosGoingEntries.length})</Eyebrow>}
                      <div className="flex flex-col gap-2 mb-5 mt-1">
                        {whosGoingEntries.map((b) => (
                          <div key={b.uid} className="flex items-center gap-3">
                            {b.avatarUrl ? (
                              <div className="w-9 h-9 flex-shrink-0" style={{ backgroundImage: `url("${b.avatarUrl}")`, backgroundSize: "cover", backgroundPosition: "center", borderRadius: 999, border: `1px solid ${T.line}` }} />
                            ) : (
                              <div className="w-9 h-9 flex-shrink-0 flex items-center justify-center text-[13px] font-semibold" style={{ ...display, background: T.panelAlt, borderRadius: 999, color: T.ash }}>
                                {b.callsign.charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div className="text-[14px] font-medium" style={{ ...body, color: T.ash }}>{b.callsign}</div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                  {interestedEntries.length > 0 && (
                    <>
                      <Eyebrow>Interested ({interestedEntries.length})</Eyebrow>
                      <div className="flex flex-col gap-2 mt-1">
                        {interestedEntries.map((p) => (
                          <div key={p.uid} className="flex items-center gap-3">
                            {p.avatarUrl ? (
                              <div className="w-9 h-9 flex-shrink-0" style={{ backgroundImage: `url("${p.avatarUrl}")`, backgroundSize: "cover", backgroundPosition: "center", borderRadius: 999, border: `1px solid ${T.line}` }} />
                            ) : (
                              <div className="w-9 h-9 flex-shrink-0 flex items-center justify-center text-[13px] font-semibold" style={{ ...display, background: T.panelAlt, borderRadius: 999, color: T.ash }}>
                                {p.callsign.charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div className="text-[14px] font-medium" style={{ ...body, color: T.ash }}>{p.callsign}</div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                  {whosGoingEntries.length === 0 && interestedEntries.length === 0 && (
                    <p className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>No one yet.</p>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
      {showPatchViewer && ev.checkInPatch?.imageUrl && (
        <div
          onClick={() => setShowPatchViewer(false)}
          className="fixed inset-0 flex flex-col items-center justify-center px-6"
          style={{ background: "rgba(0,0,0,0.88)", zIndex: 2000 }}
        >
          <button
            onClick={(e) => { e.stopPropagation(); setShowPatchViewer(false); }}
            className="absolute top-6 right-6 w-10 h-10 flex items-center justify-center"
            style={{ background: "rgba(255,255,255,0.15)", borderRadius: 999 }}
          >
            <X size={20} color="#FFFFFF" />
          </button>
          <img
            src={ev.checkInPatch.imageUrl}
            alt={ev.checkInPatch.name}
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: "78%", maxHeight: "55vh", objectFit: "contain" }}
          />
          <div className="text-[17px] font-semibold mt-4" style={{ ...display, color: "#FFFFFF" }}>
            {ev.checkInPatch.name}
          </div>
        </div>
      )}
    </>
  );
  // Desktop (2026-12-27): the event on the left, everything to do with the
  // booking on the right, with the price and Reserve button always in view.
  // Same blocks as the phone page below, so both always offer the same things.
  if (wide) {
    const facts = ev.isMajor ? null : <FieldFacts field={field} only="facts" />;
    return (
      <div className="h-full flex flex-col" style={{ backgroundColor: T.void }}>
        {eViewers}
        <DeskTopBar onBack={embedded ? null : onBack} backLabel="Back" favorited={favorited} onToggleFavorite={onToggleFavorite} onShare={handleShare} shareState={shareState} title={embedded ? null : ev.title} />
        <div className="flex-1 min-h-0 flex">
          <div className="flex-1 min-w-0 overflow-y-auto pl-7 pr-3 pb-8">
            {ev.isMajor && heroImageUrl ? (
              // A Major's banner usually has its own title art, so the title
              // sits beside it instead of on top.
              <div className="flex flex-wrap overflow-hidden" style={{ background: deskFill(T).bg, border: T.heroBorder, borderRadius: T.rHero, boxShadow: T.shadowLg }}>
                <button onClick={() => setHeroViewerOpen(true)} aria-label="View banner full size" className="relative min-w-0" style={{ flex: "1.15 1 380px", minHeight: 280, cursor: "zoom-in", backgroundImage: `url("${heroImageUrl}")`, backgroundSize: "cover", backgroundPosition: "center" }} />
                <div className="min-w-0 p-6 flex flex-col justify-center" style={{ flex: "1 1 280px" }}>
                  <div className="flex flex-wrap gap-2 mb-3">
                    <Tag tone="accentOnFill">MAJOR</Tag>
                    {statusLabel && <Tag tone="live">{statusLabel}</Tag>}
                  </div>
                  <h1 className="text-[28px] font-semibold leading-tight" style={{ ...display, color: deskFill(T).fg, letterSpacing: "-0.02em" }}>{ev.title}</h1>
                  <div className="text-[14px] leading-relaxed mt-2" style={{ ...body, color: deskFill(T).fg, opacity: 0.85 }}>
                    <div>{formatDate(ev.date, ev.endDate)}{ev.startTime ? ` · ${formatTimeStr(ev.startTime)}` : ""}</div>
                    <div>{[ev.venueName || ev.fieldName, ev.venueCity, ev.venueState].filter(Boolean).join(", ")}</div>
                    {ev.hostName && <div>Hosted by {ev.hostName}</div>}
                  </div>
                </div>
              </div>
            ) : eHero}
            <div className="flex flex-col gap-4 mt-4 empty:hidden">{eSales}{eCapacity}{eCanceled}{eStatus}{eOpen}</div>
            <div className="grid gap-4 mt-4 items-start" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
              <div className="flex flex-col gap-4 min-w-0">{eWhen}{ePerk}{eDetails}{eSchedule}{eRules}{eVenueRules}{eGoing}{eOrganizer}{eAbout}{eSource}</div>
              <div className="flex flex-col gap-4 min-w-0">{eMap}{ePacking}{eYouth}{eChrono}{eLocation}{ePatch}{facts}</div>
            </div>
          </div>
          <aside aria-label="Your booking" className="flex-shrink-0 flex flex-col min-h-0 pl-1 pr-7 pb-6" style={{ width: "clamp(330px, 31%, 440px)" }}>
            <div className="min-h-0 overflow-y-auto flex flex-col gap-3 pb-3 px-1">
              {bWaiverDue}{bCheckIn}{bParty}{bAnswers}{bGroups}{bPrice}{bAttending}{bTickets}
              {/* While picking tickets for a Major, add-ons are inside each ticket. */}
              {!(ticketMode && ticketViews.length > 0 && !myBooking && !salesClosed && !ev.canceled) && (
              <FieldFacts
                field={ev.isMajor ? { rentals: ev.rentals } : field}
                rentalsOnly={!!ev.isMajor}
                only="rentals"
                rentalPick={{
                  options: !ticketMode && rentalOptions.length > 0 && !myBooking && !salesClosed && !ev.canceled && !usingVoucher && !fieldUnclaimed ? rentalOptions : [],
                  quantities: rentalQty,
                  caps: rentalCaps,
                  hideLeft: hideAttendance,
                  onSetQty: setRentalCount,
                }}
              />
              )}
              {bCode}{bVoucher}{bWaiver}{bRulesAgree}{bTeam}{bSkins}
            </div>
            <div className="px-1 flex flex-col min-h-0 flex-shrink-0">
              {eBarNotes}
              {eBar}
            </div>
          </aside>
        </div>
        {eOverlays}
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col" style={{ backgroundColor: T.void }}>
      {eViewers}
      <div className="flex-1 overflow-y-auto pb-24">
        {eHero}

        <div className="px-5 mt-4 flex flex-col gap-3">
          {eSales}
          {eCapacity}
          {eOpen}
          {eCanceled}
          {eStatus}
          {eWhen}
          {ePerk}
          {eOrganizer}
          {eDetails}
          {eMap}
          {eYouth}
          {ePacking}
          {eSchedule}
          {eRules}
          {eVenueRules}
          {eChrono}
          {eLocation}
          {eGoing}
          {bGroups}
          {bPrice}
          {bAttending}
          {bTickets}
          {bCode}
          {bRulesAgree}
          {bAnswers}
          {bCheckIn}
          {bParty}
          {bVoucher}
          {bWaiverDue}
          {bWaiver}
          {bTeam}
          {eAbout}
          {ePatch}
          {eFacts}
          {bSkins}
          {eSource}
        </div>
      </div>

      {eBar}
      {eBarNotes}
      {eOverlays}
    </div>
  );
}

// "Unlockable patches here" (2026-10-27): the field's own owner-built
// patches, with how to earn each and the viewer's progress (or a check if
// they already have it). Hidden when the field has none.
function FieldPatchStrip({ rows, signedIn }) {
  const { T, display, body, mono } = useTheme();
  if (!rows || rows.length === 0) return null;
  return (
    <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
      <Eyebrow>Unlockable Patches Here</Eyebrow>
      <div className="flex flex-col gap-3">
        {rows.map(({ patch, owned, paths }) => (
          <div key={patch.grantDocId} className="flex gap-3">
            <img src={patch.imageUrl} alt="" className="w-12 h-12 shrink-0" style={{ objectFit: "contain", filter: owned ? "none" : "grayscale(0.6)", opacity: owned ? 1 : 0.85 }} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-semibold" style={{ ...display, color: T.ash }}>{patch.name}</span>
                {owned && <span className="text-[9px] font-semibold px-1.5 py-0.5" style={{ ...mono, color: T.good, border: `1px solid ${T.good}`, borderRadius: 999 }}>EARNED</span>}
              </div>
              {patch.details && <p className="text-[12px]" style={{ ...body, color: T.ashDim }}>{patch.details}</p>}
              {paths.length === 0 && !owned && <p className="text-[11px]" style={{ ...body, color: T.ashFaint }}>Given out by the field.</p>}
              {!owned && signedIn && paths.map((p, i) => (
                <div key={i} className="mt-1">
                  <div className="flex justify-between text-[11px]" style={body}>
                    <span style={{ color: T.ashDim }}>{i > 0 ? "or " : ""}{p.current.toLocaleString("en-US")} of {p.target.toLocaleString("en-US")} {p.label}</span>
                    <span style={{ ...mono, color: T.ashFaint }}>{p.remaining.toLocaleString("en-US")} to go</span>
                  </div>
                  <div className="h-1 w-full mt-0.5" style={{ background: T.panelAlt, borderRadius: 999 }}>
                    <div className="h-full" style={{ width: `${Math.round((p.current / Math.max(1, p.target)) * 100)}%`, background: T.accent, borderRadius: 999 }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function FieldDetailScreen({ field, fieldEvents, pastFieldEvents, pastHasMore = false, pastLoading = false, onShowMorePast, relocatedField, onBack, onNavigate, onOpenEvent, onOpenField, favorited, onToggleFavorite, fieldsLoading, fieldPatchRows, signedIn, embedded = false, following = false, onToggleFollow = null }) {
  const { T, display, body, mono } = useTheme();
  const isDesktop = useIsDesktop();
  const roomy = useMedia(DESKTOP_SPLIT_QUERY);
  const wide = embedded ? roomy : isDesktop;
  const [showPastEvents, setShowPastEvents] = useState(false);
  const [shareState, setShareState] = useState(null);
  const [heroViewerOpen, setHeroViewerOpen] = useState(false);
  const fieldMapSets = buildMapSets({ field });
  const [mapViewerOpen, setMapViewerOpen] = useState(false);
  const galleryPhotos = galleryOf(field);
  const [galleryIndex, setGalleryIndex] = useState(null);
  const handleShare = async () => {
    const fieldShareUrl = field?.id ? `https://playerapp.airsoftatlas.app/?field=${field.id}` : undefined;
    const result = await shareContent(field?.name, `${field?.name}${field?.city ? ` — ${field.city}` : ""}.`, fieldShareUrl);
    if (result === "copied") {
      setShareState("copied");
      setTimeout(() => setShareState(null), 2000);
    }
  };
  if (!field) {
    // A deep link (?field=<slug>) can land here before useFields()'s
    // real-time listener has resolved its first snapshot — don't flash
    // "not found" while that's still in flight.
    return (
      <div className="h-full flex flex-col items-center justify-center" style={{ backgroundColor: T.void }}>
        <p className="text-[13px]" style={{ ...body, color: T.ashDim }}>
          {fieldsLoading ? "Loading field…" : "Field not found."}
        </p>
        <BottomNav active="home" onNavigate={onNavigate} />
      </div>
    );
  }
  if (field.status === "delisted") {
    // Delisted (2026-11-16): show only the field's name and Atlas's notice.
    // Everything else about the field stays on record but isn't rendered.
    return (
      <div className="h-full flex flex-col" style={{ backgroundColor: T.void }}>
        <div className="flex-1 overflow-y-auto pb-24">
          <div className="px-5 pt-3">
            <button onClick={onBack} className="w-9 h-9 flex items-center justify-center" style={{ background: T.panel, border: `1px solid ${T.line}`, borderRadius: T.rPill }}>
              <ChevronLeft color={T.ash} size={19} />
            </button>
            <div className="text-[24px] font-semibold mt-4" style={{ ...display, color: T.ash }}>{field.name}</div>
            {field.city && <div className="text-[12px] mt-1" style={{ ...mono, color: T.ashFaint }}>{field.city}</div>}
          </div>
          <div className="px-5 mt-5">
            <div className="p-5" style={{ background: "rgba(240,85,74,0.1)", border: `1px solid ${T.alert}`, borderRadius: 6 }}>
              <div className="text-[17px] font-semibold mb-3" style={{ ...display, color: T.ash }}>Atlas isn’t promoting this field</div>
              <p className="text-[13px] leading-relaxed mb-3" style={{ ...body, color: T.ashDim }}>
                Atlas is built to grow the airsoft community: the players, the teams and the fields that host them. We’ve decided not to list or promote {field.name}. In our view, the field’s recent public conduct toward fellow fields and players hasn’t shown the respect and sportsmanship we expect from the fields we work with. Atlas won’t promote fields whose behavior works against the community we’re here to support.
              </p>
              <p className="text-[13px] leading-relaxed mb-3" style={{ ...body, color: T.ashDim }}>Looking for a game in Minnesota?</p>
              <button
                onClick={() => onNavigate("home")}
                className="flex items-center justify-between w-full px-3 py-2"
                style={{ background: T.panelAlt, borderRadius: T.rPill }}
              >
                <span className="text-[12px] font-semibold" style={{ ...display, color: T.ash }}>Browse fields near you</span>
                <ArrowRight size={14} color={T.ashDim} />
              </button>
            </div>
          </div>
        </div>
        <BottomNav active="home" onNavigate={onNavigate} />
      </div>
    );
  }
  const statusLabel = STATUS_LABEL[field.status];
  const links = [
    { label: "Website", url: field.website },
    { label: "Facebook", url: field.facebook },
    { label: "Instagram", url: field.instagram },
    { label: "Discord", url: field.discord },
    { label: "YouTube", url: field.youtube },
    { label: "TikTok", url: field.tiktok },
  ].filter((l) => l.url);

  const fNotes = (
    <>
          {field.notes && (
            <div className="p-4" style={{ background: statusLabel ? "rgba(240,85,74,0.1)" : T.panel, border: `1px solid ${statusLabel ? T.alert : T.line}`, borderRadius: 6 }}>
              <p className="text-[12px] leading-relaxed mb-2" style={{ ...body, color: T.ashDim }}>{field.notes}</p>
              {relocatedField && (
                <button
                  onClick={() => onOpenField(relocatedField)}
                  className="flex items-center justify-between w-full mt-1 px-3 py-2"
                  style={{ background: T.panelAlt, borderRadius: T.rPill }}
                >
                  <span className="text-[12px] font-semibold" style={{ ...display, color: T.ash }}>
                    View events at {relocatedField.name}
                  </span>
                  <ArrowRight size={14} color={T.ashDim} />
                </button>
              )}
            </div>
          )}
    </>
  );
  const fHomeTeam = (
    <>
          {field.homeTeam && (
            <div className="p-4 flex items-center gap-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <div className="w-14 h-14 flex-shrink-0 flex items-center justify-center" style={{ background: T.panelAlt, borderRadius: 4 }}>
                <img
                  src={field.homeTeam.patchUrl}
                  alt={`${field.homeTeam.name} team patch`}
                  className="w-full h-full"
                  style={{ objectFit: "contain" }}
                />
              </div>
              <div className="flex-1">
                <div className="text-[11px] font-medium" style={{ ...body, color: T.ashFaint }}>Home Field Of</div>
                <div className="text-[16px] font-semibold" style={{ ...display, color: T.ash }}>{field.homeTeam.name}</div>
              </div>
            </div>
          )}
    </>
  );
  const fAbout = (
    <>
          {field.about && (
            <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <Eyebrow>About the Field</Eyebrow>
              <p className="text-[13px] leading-relaxed" style={{ ...body, color: T.ashDim }}>{field.about}</p>
            </div>
          )}
    </>
  );
  const fFacts = (
    <>
          <FieldFacts field={field} />
    </>
  );
  const fMap = (
    <>
          <MapCard sets={fieldMapSets} onOpen={() => setMapViewerOpen(true)} />
    </>
  );
  const fGallery = (
    <>
          <GalleryCard photos={galleryPhotos} onOpen={setGalleryIndex} />
    </>
  );
  const fPatches = (
    <>
          <FieldPatchStrip rows={fieldPatchRows} signedIn={signedIn} />
    </>
  );
  const fUpcoming = (
    <>
          <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <Eyebrow>Scheduled Events</Eyebrow>
            {fieldEvents.length === 0 ? (
              field.status === "private-booking" ? (
                <div>
                  <p className="text-[12px] leading-relaxed mb-2" style={{ ...body, color: T.ashFaint }}>
                    This field runs private group bookings rather than public open-play events — reserve directly with them.
                  </p>
                  {field.website && (
                    <a
                      href={field.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between w-full mt-1 px-3 py-2"
                      style={{ background: T.panelAlt, borderRadius: T.rPill }}
                    >
                      <span className="text-[12px] font-semibold" style={{ ...display, color: T.ash }}>Book on their website</span>
                      <ArrowRight size={14} color={T.ashDim} />
                    </a>
                  )}
                </div>
              ) : (
                <p className="text-[12px]" style={{ ...body, color: T.ashFaint }}>No upcoming events loaded for this field yet.</p>
              )
            ) : (
              <div className="flex flex-col">
                {fieldEvents.map((s, i) => (
                  <button
                    key={s.id}
                    onClick={() => onOpenEvent(s)}
                    className="flex items-center gap-3 py-2.5 text-left"
                    style={{ borderTop: i > 0 ? `1px solid ${T.line}` : "none" }}
                  >
                    <div className="w-11 h-11" style={{ ...heroStyle(s.imageUrl || field.imageUrl, s.id || s.title), borderRadius: 4 }} />
                    <div className="flex-1">
                      <div className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>{s.title}</div>
                      <div className="text-[11px]" style={{ ...mono, color: T.ashFaint }}>{formatDate(s.date, s.endDate)}</div>
                    </div>
                    {s.checkInPatch?.imageUrl && (
                      <div
                        className="flex items-center gap-1 pl-1 pr-2 py-0.5 flex-shrink-0"
                        style={{ background: T.panelAlt, borderRadius: T.rPill }}
                        title={`Check-in reward: ${s.checkInPatch.name}`}
                      >
                        <img src={s.checkInPatch.imageUrl} alt="" className="w-4 h-4" style={{ objectFit: "cover", borderRadius: 999 }} />
                        <span className="text-[10px] font-semibold" style={{ ...mono, color: T.ashDim }}>Patch</span>
                      </div>
                    )}
                    {!(isPriceHidden(s) || unclaimedFieldNoPrice(s, field)) && <div className="text-[13px] font-semibold" style={{ ...mono, color: T.accent }}>{isPriceTBA(s) ? "Price TBA" : allInPriceText(s, field, s.price)}</div>}
                  </button>
                ))}
              </div>
            )}
          </div>
    </>
  );
  const fPast = (
    <>
          {pastFieldEvents.length > 0 && (
            <div style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd, overflow: "hidden" }}>
              <button
                onClick={() => setShowPastEvents(!showPastEvents)}
                className="w-full p-4 flex items-center justify-between transition-transform duration-100 active:scale-[0.99]"
              >
                <span className="text-[12px] font-medium" style={{ ...body, color: T.ashFaint }}>
                  Past Events ({pastFieldEvents.length}{pastHasMore ? "+" : ""})
                </span>
                <ChevronRight size={14} color={T.ashFaint} style={{ transform: showPastEvents ? "rotate(90deg)" : "none" }} />
              </button>
              {showPastEvents && (
                <div className="px-4 pb-2" style={{ borderTop: `1px solid ${T.line}` }}>
                  {pastFieldEvents.map((s, i) => (
                    <button
                      key={s.id}
                      onClick={() => onOpenEvent(s)}
                      className="flex items-center gap-3 py-2.5 text-left w-full"
                      style={{ borderTop: i > 0 ? `1px solid ${T.line}` : "none", opacity: 0.65 }}
                    >
                      <div className="w-11 h-11" style={{ ...heroStyle(s.imageUrl || field.imageUrl, s.id || s.title), borderRadius: 4 }} />
                      <div className="flex-1">
                        <div className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>{s.title}</div>
                        <div className="text-[11px]" style={{ ...mono, color: T.ashFaint }}>{formatDate(s.date, s.endDate)}</div>
                      </div>
                    </button>
                  ))}
                  {pastHasMore && onShowMorePast && (
                    <button
                      onClick={onShowMorePast}
                      disabled={pastLoading}
                      className="w-full py-2.5 text-[12px] font-semibold"
                      style={{ ...body, color: T.accent, borderTop: `1px solid ${T.line}`, opacity: pastLoading ? 0.6 : 1 }}
                    >
                      {pastLoading ? "Loading…" : "Show more"}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
    </>
  );
  const fLocation = (
    <>
          <LocationCard label="Field Location" address={fullAddress(field)} lat={field.lat} lng={field.lng} />
    </>
  );
  const fPhone = (
    <>
          {field.phone && (
            <a
              href={`tel:${field.phone.replace(/[^\d+]/g, "")}`}
              className="p-4 flex items-center justify-between"
              style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}
            >
              <span className="flex items-center gap-2 text-[13px] font-medium" style={{ ...mono, color: T.ash }}>
                <Phone size={14} color={T.ashFaint} /> {field.phone}
              </span>
              <span className="text-[11px] font-semibold" style={{ ...display, color: T.accent }}>Call</span>
            </a>
          )}
    </>
  );
  const fLinks = (
    <>
          {links.length > 0 && (
            <div className="flex flex-col gap-2">
              {links.map((l) => (
                <a
                  key={l.label}
                  href={l.url}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-3 font-medium text-[13px] text-center"
                  style={{ ...body, border: `1px solid ${T.line}`, color: T.ash, borderRadius: T.rPill }}
                >
                  {l.label}
                </a>
              ))}
            </div>
          )}
    </>
  );
  const fHero = (
        <div className={wide ? "relative flex-shrink-0 overflow-hidden" : "h-60 relative"} style={{ ...heroStyle(field.imageUrl, field.id), ...(wide ? { height: 300, borderRadius: T.rHero } : {}) }}>
          {field.imageUrl && (
            <button
              onClick={() => setHeroViewerOpen(true)}
              aria-label="View banner full size"
              className="absolute inset-0 w-full h-full"
              style={{ background: "transparent", cursor: "zoom-in" }}
            />
          )}
          {!wide && <div className="absolute top-0 left-0 right-0 flex items-center justify-between px-5 pt-3">
            <button onClick={onBack} className={`w-9 h-9 flex items-center justify-center ${embedded ? "invisible" : ""}`} style={{ background: T.onImageFill, border: T.onImageBorder, backdropFilter: T.onImageBlur, WebkitBackdropFilter: T.onImageBlur, borderRadius: T.rPill, boxShadow: "0 2px 8px rgba(0,0,0,0.18)" }}>
              <ChevronLeft color={T.ash} size={19} />
            </button>
            <div className="flex gap-2">
              <button onClick={onToggleFavorite} className="w-9 h-9 flex items-center justify-center transition-transform duration-100 active:scale-90" style={{ background: T.onImageFill, border: T.onImageBorder, backdropFilter: T.onImageBlur, WebkitBackdropFilter: T.onImageBlur, borderRadius: T.rPill, boxShadow: "0 2px 8px rgba(0,0,0,0.18)" }}>
                <Heart size={17} color={favorited ? T.alert : T.ash} fill={favorited ? T.alert : "none"} />
              </button>
              <button onClick={handleShare} className="w-9 h-9 flex items-center justify-center transition-transform duration-100 active:scale-90" style={{ background: T.onImageFill, border: T.onImageBorder, backdropFilter: T.onImageBlur, WebkitBackdropFilter: T.onImageBlur, borderRadius: T.rPill, boxShadow: "0 2px 8px rgba(0,0,0,0.18)" }}>
                {shareState === "copied" ? <Check size={17} color={T.good} /> : <Share2 size={16} color={T.ash} />}
              </button>
            </div>
          </div>}
          {field.imageUrl && (
            <div className="absolute bottom-4 right-5 w-8 h-8 flex items-center justify-center pointer-events-none" style={{ background: T.onImageFill, border: T.onImageBorder, backdropFilter: T.onImageBlur, WebkitBackdropFilter: T.onImageBlur, borderRadius: T.rPill }}>
              <Maximize2 size={14} color={T.ash} />
            </div>
          )}
          <div className={`absolute bottom-4 left-5 ${field.imageUrl ? "right-16" : "right-5"} pointer-events-none`}>
            <div className="flex gap-2 mb-2">
              {field.indoorOutdoor && <Tag>{field.indoorOutdoor.toUpperCase()}</Tag>}
              {statusLabel && <Tag tone="live">{statusLabel}</Tag>}
              {!statusLabel && field.status === "active" && <Tag tone="good">ACTIVE</Tag>}
              {!statusLabel && field.status === "private-booking" && <Tag tone="accent">PRIVATE BOOKING</Tag>}
            </div>
            <div
              className="text-[24px] font-semibold"
              style={{ ...display, color: "#FFFFFF", textShadow: "0 1px 4px rgba(0,0,0,0.65)", WebkitTextStroke: "0.4px rgba(0,0,0,0.35)" }}
            >
              {field.name}<ClaimedBadge claimed={field.ownerId} size={20} ring />
            </div>
          </div>
        </div>
  );
  // Follow alerts (2027-01-01): not offered for fields Atlas doesn't promote.
  const fFollow = signedIn && onToggleFollow && !["relocated", "closed", "no-airsoft", "delisted"].includes(field.status) ? (
    <FollowAlertButton following={following} onToggle={onToggleFollow} name={field.name || "this field"} />
  ) : null;
  const fViewers = (
    <>
      {mapViewerOpen && fieldMapSets.length > 0 && (
        <MapViewer sets={fieldMapSets} onClose={() => setMapViewerOpen(false)} />
      )}
      {galleryIndex !== null && galleryPhotos.length > 0 && (
        <GalleryViewer photos={galleryPhotos} start={galleryIndex} title={field.name || "Gallery"} onClose={() => setGalleryIndex(null)} />
      )}
      {heroViewerOpen && field.imageUrl && (
        <ImageViewer src={field.imageUrl} alt={field.name || "Field banner"} onClose={() => setHeroViewerOpen(false)} />
      )}
    </>
  );
  // Desktop (2026-12-27): events and story on the left, where-and-how on the right.
  if (wide) {
    return (
      <div className="h-full flex flex-col" style={{ backgroundColor: T.void }}>
        {fViewers}
        <DeskTopBar onBack={embedded ? null : onBack} backLabel="Back" favorited={favorited} onToggleFavorite={onToggleFavorite} onShare={handleShare} shareState={shareState} title={embedded ? null : field.name} />
        <div className="flex-1 min-h-0 overflow-y-auto px-7 pb-8">
          {fHero}
          <div className="flex items-start gap-4 mt-4">
            <div className="flex-1 min-w-0 flex flex-col gap-4">
              {fNotes}{fFollow}{fUpcoming}{fAbout}{fGallery}{fPatches}{fPast}
              <div className="grid gap-4 items-start" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))" }}>{fFacts}</div>
            </div>
            <div className="flex-shrink-0 flex flex-col gap-4" style={{ width: "clamp(280px, 34%, 420px)" }}>
              {fLocation}{fMap}{fHomeTeam}{fPhone}{fLinks}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col" style={{ backgroundColor: T.void }}>
      {fViewers}
      <div className="flex-1 overflow-y-auto pb-24">
        {fHero}

        <div className="px-5 mt-4 flex flex-col gap-3">
          {fNotes}
          {fFollow}
          {fHomeTeam}
          {fAbout}
          {fGallery}
          {fFacts}
          {fMap}
          {fPatches}
          {fUpcoming}
          {fPast}
          {fLocation}
          {fPhone}
          {fLinks}
        </div>
      </div>
      <BottomNav active="home" onNavigate={onNavigate} />
    </div>
  );
}

// ── Atlas Major organizer page (2027-01-01) ──
// A Major is run by an organizer (the owner account in hostOwnerId), not a
// field, so the organizer is what players save and follow. There is no
// organizer doc players can read (owners docs are private), so the name,
// logo and links come from the organizer's own events, where the Major app
// copies them (hostName, hostLogoUrl, hostLinks). Upcoming events are the
// app's live list; past ones come from useHostEvents.
function OrganizerDetailScreen({ hostId, info, upcoming, past, loading, venues = [], onBack, onNavigate, onOpenEvent, onOpenField, favorited, onToggleFavorite, signedIn, following = false, onToggleFollow = null, embedded = false }) {
  const { T, display, body, mono } = useTheme();
  const isDesktop = useIsDesktop();
  const roomy = useMedia(DESKTOP_SPLIT_QUERY);
  const wide = embedded ? roomy : isDesktop;
  const [showPastEvents, setShowPastEvents] = useState(false);
  const [shareState, setShareState] = useState(null);
  const name = info?.name || "Organizer";
  const handleShare = async () => {
    const url = hostId ? `https://playerapp.airsoftatlas.app/?organizer=${encodeURIComponent(hostId)}` : undefined;
    const result = await shareContent(name, `${name} runs Atlas Major airsoft events.`, url);
    if (result === "copied") {
      setShareState("copied");
      setTimeout(() => setShareState(null), 2000);
    }
  };
  if (!hostId || (!loading && upcoming.length === 0 && past.length === 0 && !info?.name)) {
    return (
      <div className="h-full flex flex-col items-center justify-center" style={{ backgroundColor: T.void }}>
        {loading ? (
          <p className="text-[13px]" style={{ ...body, color: T.ashDim }}>Loading organizer…</p>
        ) : (
          <>
            <p className="text-[13px] mb-3" style={{ ...body, color: T.ashDim }}>Organizer not found.</p>
            <button onClick={onBack} className="px-4 py-2 text-[12px] font-semibold" style={{ ...body, border: `1px solid ${T.line}`, color: T.ash, borderRadius: T.rPill }}>Go back</button>
          </>
        )}
        <BottomNav active="home" onNavigate={onNavigate} />
      </div>
    );
  }
  const links = info?.links || [];
  const eventRow = (s, i, faded) => {
    const price = faded ? null : eventPriceLabel(s, eventStateFor(s), null);
    const where = s.venueName || s.fieldName;
    return (
      <button
        key={s.id}
        onClick={() => onOpenEvent(s)}
        className="flex items-center gap-3 py-2.5 text-left w-full"
        style={{ borderTop: i > 0 ? `1px solid ${T.line}` : "none", opacity: faded ? 0.65 : 1 }}
      >
        <div className="w-11 h-11 flex-shrink-0" style={{ ...heroStyle(s.imageUrl, s.id || s.title), borderRadius: 4 }} />
        <div className="flex-1 min-w-0">
          <div className="text-[13px] font-medium truncate" style={{ ...body, color: T.ash }}>{s.title}</div>
          <div className="text-[11px] truncate" style={{ ...mono, color: T.ashFaint }}>
            {formatDate(s.date, s.endDate)}{where ? ` · ${where}` : ""}
          </div>
        </div>
        {price && <div className="text-[13px] font-semibold flex-shrink-0" style={{ ...mono, color: T.accent }}>{price}</div>}
      </button>
    );
  };
  const oUpcoming = (
    <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
      <Eyebrow>Upcoming Events</Eyebrow>
      {upcoming.length === 0 ? (
        <p className="text-[12px]" style={{ ...body, color: T.ashFaint }}>
          {name} has no upcoming events on Atlas right now.{signedIn && onToggleFollow && !following ? " Turn on new-event alerts to hear when they post one." : ""}
        </p>
      ) : (
        <div className="flex flex-col">{upcoming.map((s, i) => eventRow(s, i, false))}</div>
      )}
    </div>
  );
  const oPast = (
    <>
      {past.length > 0 && (
        <div style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd, overflow: "hidden" }}>
          <button
            onClick={() => setShowPastEvents(!showPastEvents)}
            className="w-full p-4 flex items-center justify-between transition-transform duration-100 active:scale-[0.99]"
          >
            <span className="text-[12px] font-medium" style={{ ...body, color: T.ashFaint }}>Past Events ({past.length})</span>
            <ChevronRight size={14} color={T.ashFaint} style={{ transform: showPastEvents ? "rotate(90deg)" : "none" }} />
          </button>
          {showPastEvents && (
            <div className="px-4 pb-2" style={{ borderTop: `1px solid ${T.line}` }}>
              {past.map((s, i) => eventRow(s, i, true))}
            </div>
          )}
        </div>
      )}
      {past.length === 0 && loading && (
        <p className="text-[12px] px-1" style={{ ...body, color: T.ashFaint }}>Loading past events…</p>
      )}
    </>
  );
  const oVenues = (
    <>
      {venues.length > 0 && (
        <div className="p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
          <Eyebrow>Where They Play</Eyebrow>
          <div className="flex flex-col">
            {venues.map((v, i) => {
              const inner = (
                <>
                  <MapPin size={15} color={T.ashDim} className="flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-medium truncate" style={{ ...body, color: T.ash }}>{v.name}</div>
                    {v.place && <div className="text-[11px]" style={{ ...mono, color: T.ashFaint }}>{v.place}</div>}
                  </div>
                  {v.fieldId && <ChevronRight size={15} color={T.ashFaint} className="flex-shrink-0" />}
                </>
              );
              const style = { borderTop: i > 0 ? `1px solid ${T.line}` : "none" };
              return v.fieldId ? (
                <button key={v.key} onClick={() => onOpenField(v.fieldId)} className="flex items-center gap-3 py-2.5 text-left w-full" style={style}>{inner}</button>
              ) : (
                <div key={v.key} className="flex items-center gap-3 py-2.5" style={style}>{inner}</div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
  const oLinks = (
    <>
      {links.length > 0 && (
        <div className="flex flex-col gap-2">
          {links.map((l) => (
            <a
              key={l.url}
              href={l.url}
              target="_blank"
              rel="noreferrer noopener"
              className="w-full py-3 font-medium text-[13px] text-center"
              style={{ ...body, border: `1px solid ${T.line}`, color: T.ash, borderRadius: T.rPill }}
            >
              {l.label}
            </a>
          ))}
        </div>
      )}
    </>
  );
  const oFollow = signedIn && onToggleFollow ? (
    <FollowAlertButton following={following} onToggle={onToggleFollow} name={name} />
  ) : null;
  const countLine = [
    upcoming.length > 0 ? `${upcoming.length} upcoming` : null,
    past.length > 0 ? `${past.length} past` : null,
  ].filter(Boolean).join(" · ");
  const roundBtn = { background: T.onImageFill, border: T.onImageBorder, backdropFilter: T.onImageBlur, WebkitBackdropFilter: T.onImageBlur, borderRadius: T.rPill, boxShadow: "0 2px 8px rgba(0,0,0,0.18)" };
  const oHero = (
    <div className={wide ? "relative flex-shrink-0 overflow-hidden" : "h-52 relative"} style={{ ...heroStyle(null, hostId), ...(wide ? { height: 220, borderRadius: T.rHero } : {}) }}>
      {!wide && <div className="absolute top-0 left-0 right-0 flex items-center justify-between px-5 pt-3">
        <button onClick={onBack} aria-label="Back" className={`w-9 h-9 flex items-center justify-center ${embedded ? "invisible" : ""}`} style={roundBtn}>
          <ChevronLeft color={T.ash} size={19} />
        </button>
        <div className="flex gap-2">
          <button onClick={onToggleFavorite} aria-label={favorited ? "Remove from favorites" : "Save to favorites"} aria-pressed={!!favorited} className="w-9 h-9 flex items-center justify-center transition-transform duration-100 active:scale-90" style={roundBtn}>
            <Heart size={17} color={favorited ? T.alert : T.ash} fill={favorited ? T.alert : "none"} />
          </button>
          <button onClick={handleShare} aria-label="Share" className="w-9 h-9 flex items-center justify-center transition-transform duration-100 active:scale-90" style={roundBtn}>
            {shareState === "copied" ? <Check size={17} color={T.good} /> : <Share2 size={16} color={T.ash} />}
          </button>
        </div>
      </div>}
      <div className="absolute bottom-4 left-5 right-5 flex items-end gap-3 pointer-events-none">
        <div className="flex items-center justify-center flex-shrink-0" style={{ width: 64, height: 64, borderRadius: 12, background: "#002C48", boxShadow: "0 2px 8px rgba(0,0,0,0.25)" }}>
          {info?.logoUrl
            ? <img src={info.logoUrl} alt="" style={{ maxWidth: 52, maxHeight: 52, objectFit: "contain" }} />
            : <Flag size={24} color="rgba(255,255,255,0.75)" />}
        </div>
        <div className="min-w-0">
          <div className="flex gap-2 mb-1.5"><Tag>ATLAS MAJOR</Tag></div>
          <div className="text-[24px] font-semibold truncate" style={{ ...display, color: "#FFFFFF", textShadow: "0 1px 4px rgba(0,0,0,0.65)", WebkitTextStroke: "0.4px rgba(0,0,0,0.35)" }}>{name}</div>
          {countLine && <div className="text-[11px]" style={{ ...mono, color: "rgba(255,255,255,0.8)", textShadow: "0 1px 3px rgba(0,0,0,0.6)" }}>{countLine.toUpperCase()} EVENTS</div>}
        </div>
      </div>
    </div>
  );
  if (wide) {
    return (
      <div className="h-full flex flex-col" style={{ backgroundColor: T.void }}>
        <DeskTopBar onBack={embedded ? null : onBack} backLabel="Back" favorited={favorited} onToggleFavorite={onToggleFavorite} onShare={handleShare} shareState={shareState} title={embedded ? null : name} />
        <div className="flex-1 min-h-0 overflow-y-auto px-7 pb-8">
          {oHero}
          <div className="flex items-start gap-4 mt-4">
            <div className="flex-1 min-w-0 flex flex-col gap-4">{oFollow}{oUpcoming}{oPast}</div>
            <div className="flex-shrink-0 flex flex-col gap-4" style={{ width: "clamp(280px, 34%, 420px)" }}>{oVenues}{oLinks}</div>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="h-full flex flex-col" style={{ backgroundColor: T.void }}>
      <div className="flex-1 overflow-y-auto pb-24">
        {oHero}
        <div className="px-5 mt-4 flex flex-col gap-3">
          {oFollow}
          {oUpcoming}
          {oPast}
          {oVenues}
          {oLinks}
        </div>
      </div>
      <BottomNav active="home" onNavigate={onNavigate} />
    </div>
  );
}

// ── Follow alerts (2027-01-01) ──
// A player follows a field or an Atlas Major organizer and hears when it
// lists new events: a row on the Alerts screen, plus an email unless they
// turn email off for that follow. The server side is functions/
// followAlerts.js; hooks are in src/hooks/useFollows.js.
function FollowAlertButton({ following, onToggle, name }) {
  const { T, display, body } = useTheme();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const tap = async () => {
    if (busy) return;
    setBusy(true);
    setErr(null);
    try {
      await onToggle(!following);
    } catch (e) {
      console.error("follow toggle failed:", e);
      setErr("That didn't save. Try again.");
    }
    setBusy(false);
  };
  return (
    <div>
      <button onClick={tap} disabled={busy} aria-pressed={!!following} className="w-full flex items-center gap-3 p-3.5 text-left transition-transform duration-100 active:scale-[0.98]"
        style={{ background: following ? T.tintGood : T.panel, border: `1px solid ${following ? T.good : T.line}`, borderRadius: T.rCard, opacity: busy ? 0.6 : 1 }}>
        <div className="w-9 h-9 flex items-center justify-center flex-shrink-0" style={{ borderRadius: 999, background: following ? T.good : T.panelAlt }}>
          <Bell size={17} color={following ? T.inverse : T.ash} fill={following ? T.inverse : "none"} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[14px] font-semibold" style={{ ...display, color: T.ash }}>{following ? "New-event alerts on" : "Get new-event alerts"}</div>
          <div className="text-[12px]" style={{ ...body, color: T.ashDim }}>
            {following ? `You'll hear when ${name} posts new events. Tap to turn off.` : `An email and an alert in the app when ${name} posts new events.`}
          </div>
        </div>
      </button>
      {err && <div className="text-[12px] mt-1.5" style={{ ...body, color: T.alert }}>{err}</div>}
    </div>
  );
}

function alertAgo(ms) {
  if (!ms) return "";
  const mins = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function NotificationsScreen({ onBack, notifications, loading, markAllRead, dismiss, follows, followsLoading, setFollowing, setFollowEmail, onOpenEvent, onOpenField, onOpenOrganizer = null, emailVerified, onOpenVerify }) {
  const { T, display, body, mono } = useTheme();
  // Rows that were new when the screen opened keep their dot while it's
  // open; everything is marked read once the list has loaded.
  const [newAtOpen, setNewAtOpen] = useState(null);
  useEffect(() => {
    if (loading || newAtOpen) return;
    setNewAtOpen(new Set(notifications.filter((n) => n.read !== true).map((n) => n.id)));
    if (notifications.some((n) => n.read !== true)) markAllRead().catch((err) => console.error("markAllRead failed:", err));
  }, [loading, notifications, newAtOpen, markAllRead]);
  const [rowError, setRowError] = useState(null);
  const run = async (fn) => {
    setRowError(null);
    try { await fn(); } catch (err) { console.error(err); setRowError("That didn't save. Try again."); }
  };
  const card = { background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd };
  const sortedFollows = [...follows].sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
  return (
    <div className="h-full flex flex-col" style={{ backgroundColor: T.void }}>
      <div className="px-5 pt-2 pb-3 flex items-center gap-3 border-b lg:border-b-0 lg:px-7 lg:pt-6" style={{ borderColor: T.line }}>
        <button onClick={onBack} aria-label="Back" className="w-9 h-9 flex items-center justify-center" style={{ background: T.panel, border: `1px solid ${T.line}`, borderRadius: T.rPill }}>
          <ChevronLeft color={T.ash} size={19} />
        </button>
        <h1 className="text-[18px] lg:text-[28px] font-semibold" style={{ ...display, color: T.ash, letterSpacing: "-0.01em" }}>Alerts</h1>
      </div>
      <div className="flex-1 overflow-y-auto pb-24 px-5 pt-4 lg:px-7 flex flex-col gap-3" style={{ maxWidth: 760 }}>
        {loading ? (
          <div className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>Loading alerts…</div>
        ) : notifications.length === 0 ? (
          <div className="p-5 text-center" style={card}>
            <Bell size={22} color={T.ashDim} className="mx-auto mb-2" />
            <div className="text-[14px] font-semibold mb-1" style={{ ...display, color: T.ash }}>No alerts yet</div>
            <div className="text-[13px]" style={{ ...body, color: T.ashDim }}>Turn on new-event alerts on a field's page, or on an Atlas Major's organizer card, and new events show up here.</div>
          </div>
        ) : (
          notifications.map((n) => {
            const isNew = newAtOpen ? newAtOpen.has(n.id) : n.read !== true;
            const events = Array.isArray(n.events) ? n.events : [];
            const count = typeof n.count === "number" ? n.count : events.length;
            return (
              <div key={n.id} className="p-4" style={card}>
                <div className="flex items-start gap-3">
                  <div className="w-2 h-2 mt-2 flex-shrink-0" style={{ borderRadius: 999, background: isNew ? T.alert : "transparent" }} />
                  <div className="flex-1 min-w-0">
                    <div className="text-[14px] font-semibold" style={{ ...display, color: T.ash }}>
                      {n.name || "A host you follow"} posted {count === 1 ? "a new event" : `${count} new events`}
                    </div>
                    <div className="text-[11px] mt-0.5" style={{ ...mono, color: T.ashFaint }}>{alertAgo(n.createdMs)}</div>
                  </div>
                  <button onClick={() => run(() => dismiss(n.id))} aria-label="Clear this alert" className="w-7 h-7 flex items-center justify-center flex-shrink-0">
                    <X size={15} color={T.ashDim} />
                  </button>
                </div>
                <div className="mt-2 flex flex-col">
                  {events.slice(0, 5).map((e) => (
                    <button key={e.id} onClick={() => onOpenEvent({ id: e.id })} className="flex items-center gap-2 py-2 text-left border-t" style={{ borderColor: T.line }}>
                      <div className="flex-1 min-w-0">
                        <div className="text-[13px] font-medium truncate" style={{ ...body, color: T.ash }}>{e.title || "New event"}</div>
                        {e.date && <div className="text-[12px]" style={{ ...body, color: T.ashDim }}>{formatDate(e.date, e.endDate)}</div>}
                      </div>
                      <ChevronRight size={15} color={T.ashDim} />
                    </button>
                  ))}
                  {count > Math.min(5, events.length) && n.type === "field" && (
                    <button onClick={() => onOpenField(n.refId)} className="pt-2 text-left text-[12px] font-semibold" style={{ ...body, color: T.accent }}>See all {count} on the field's page</button>
                  )}
                  {count > Math.min(5, events.length) && n.type === "major" && onOpenOrganizer && (
                    <button onClick={() => onOpenOrganizer(n.refId)} className="pt-2 text-left text-[12px] font-semibold" style={{ ...body, color: T.accent }}>See all {count} on the organizer's page</button>
                  )}
                  {count > Math.min(5, events.length) && n.type !== "field" && !(n.type === "major" && onOpenOrganizer) && (
                    <div className="pt-2 text-[12px]" style={{ ...body, color: T.ashDim }}>And {count - Math.min(5, events.length)} more on Explore</div>
                  )}
                </div>
              </div>
            );
          })
        )}

        <div className="mt-3">
          <Eyebrow>Following</Eyebrow>
          {!emailVerified && follows.length > 0 && (
            <button onClick={onOpenVerify} className="w-full p-3 mb-3 text-left text-[12px]" style={{ ...body, background: T.panel, border: `1px solid ${T.line}`, borderRadius: T.rCard, color: T.ashDim }}>
              Alerts show here in the app. To get them by email too, <span style={{ color: T.accent, fontWeight: 600 }}>verify your email in Settings</span>.
            </button>
          )}
          {rowError && <div className="text-[12px] mb-2" style={{ ...body, color: T.alert }}>{rowError}</div>}
          {followsLoading ? null : sortedFollows.length === 0 ? (
            <div className="text-[13px]" style={{ ...body, color: T.ashDim }}>You're not following any fields or organizers yet.</div>
          ) : (
            <div style={card}>
              {sortedFollows.map((f, idx) => (
                <div key={f.id} className={`p-3.5 flex items-center gap-3 ${idx ? "border-t" : ""}`} style={{ borderColor: T.line }}>
                  <button onClick={() => (f.type === "field" ? onOpenField(f.refId) : f.type === "major" && onOpenOrganizer ? onOpenOrganizer(f.refId) : null)} className="flex-1 min-w-0 text-left" disabled={!(f.type === "field" || (f.type === "major" && onOpenOrganizer))}>
                    <div className="text-[14px] font-semibold truncate" style={{ ...display, color: T.ash }}>{f.name || (f.type === "field" ? "A field" : "An organizer")}</div>
                    <div className="text-[11px]" style={{ ...mono, color: T.ashFaint }}>{f.type === "field" ? "FIELD" : "ATLAS MAJOR ORGANIZER"}</div>
                  </button>
                  <button onClick={() => run(() => setFollowEmail(f.id, f.email === false))} aria-pressed={f.email !== false}
                    className="px-3 py-1.5 text-[12px] font-semibold flex items-center gap-1.5 flex-shrink-0"
                    style={{ ...body, borderRadius: T.rPill, border: `1px solid ${f.email !== false ? T.good : T.line}`, color: f.email !== false ? T.good : T.ashDim, background: f.email !== false ? T.tintGood : "transparent" }}>
                    <Mail size={13} /> {f.email !== false ? "Email on" : "Email off"}
                  </button>
                  <button onClick={() => run(() => setFollowing(f.type, f.refId, false))} className="px-3 py-1.5 text-[12px] font-semibold flex-shrink-0" style={{ ...body, borderRadius: T.rPill, border: `1px solid ${T.line}`, color: T.ash }}>
                    Unfollow
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function FavoritesScreen({ onNavigate, favorites, favoritesLoading, fields, onOpenField, onSelect = null, selectedId = null, savedOrganizers = [], onOpenOrganizer = null }) {
  const { T, display, body, mono } = useTheme();
  const savedFieldIds = favorites.filter((f) => f.type === "field").map((f) => f.refId);
  const savedFields = fields.filter((f) => savedFieldIds.includes(f.id));

  return (
    <div className="h-full overflow-y-auto pb-24 lg:pb-8" style={{ backgroundColor: T.void }}>
      <ScreenHeader title="Favorites" />
      <div className="px-6 pt-5 lg:pt-1">
        {favoritesLoading ? (
          <div className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>Loading favorites…</div>
        ) : (
          <>
            <Eyebrow>Saved Fields</Eyebrow>
            <p className="text-[11px] mb-3 -mt-1" style={{ ...body, color: T.ashFaint }}>
              Quick access to fields you like. Saved events live in Schedule now, under Interested.
            </p>
            {savedFields.length === 0 ? (
              <p className="text-[13px]" style={{ ...body, color: T.ashFaint }}>
                No fields saved yet — tap the heart on any field's page to save it here.
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                {savedFields.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => (onSelect || onOpenField)(f)}
                    aria-current={onSelect && selectedId === f.id ? "true" : undefined}
                    className="p-3 flex items-center gap-3 text-left"
                    style={{ background: T.panel, borderRadius: T.rCard, boxShadow: onSelect && selectedId === f.id ? `0 0 0 2px ${T.accent}` : T.shadowMd }}
                  >
                    <div className="w-14 h-14" style={{ ...heroStyle(f.imageUrl, f.id), borderRadius: 4 }} />
                    <div className="flex-1">
                      <div className="text-[14px] font-semibold" style={{ ...display, color: T.ash }}>{f.name}<ClaimedBadge claimed={f.ownerId} size={14} /></div>
                      <div className="text-[12px]" style={{ ...body, color: T.ashFaint }}>{f.city}</div>
                    </div>
                    <ChevronRight size={16} color={T.ashFaint} />
                  </button>
                ))}
              </div>
            )}
            {/* Saved organizers (2027-01-01): Atlas Major organizers. */}
            {(savedOrganizers.length > 0 || onOpenOrganizer) && (
              <div className="mt-7">
                <Eyebrow>Saved Organizers</Eyebrow>
                {savedOrganizers.length === 0 ? (
                  <p className="text-[13px]" style={{ ...body, color: T.ashFaint }}>
                    No organizers saved yet. Open an Atlas Major, tap the organizer, then tap the heart.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {savedOrganizers.map((o) => (
                      <button
                        key={o.id}
                        onClick={() => onOpenOrganizer && onOpenOrganizer(o.id)}
                        className="p-3 flex items-center gap-3 text-left"
                        style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}
                      >
                        <div className="w-14 h-14 flex items-center justify-center flex-shrink-0" style={{ background: "#002C48", borderRadius: 4 }}>
                          {o.logoUrl ? <img src={o.logoUrl} alt="" style={{ maxWidth: 44, maxHeight: 44, objectFit: "contain" }} /> : <Flag size={20} color="rgba(255,255,255,0.75)" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-[14px] font-semibold truncate" style={{ ...display, color: T.ash }}>{o.name || "An organizer"}</div>
                          <div className="text-[12px]" style={{ ...body, color: T.ashFaint }}>
                            {o.upcomingCount > 0 ? `${o.upcomingCount} upcoming ${o.upcomingCount === 1 ? "event" : "events"}` : "Atlas Major organizer"}
                          </div>
                        </div>
                        <ChevronRight size={16} color={T.ashFaint} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
      <BottomNav active="favorites" onNavigate={onNavigate} />
    </div>
  );
}

// Reserved / Interested / Past for the Schedule screen. Shared with AppShell,
// which picks what to show beside the list on desktop.
function scheduleLists({ favorites, events, myBookings }) {
  const today = localDateStr();
  const savedEventIds = favorites.filter((f) => f.type === "event").map((f) => f.refId);

  const interested = events
    .filter((e) => savedEventIds.includes(e.id) && (e.endDate || e.date) >= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  // Real bookings, cross-referenced against the live events list so
  // capacity/details stay current. Filters out any booking whose event no
  // longer exists. Carries the booking's own checkedIn flag onto the event
  // object — it lives on the booking, not the event, but this list is the
  // one place a player would want to see it reflected.
  const bookedAll = myBookings
    .map((b) => {
      const ev = events.find((e) => e.id === b.eventId);
      return ev ? { ...ev, checkedIn: b.checkedIn } : null;
    })
    .filter(Boolean);
  // Reserved is strictly upcoming, per Michael — a reserved game that's
  // already happened belongs in Past, not lingering here with a "PAST" tag.
  const booked = bookedAll
    .filter((ev) => (ev.endDate || ev.date) >= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  // Past = only games the player actually checked in to, per Michael.
  // Favorited-but-not-booked events and booked-but-missed (no-show) events
  // are deliberately left out — a list of missed paid games isn't something
  // to put in front of a player. Same rule as ProfileScreen's Past Events
  // count. Deduped by event id in case of more than one booking per event.
  const pastMap = new Map();
  myBookings
    .filter((b) => b.checkedIn && isPlayedBooking(b))
    .forEach((b) => {
      const ev = events.find((e) => e.id === b.eventId);
      if (ev && (ev.endDate || ev.date) < today) pastMap.set(ev.id, { ...ev, checkedIn: true });
    });
  const past = [...pastMap.values()].sort((a, b) => b.date.localeCompare(a.date));
  return { booked, interested, past };
}

// onSelect + selectedId: desktop, where the picked event opens beside this
// list instead of on top of it.
function ScheduleScreen({ onNavigate, favorites, events, onOpenEvent, myBookings, myBookingsLoading, tab, setTab, fields, onSelect = null, selectedId = null }) {
  const { T, display, body, mono } = useTheme();
  // tab (booked | interested | past) now lives in AppShell as scheduleTab,
  // passed down as a prop — see the homeSearch/homeActiveCat/etc. pattern
  // above for why: this component only renders while screen === "schedule",
  // so a local useState here would reset every time a player opened an
  // event from this list and came back.
  const today = localDateStr();
  const { booked, interested, past } = scheduleLists({ favorites, events, myBookings });

  const TABS = [
    { key: "booked", label: "Reserved" },
    { key: "interested", label: "Interested" },
    { key: "past", label: "Past" },
  ];

  const renderList = (list, dim) => (
    <div className="flex flex-col gap-3">
      {list.map((ev) => {
        const isPastEv = dim === "auto" ? (ev.endDate || ev.date) < today : dim;
        return (
          <button
            key={ev.id}
            onClick={() => (onSelect || onOpenEvent)(ev)}
            aria-current={onSelect && selectedId === ev.id ? "true" : undefined}
            className="p-3 flex items-center gap-3 text-left w-full"
            style={{ background: T.panel, borderRadius: T.rCard, boxShadow: onSelect && selectedId === ev.id ? `0 0 0 2px ${T.accent}` : T.shadowMd, opacity: isPastEv && selectedId !== ev.id ? 0.65 : 1 }}
          >
            <div className="w-12 h-12" style={{ ...heroStyle(ev.imageUrl || fields.find((f) => f.id === ev.fieldId)?.imageUrl, ev.id || ev.title), borderRadius: 4 }} />
            <div className="flex-1">
              <div className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>{ev.title}</div>
              <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>{ev.fieldName}<ClaimedBadge fieldId={ev.fieldId} size={11} /></div>
              <div className="text-[11px] font-medium" style={{ ...mono, color: isPastEv ? T.ashFaint : T.accent }}>{formatDate(ev.date, ev.endDate)}</div>
            </div>
            {ev.canceled ? <Tag tone="alert">CANCELED</Tag> : ev.checkedIn ? <Tag tone="good">CHECKED IN</Tag> : isPastEv ? <Tag tone="good">PAST</Tag> : <ChevronRight size={16} color={T.ashFaint} />}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="h-full overflow-y-auto pb-24 lg:pb-8" style={{ backgroundColor: T.void }}>
      <ScreenHeader title="Schedule" />

      <div className="px-6 pt-3 pb-1 flex gap-1 lg:pt-0" style={{ borderBottom: `1px solid ${T.line}` }}>
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className="px-3 py-2 text-[13px] font-semibold"
            style={{ ...body, color: tab === t.key ? T.ash : T.ashFaint, borderBottom: tab === t.key ? `2px solid ${T.ash}` : "2px solid transparent" }}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="px-6 pt-4">
        {tab === "booked" && (
          myBookingsLoading ? (
            <p className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>Loading…</p>
          ) : booked.length === 0 ? (
            <div className="p-6 flex flex-col items-center text-center" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <div className="w-14 h-14 flex items-center justify-center mb-3" style={{ background: T.panelAlt, borderRadius: 4 }}>
                <Calendar size={22} color={T.ashDim} strokeWidth={1.7} />
              </div>
              <div className="text-[16px] font-semibold mb-1" style={{ ...display, color: T.ash }}>No reserved games</div>
              <p className="text-[13px]" style={{ ...body, color: T.ashDim }}>
                Reserve an event from its detail page and it'll show up here — separate from what you're just interested in.
              </p>
            </div>
          ) : renderList(booked, false)
        )}

        {tab === "interested" && (
          interested.length === 0 ? (
            <div className="p-6 flex flex-col items-center text-center" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <div className="w-14 h-14 flex items-center justify-center mb-3" style={{ background: T.panelAlt, borderRadius: 4 }}>
                <Calendar size={22} color={T.ashDim} strokeWidth={1.7} />
              </div>
              <div className="text-[16px] font-semibold mb-1" style={{ ...display, color: T.ash }}>Nothing here yet</div>
              <p className="text-[13px] mb-4" style={{ ...body, color: T.ashDim }}>
                Save an event's heart on its detail page and it'll show up here.
              </p>
              <button
                onClick={() => onNavigate("home")}
                className="w-full py-3 font-semibold text-[13px]"
                style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd }}
              >
                Start your search
              </button>
            </div>
          ) : renderList(interested, false)
        )}

        {tab === "past" && (
          past.length === 0 ? (
            <p className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>
              Games you check in to will show up here once they're over.
            </p>
          ) : renderList(past, true)
        )}
      </div>
      <BottomNav active="schedule" onNavigate={onNavigate} />
    </div>
  );
}


function SocialScreen({ onNavigate, onOpenTeam, onOpenPlayer, profile, user, createTeam,
  friends, friendsLoading, incomingRequests, outgoingRequestUids, sendRequest, acceptRequest, declineRequest, cancelOrUnfriend,
  tab, setTab, teamInvites = [], feed, events = [], onOpenEvent, onOpenField }) {
  const { T, display, body, mono } = useTheme();
  // tab (feed | friends | teams) now lives in AppShell as socialTab, passed down
  // as a prop — same fix as scheduleTab/homeSearch etc. above: this
  // component only renders while screen === "inbox", so a local useState
  // here would reset every time a player opened a friend/team and came back.

  const isDesktop = useIsDesktop();
  const threeUp = useMedia("(min-width: 1280px)");
  const feedTab = (
        <FeedTabContent
          user={user}
          items={feed?.feedItems || []}
          loading={!!feed?.feedLoading}
          unseenCount={feed?.unseenCount || 0}
          markSeen={feed?.markSeen || (() => {})}
          react={feed?.react || (() => {})}
          friendsCount={(friends || []).length}
          incomingCount={(incomingRequests || []).length}
          onShowFriends={() => setTab("friends")}
          events={events}
          onOpenPlayer={onOpenPlayer}
          onOpenEvent={onOpenEvent}
          onOpenField={onOpenField}
          onOpenTeam={onOpenTeam}
        />
  );
  const friendsTab = (
        <FriendsTabContent
          onOpenPlayer={onOpenPlayer}
          user={user}
          friends={friends}
          friendsLoading={friendsLoading}
          incomingRequests={incomingRequests}
          outgoingRequestUids={outgoingRequestUids}
          sendRequest={sendRequest}
          acceptRequest={acceptRequest}
          declineRequest={declineRequest}
          cancelOrUnfriend={cancelOrUnfriend}
          profile={profile}
        />
  );
  const teamsTab = (
        <TeamsTabContent onOpenTeam={onOpenTeam} profile={profile} user={user} createTeam={createTeam} />
  );

  // Desktop (2026-12-27): all three at once instead of tabs. Each column
  // scrolls on its own, so a long feed never pushes friends out of reach.
  if (isDesktop) {
    const teamsCol = <><TeamInvitesBlock invites={teamInvites} user={user} profile={profile} onOpenTeam={onOpenTeam} />{teamsTab}</>;
    const col = (label, node, style) => (
      <section aria-label={label} className="desk-social h-full min-w-0 overflow-y-auto pb-8" style={style}>
        <h2 className="text-[18px] font-semibold px-3 sticky top-0 py-2" style={{ ...display, color: T.ash, background: T.void, zIndex: 2 }}>{label}</h2>
        {node}
      </section>
    );
    return (
      <div className="h-full flex flex-col" style={{ backgroundColor: T.void }}>
        <ScreenHeader title="Social" />
        <div className="flex-1 min-h-0 grid gap-2 px-4" style={{ gridTemplateColumns: threeUp ? "minmax(0, 1.5fr) minmax(0, 1fr) minmax(0, 1fr)" : "minmax(0, 1.2fr) minmax(0, 1fr)" }}>
          {col("Feed", feedTab)}
          {threeUp ? <>{col("Friends", friendsTab)}{col("Teams", teamsCol)}</> : (
            <div className="h-full min-w-0 overflow-y-auto">
              {col("Friends", friendsTab, { height: "auto", overflow: "visible" })}
              {col("Teams", teamsCol, { height: "auto", overflow: "visible" })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto pb-24" style={{ backgroundColor: T.void }}>
      <ScreenHeader title="Social" />
      <TeamInvitesBlock invites={teamInvites} user={user} profile={profile} onOpenTeam={onOpenTeam} />
      <div className="px-6 pt-3 pb-1 flex gap-1" style={{ borderBottom: `1px solid ${T.line}` }}>
        {[["feed", "Feed"], ["friends", "Friends"], ["teams", "Teams"]].map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className="px-3 py-2 text-[13px] font-semibold"
            style={{ ...body, color: tab === key ? T.ash : T.ashFaint, borderBottom: tab === key ? `2px solid ${T.ash}` : "2px solid transparent" }}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "feed" ? (
        feedTab
      ) : tab === "friends" ? (
        friendsTab
      ) : (
        teamsTab
      )}

      <BottomNav active="inbox" onNavigate={onNavigate} />
    </div>
  );
}

/* ---------- Social Feed (2026-11-22) ---------- */
// Friends' activity, newest first. Data: useFeed (src/hooks/useFeed.js),
// written server-side by the feed triggers (functions/feedStore.js).
// Scope + decisions: claude/atlas-social-feed-scope.md in the Atlas project.

const FEED_VERBS = {
  interested: () => "is interested in a game",
  booked: () => "booked a game",
  checkedIn: (a) => `checked in${a.fieldName ? ` at ${a.fieldName}` : ""}`,
  savedField: () => "saved a field",
  patch: (a) => ((a.patches || []).length > 1 ? `earned ${a.patches.length} patches` : "earned a patch"),
  joinedTeam: () => "joined a team",
  cardCollected: (a) => `collected ${a.ownerCallsign || "a player"}'s card`,
};

function feedAgo(ms) {
  if (!ms) return "";
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

function FeedAvatar({ url, name, size = 36 }) {
  const { T, display } = useTheme();
  if (url) {
    return <div className="flex-shrink-0" style={{ width: size, height: size, backgroundImage: `url("${url}")`, backgroundSize: "cover", backgroundPosition: "center", borderRadius: 999 }} />;
  }
  return (
    <div className="flex-shrink-0 flex items-center justify-center" style={{ width: size, height: size, borderRadius: 999, background: T.panelAlt, color: T.ashDim, ...display, fontSize: Math.round(size * 0.4) }}>
      {(name || "?").slice(0, 1).toUpperCase()}
    </div>
  );
}

// Reactions (decision 11): only reactions that have been used show, as
// chips with counts; yours is highlighted. A small add button opens a tray
// of all four. Tap a chip to switch to it; tap your own to remove it.
// One reaction per player per card.
function FeedReactionRow({ item, myUid, nameFor, onReact }) {
  const { T, body } = useTheme();
  const [trayOpen, setTrayOpen] = useState(false);
  const [whoOpen, setWhoOpen] = useState(false);
  const [popKind, setPopKind] = useState(null);
  const popTimer = useRef(null);
  useEffect(() => () => clearTimeout(popTimer.current), []);

  const reactions = item.reactions || {};
  const mine = reactions[myUid] || null;
  const counts = {};
  for (const k of Object.values(reactions)) if (REACTION_KINDS.includes(k)) counts[k] = (counts[k] || 0) + 1;
  const used = REACTION_KINDS.filter((k) => counts[k]);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  const choose = (k) => {
    const next = mine === k ? null : k;
    setTrayOpen(false);
    onReact(item.id, next);
    if (next) {
      setPopKind(next);
      clearTimeout(popTimer.current);
      popTimer.current = setTimeout(() => setPopKind(null), 750);
    }
  };

  return (
    <div className="relative mt-2.5">
      {popKind && (
        <img
          src={`${import.meta.env.BASE_URL}reactions/patch-${popKind}.svg`}
          alt=""
          aria-hidden="true"
          className="absolute pointer-events-none atlas-feed-pop"
          style={{ width: 64, height: 64, left: 0, bottom: 34, zIndex: 5 }}
        />
      )}
      <div className="flex items-center gap-1.5 flex-wrap">
        {used.map((k) => {
          const on = mine === k;
          return (
            <button
              key={k}
              onClick={() => choose(k)}
              aria-pressed={on}
              aria-label={`${REACTION_LABELS[k]}, ${counts[k]}`}
              className="flex items-center gap-1 px-2.5"
              style={{ ...body, minHeight: 30, fontSize: 12, fontWeight: on ? 700 : 500, borderRadius: T.rPill, background: on ? T.tint : T.panelAlt, color: on ? T.accent : T.ashDim, border: `1px solid ${on ? T.accent : T.line}` }}
            >
              <ReactionIcon kind={k} active color={on ? T.accent : T.ashDim} knockout={on ? T.tint : T.panelAlt} size={16} />
              <span>{counts[k]}</span>
            </button>
          );
        })}
        {trayOpen ? (
          <div className="flex items-center gap-0.5 p-0.5" style={{ borderRadius: T.rPill, background: T.panel, border: `1px solid ${T.line}`, boxShadow: T.shadowSm }}>
            {REACTION_KINDS.map((k) => (
              <button
                key={k}
                onClick={() => choose(k)}
                aria-label={REACTION_LABELS[k]}
                aria-pressed={mine === k}
                className="flex items-center justify-center"
                style={{ width: 38, height: 38, borderRadius: T.rPill, background: mine === k ? T.tint : "transparent" }}
              >
                <ReactionIcon kind={k} active={mine === k} color={mine === k ? T.accent : T.ashDim} knockout={mine === k ? T.tint : T.panel} size={22} />
              </button>
            ))}
            <button onClick={() => setTrayOpen(false)} aria-label="Close reactions" className="flex items-center justify-center" style={{ width: 30, height: 38, color: T.ashFaint }}>
              <X size={14} />
            </button>
          </div>
        ) : (
          <button
            onClick={() => setTrayOpen(true)}
            aria-label="Add reaction"
            className="flex items-center justify-center"
            style={{ width: 30, height: 30, borderRadius: T.rPill, border: `1px solid ${T.line}`, color: T.ashFaint }}
          >
            <Plus size={14} />
          </button>
        )}
        <span className="flex-1" />
        {total > 0 && !trayOpen && (
          <button onClick={() => setWhoOpen((v) => !v)} className="text-[12px] px-1 py-1.5" style={{ ...body, color: T.ashFaint }}>
            {whoOpen ? "Hide" : "See who"}
          </button>
        )}
      </div>
      {whoOpen && total > 0 && (
        <div className="mt-2 px-3 py-1" style={{ background: T.panelAlt, borderRadius: T.rTight }}>
          {Object.entries(reactions)
            .filter(([, k]) => REACTION_KINDS.includes(k))
            .map(([uid, k]) => (
              <div key={uid} className="flex items-center gap-2.5 py-1.5 text-[13px]" style={{ ...body, color: T.ash }}>
                <img src={`${import.meta.env.BASE_URL}reactions/patch-${k}.svg`} alt="" aria-hidden="true" style={{ width: 24, height: 24 }} />
                <span className="truncate">{uid === myUid ? "You" : nameFor(uid)}</span>
                <span className="ml-auto text-[11px]" style={{ color: T.ashFaint }}>{REACTION_LABELS[k]}</span>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

function FeedCard({ item, myUid, actor, liveEvent, nameFor, onReact, onOpenPlayer, onOpenEvent, onOpenField, onOpenTeam }) {
  const { T, display, body } = useTheme();
  const verb = (FEED_VERBS[item.type] || (() => ""))(item);
  const isEventType = item.type === "interested" || item.type === "booked" || item.type === "checkedIn";
  const canceled = isEventType && !!liveEvent?.canceled;
  const tag = canceled ? { text: "Canceled", color: T.alert } : item.type === "booked" ? { text: "Booked", color: T.good } : item.type === "checkedIn" ? { text: "Checked in", color: T.good } : null;
  const media = (url, seed, size = 52) => (
    <div className="flex-shrink-0" style={{ width: size, height: size, borderRadius: T.rTight, ...heroStyle(url, seed) }} />
  );
  const tile = (children, onClick, label) => (
    <button onClick={onClick} aria-label={label} className="mt-2.5 w-full flex items-center gap-3 p-2 text-left" style={{ background: T.panelAlt, borderRadius: T.rTight }}>
      {children}
    </button>
  );

  let content = null;
  if (isEventType) {
    const title = liveEvent?.title || item.eventTitle || "Event";
    const fieldName = liveEvent?.fieldName || item.fieldName;
    const date = liveEvent?.date || item.date;
    content = tile(
      <>
        {media(liveEvent?.imageUrl || item.imageUrl, item.eventId)}
        <div className="flex-1 min-w-0">
          <div className="text-[13px] truncate" style={{ ...display, color: T.ash }}>{title}</div>
          <div className="text-[12px] truncate" style={{ ...body, color: T.ashDim }}>
            {[fieldName, date ? formatDate(date, liveEvent?.endDate || item.endDate) : null].filter(Boolean).join(" · ")}
          </div>
        </div>
        {tag && (
          <span className="text-[11px] px-2 py-0.5 flex-shrink-0" style={{ ...body, fontWeight: 600, color: tag.color, border: `1px solid ${tag.color}`, borderRadius: T.rPill }}>{tag.text}</span>
        )}
      </>,
      () => (liveEvent ? onOpenEvent(liveEvent) : item.fieldId ? onOpenField(item.fieldId) : null),
      `Open ${title}`
    );
  } else if (item.type === "savedField") {
    content = tile(
      <>
        {media(item.imageUrl, item.fieldId)}
        <div className="flex-1 min-w-0">
          <div className="text-[13px] truncate" style={{ ...display, color: T.ash }}>{item.fieldName || "Field"}</div>
          {item.city && <div className="text-[12px] truncate" style={{ ...body, color: T.ashDim }}>{item.city}</div>}
        </div>
        <ChevronRight size={16} color={T.ashFaint} />
      </>,
      () => onOpenField(item.fieldId),
      `Open ${item.fieldName || "field"}`
    );
  } else if (item.type === "patch") {
    const list = (item.patches || []).slice(0, 4);
    content = (
      <button onClick={() => onOpenPlayer(item.actorUid)} className="mt-2.5 w-full flex flex-col items-center gap-2 py-3 px-2" style={{ background: T.panelAlt, borderRadius: T.rTight }} aria-label="Open their patches">
        <div className="flex items-center justify-center gap-3 flex-wrap">
          {list.map((p) =>
            p.imageUrl ? (
              <img key={p.id} src={p.imageUrl} alt={p.name} style={{ width: list.length > 1 ? 52 : 72, height: list.length > 1 ? 52 : 72, objectFit: "contain" }} />
            ) : (
              <div key={p.id} className="flex items-center justify-center" style={{ width: 52, height: 52, borderRadius: 999, background: T.panel, color: T.ashDim }}><Medal size={22} /></div>
            )
          )}
        </div>
        <div className="text-[13px] text-center" style={{ ...display, color: T.ash }}>
          {(item.patches || []).map((p) => p.name).join(", ")}
        </div>
      </button>
    );
  } else if (item.type === "joinedTeam") {
    content = tile(
      <>
        <div className="flex-shrink-0 flex items-center justify-center" style={{ width: 44, height: 44, background: T.panel, borderRadius: 4 }}>
          {item.patchUrl ? <img src={item.patchUrl} alt="" className="w-full h-full" style={{ objectFit: "contain" }} /> : <Shield size={18} color={T.ashDim} />}
        </div>
        <div className="flex-1 min-w-0 text-[13px] truncate" style={{ ...display, color: T.ash }}>{item.teamName || "Team"}</div>
        <ChevronRight size={16} color={T.ashFaint} />
      </>,
      () => onOpenTeam(item.teamId),
      `Open ${item.teamName || "team"}`
    );
  } else if (item.type === "cardCollected") {
    content = tile(
      <>
        <div className="flex-shrink-0 flex items-end justify-center overflow-hidden" style={{ width: 40, height: 56, borderRadius: 4, border: `2px solid ${T.accent}`, background: T.panel }}>
          {item.ownerAvatarUrl ? (
            <div className="w-full h-full" style={{ backgroundImage: `url("${item.ownerAvatarUrl}")`, backgroundSize: "cover", backgroundPosition: "center" }} />
          ) : (
            <User size={20} color={T.ashDim} style={{ marginBottom: 14 }} />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[13px] truncate" style={{ ...display, color: T.ash }}>{item.ownerCallsign || "Player"}</div>
          {item.ownerTier && <div className="text-[11px] uppercase truncate" style={{ ...body, color: T.ashDim, letterSpacing: "0.06em" }}>{item.ownerTier}</div>}
        </div>
        <ChevronRight size={16} color={T.ashFaint} />
      </>,
      () => onOpenPlayer(item.ownerId),
      `Open ${item.ownerCallsign || "player"}`
    );
  }

  return (
    <div className="p-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowSm }}>
      <div className="flex items-center gap-2.5">
        <button onClick={() => onOpenPlayer(item.actorUid)} aria-label={`Open ${actor?.callsign || "player"}`}>
          <FeedAvatar url={actor?.avatarUrl} name={actor?.callsign} />
        </button>
        <div className="flex-1 min-w-0 text-[13px] leading-snug" style={{ ...body, color: T.ashDim }}>
          <button onClick={() => onOpenPlayer(item.actorUid)} style={{ ...display, color: T.ash }}>{actor?.callsign || "A friend"}</button>{" "}
          {verb}
        </div>
        <span className="text-[11px] flex-shrink-0" style={{ ...body, color: T.ashFaint }}>{feedAgo(item.createdAtMs)}</span>
      </div>
      {content}
      <FeedReactionRow item={item} myUid={myUid} nameFor={nameFor} onReact={onReact} />
    </div>
  );
}

function FeedTabContent({ user, items, loading, unseenCount, markSeen, react, friendsCount, incomingCount, onShowFriends,
  events, onOpenPlayer, onOpenEvent, onOpenField, onOpenTeam }) {
  const { T, display, body } = useTheme();
  const isDesktop = useIsDesktop(); // Friends is already on screen beside the feed

  // Opening Feed (or new items arriving while it's open) clears the badge.
  useEffect(() => {
    if (unseenCount > 0) markSeen();
  }, [unseenCount]); // eslint-disable-line react-hooks/exhaustive-deps

  // Actors and reactors, read once by id (item 4, 2026-12-06): adults or
  // public child profiles.
  const profileIds = useMemo(
    () => (items || []).flatMap((it) => [it.actorUid, ...Object.keys(it.reactions || {})]),
    [items]
  );
  const profileById = useProfilesByIds(profileIds);
  // Feed cards for past events (check-ins) need the event to open it (item
  // 4, 2026-12-06); read once by id.
  useRequestEvents((items || []).map((it) => it.eventId));
  const eventById = useMemo(() => new Map((events || []).map((e) => [e.id, e])), [events]);
  const nameFor = (uid) => profileById.get(uid)?.callsign || "A friend";

  // Interested/booked cards drop off once the game is over; check-ins stay.
  const today = localDateStr();
  const visible = (items || []).filter((it) => {
    if (it.type !== "interested" && it.type !== "booked") return true;
    const ev = eventById.get(it.eventId);
    const last = ev?.endDate || ev?.date || it.endDate || it.date;
    return !last || last >= today;
  });

  return (
    <div className="px-6 pt-4 pb-6">
      <style>{`@keyframes atlasFeedPop{0%{transform:scale(.4);opacity:0}35%{transform:scale(1.1);opacity:1}75%{transform:scale(1);opacity:1}100%{transform:translateY(-8px) scale(.9);opacity:0}} .atlas-feed-pop{animation:atlasFeedPop .75s ease-out forwards}`}</style>
      {incomingCount > 0 && !isDesktop && (
        <button onClick={onShowFriends} className="w-full mb-3 px-3 py-2.5 flex items-center gap-2 text-[13px] text-left" style={{ ...body, background: T.panel, color: T.ash, borderRadius: T.rTight, outline: `1.5px solid ${T.accent}`, outlineOffset: -1 }}>
          <UserPlus size={15} color={T.accent} />
          <span className="flex-1">{incomingCount} friend request{incomingCount > 1 ? "s" : ""}</span>
          <ChevronRight size={15} color={T.ashFaint} />
        </button>
      )}

      {loading ? (
        <p className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>Loading…</p>
      ) : friendsCount === 0 && visible.length === 0 ? (
        <div className="py-10 flex flex-col items-center text-center gap-3">
          <Users size={28} color={T.ashFaint} />
          <p className="text-[14px]" style={{ ...display, color: T.ash }}>Your feed fills up as you add friends</p>
          <p className="text-[13px] max-w-[260px]" style={{ ...body, color: T.ashDim }}>See the games they book, the patches they earn, and the teams they join.</p>
          {!isDesktop && <button onClick={onShowFriends} className="mt-1 px-4 py-2 text-[13px] font-semibold" style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowSm }}>
            Find friends
          </button>}
        </div>
      ) : visible.length === 0 ? (
        <p className="text-[13px] py-10 text-center max-w-[280px] mx-auto" style={{ ...body, color: T.ashFaint }}>
          Quiet out there. When your friends book games or earn patches, it shows up here.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {visible.map((it) => (
            <FeedCard
              key={it.id}
              item={it}
              myUid={user?.uid}
              actor={profileById.get(it.actorUid)}
              liveEvent={it.eventId ? eventById.get(it.eventId) : null}
              nameFor={nameFor}
              onReact={react}
              onOpenPlayer={onOpenPlayer}
              onOpenEvent={onOpenEvent}
              onOpenField={onOpenField}
              onOpenTeam={onOpenTeam}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- Officer Team Invites (2026-10-27) ---------- */
// Invitee side: pending invites at the top of Social, on either tab.
// Accepting joins straight away, even on an approval team (the invite is
// the officer's approval). Declining just deletes the invite.
function TeamInvitesBlock({ invites, user, profile, onOpenTeam }) {
  const { T, display, body } = useTheme();
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const inviters = useProfilesByIds((invites || []).map((inv) => inv.invitedBy));
  const inviteTeams = useTeamsByIds((invites || []).map((inv) => inv.teamId));
  if (!invites || invites.length === 0) return null;

  const handle = async (inv, accept) => {
    setBusyId(inv.id);
    setError("");
    try {
      if (accept) await acceptTeamInvite(user.uid, profile, inv);
      else await deleteTeamInvite(inv.teamId, user.uid);
    } catch (err) {
      console.error("team invite action failed:", err);
      setError(accept ? "Couldn't join that team — try again." : "Couldn't decline — try again.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="px-6 pt-4">
      <Eyebrow>Team Invites</Eyebrow>
      <div className="mb-2 flex flex-col gap-2">
        {invites.map((inv) => {
          const team = inviteTeams.find((t) => t.id === inv.teamId);
          const name = team?.name || inv.teamName || "A team";
          const inviter = inviters.get(inv.invitedBy);
          const busy = busyId === inv.id;
          return (
            <div key={inv.id} className="p-3 flex items-center gap-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd, outline: `1.5px solid ${T.accent}`, outlineOffset: -1 }}>
              <button onClick={() => onOpenTeam(inv.teamId)} className="flex-1 min-w-0 flex items-center gap-3 text-left">
                <div className="w-10 h-10 flex-shrink-0 flex items-center justify-center" style={{ background: T.panelAlt, borderRadius: 4 }}>
                  {team?.patchUrl ? (
                    <img src={team.patchUrl} alt={name} className="w-full h-full" style={{ objectFit: "contain" }} />
                  ) : (
                    <Shield size={18} color={T.ashDim} />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold truncate" style={{ ...display, color: T.ash }}>{name}</div>
                  <div className="text-[11px] truncate" style={{ ...body, color: T.ashFaint }}>
                    Invited by {inviter?.callsign || "an officer"}
                  </div>
                </div>
              </button>
              <button disabled={busy} onClick={() => handle(inv, false)} className="px-2.5 py-1.5 text-[11px] font-semibold" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill, opacity: busy ? 0.6 : 1 }}>
                Decline
              </button>
              <button disabled={busy} onClick={() => handle(inv, true)} className="px-2.5 py-1.5 text-[11px] font-semibold" style={{ ...display, background: T.good, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowSm, opacity: busy ? 0.6 : 1 }}>
                {busy ? "…" : "Join"}
              </button>
            </div>
          );
        })}
      </div>
      {error && <p className="text-[12px] mb-2" style={{ ...body, color: T.alert }}>{error}</p>}
    </div>
  );
}

// Officer side, on the team page: search any player by callsign (same
// client-side publicProfiles search as Social > Friends), invite, and see /
// revoke what's pending.
function TeamInviteSection({ team, user, members }) {
  const { T, display, body } = useTheme();
  const { teamInvites } = useTeamInvites(team?.id, true);
  const [search, setSearch] = useState("");
  const [busyUid, setBusyUid] = useState(null);
  const [error, setError] = useState("");
  const memberUids = new Set(members.map((m) => m.uid));
  const invitedUids = new Set(teamInvites.map((i) => i.uid));
  const q = search.trim();
  // Callsign "starts with" search on the server side of Firestore (item 4,
  // 2026-12-06); the app no longer holds every profile.
  const { results: found, searching } = usePlayerSearch(q);
  const results = found.filter((p) => p.uid !== user?.uid).slice(0, 8);
  const invitedProfiles = useProfilesByIds(teamInvites.map((i) => i.uid));

  const invite = async (p) => {
    setBusyUid(p.uid);
    setError("");
    try {
      await sendTeamInvite(team.id, user.uid, p.uid);
    } catch (err) {
      console.error("sendTeamInvite failed:", err);
      setError(`Couldn't invite ${p.callsign || "that player"} — try again.`);
    } finally {
      setBusyUid(null);
    }
  };
  const revoke = async (uid) => {
    setBusyUid(uid);
    setError("");
    try {
      await deleteTeamInvite(team.id, uid);
    } catch (err) {
      console.error("revoke invite failed:", err);
      setError("Couldn't revoke that invite — try again.");
    } finally {
      setBusyUid(null);
    }
  };

  const avatar = (p) => p?.avatarUrl ? (
    <div className="w-9 h-9 flex-shrink-0" style={{ backgroundImage: `url("${p.avatarUrl}")`, backgroundSize: "cover", backgroundPosition: "center", borderRadius: 999, border: `1px solid ${T.line}` }} />
  ) : (
    <div className="w-9 h-9 flex-shrink-0 flex items-center justify-center text-[12px] font-semibold" style={{ ...display, background: T.panelAlt, borderRadius: 999, color: T.ash }}>
      {(p?.callsign || "?").charAt(0).toUpperCase()}
    </div>
  );

  return (
    <>
      <Eyebrow>Invite Players</Eyebrow>
      <div className="mb-2 flex items-center gap-2 px-4 py-2.5" style={{ background: T.panel, borderRadius: T.rPill, boxShadow: T.shadowMd }}>
        <Search size={15} color={T.ashFaint} />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search any Atlas player by callsign"
          className="flex-1 text-[13px] bg-transparent outline-none"
          style={{ ...body, color: T.ash }}
        />
      </div>
      {q.length >= PLAYER_SEARCH_MIN && searching && (
        <p className="text-[12px] mb-3 px-1" style={{ ...body, color: T.ashFaint }}>Searching…</p>
      )}
      {q.length >= PLAYER_SEARCH_MIN && !searching && results.length === 0 && (
        <p className="text-[12px] mb-3 px-1" style={{ ...body, color: T.ashFaint }}>No players match "{search.trim()}".</p>
      )}
      {results.length > 0 && (
        <div className="flex flex-col gap-2 mb-3">
          {results.map((p) => {
            const status = memberUids.has(p.uid) ? "member" : invitedUids.has(p.uid) ? "invited" : "none";
            return (
              <div key={p.uid} className="p-2.5 flex items-center gap-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                {avatar(p)}
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-semibold truncate" style={{ ...display, color: T.ash }}>{p.callsign}</div>
                  {p.teamName && <div className="text-[11px] truncate" style={{ ...body, color: T.ashFaint }}>{p.teamName}</div>}
                </div>
                {status === "none" ? (
                  <button disabled={busyUid === p.uid} onClick={() => invite(p)} className="px-2.5 py-1.5 text-[11px] font-semibold" style={{ ...body, background: T.cta, color: T.inverse, borderRadius: T.rPill, opacity: busyUid === p.uid ? 0.6 : 1 }}>
                    {busyUid === p.uid ? "Inviting…" : "Invite"}
                  </button>
                ) : (
                  <span className="text-[11px] font-semibold px-2" style={{ ...body, color: T.ashFaint }}>{status === "member" ? "Member" : "Invited"}</span>
                )}
              </div>
            );
          })}
        </div>
      )}
      {teamInvites.length > 0 && (
        <>
          <div className="text-[11px] font-semibold mb-2 px-1" style={{ ...body, color: T.ashDim }}>Pending invites ({teamInvites.length})</div>
          <div className="flex flex-col gap-2 mb-3">
            {teamInvites.map((inv) => {
              const p = invitedProfiles.get(inv.uid);
              return (
                <div key={inv.id} className="p-2.5 flex items-center gap-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                  {avatar(p)}
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-semibold truncate" style={{ ...display, color: T.ash }}>{p?.callsign || "Player"}</div>
                    <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>Invite sent — waiting on them</div>
                  </div>
                  <button disabled={busyUid === inv.uid} onClick={() => revoke(inv.uid)} className="px-2.5 py-1.5 text-[11px] font-semibold" style={{ ...body, border: `1px solid ${T.alert}`, color: T.alert, borderRadius: T.rPill, opacity: busyUid === inv.uid ? 0.6 : 1 }}>
                    Revoke
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}
      {error && <p className="text-[12px] mb-3" style={{ ...body, color: T.alert }}>{error}</p>}
      <div className="mb-5" />
    </>
  );
}

function FriendsTabContent({ onOpenPlayer, user, friends, friendsLoading, incomingRequests, outgoingRequestUids,
  sendRequest, acceptRequest, declineRequest, cancelOrUnfriend, profile }) {
  const { T, display, body, mono } = useTheme();
  const [search, setSearch] = useState("");
  const friendUids = new Set(friends.map((f) => f.uid));

  // Public child profiles are listed like any player (Public Child Profiles,
  // 2026-10-27) but can't be friended — no Add Friend button on their rows.
  // Callsign "starts with" search, adults then public kids (item 4,
  // 2026-12-06); the app no longer holds every profile.
  const { results: found, searching } = usePlayerSearch(search, { includeChildren: true });
  const searchResults = found.filter((p) => p._child || p.uid !== user?.uid);

  const relationshipBadge = (otherUid) => {
    if (friendUids.has(otherUid)) return "friends";
    if (outgoingRequestUids.has(otherUid)) return "pending";
    return "none";
  };

  const handleAdd = async (other) => {
    await sendRequest(user.uid, profile, other.uid, other);
  };

  return (
    <div className="px-6 pt-4">
      <div className="mb-4 flex items-center gap-2 px-4 py-2.5" style={{ background: T.panel, borderRadius: T.rPill, boxShadow: T.shadowMd }}>
        <Search size={15} color={T.ashFaint} />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search players by callsign"
          className="flex-1 text-[13px] bg-transparent outline-none"
          style={{ ...body, color: T.ash }}
        />
      </div>

      {search.trim() ? (
        <div className="mb-6">
          {search.trim().length < PLAYER_SEARCH_MIN ? (
            <p className="text-[13px] py-4 text-center" style={{ ...body, color: T.ashFaint }}>Keep typing — at least {PLAYER_SEARCH_MIN} letters of a callsign.</p>
          ) : searching ? (
            <p className="text-[13px] py-4 text-center" style={{ ...body, color: T.ashFaint }}>Searching…</p>
          ) : searchResults.length === 0 ? (
            <p className="text-[13px] py-4 text-center" style={{ ...body, color: T.ashFaint }}>No players match "{search.trim()}".</p>
          ) : (
            searchResults.map((p) => {
              const rel = relationshipBadge(p.uid);
              return (
                <div key={p.uid} className="mb-2 p-3 flex items-center gap-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                  <button onClick={() => onOpenPlayer(p.uid)} className="flex-1 flex items-center gap-3 text-left">
                    {p.avatarUrl ? (
                      <div className="w-10 h-10 flex-shrink-0" style={{ backgroundImage: `url("${p.avatarUrl}")`, backgroundSize: "cover", backgroundPosition: "center", borderRadius: 999 }} />
                    ) : (
                      <div className="w-10 h-10 flex-shrink-0 flex items-center justify-center text-[13px] font-semibold" style={{ ...display, background: T.panelAlt, borderRadius: 999, color: T.ash }}>
                        {p.callsign.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <span className="text-[13px] font-semibold" style={{ ...display, color: T.ash }}>{p.callsign}</span>
                  </button>
                  {p._child ? null : rel === "friends" ? (
                    <span className="text-[11px] font-medium" style={{ ...body, color: T.good }}>Friends</span>
                  ) : rel === "pending" ? (
                    <span className="text-[11px] font-medium" style={{ ...body, color: T.ashFaint }}>Request Sent</span>
                  ) : (
                    <button onClick={() => handleAdd(p)} className="px-2.5 py-1.5 text-[11px] font-semibold" style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowSm }}>
                      Add Friend
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : (
        <>
          {incomingRequests.length > 0 && (
            <>
              <Eyebrow>Friend Requests</Eyebrow>
              <div className="mb-5 flex flex-col gap-2">
                {incomingRequests.map((r) => (
                  <div key={r.id} className="p-3 flex items-center gap-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd, outline: `1.5px solid ${T.accent}`, outlineOffset: -1 }}>
                    <button onClick={() => onOpenPlayer(r.fromUid)} className="flex-1 flex items-center gap-3 text-left">
                      {r.fromAvatarUrl ? (
                        <div className="w-10 h-10 flex-shrink-0" style={{ backgroundImage: `url("${r.fromAvatarUrl}")`, backgroundSize: "cover", backgroundPosition: "center", borderRadius: 999 }} />
                      ) : (
                        <div className="w-10 h-10 flex-shrink-0 flex items-center justify-center text-[13px] font-semibold" style={{ ...display, background: T.panelAlt, borderRadius: 999, color: T.ash }}>
                          {r.fromCallsign.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <span className="text-[13px] font-semibold" style={{ ...display, color: T.ash }}>{r.fromCallsign}</span>
                    </button>
                    <button onClick={() => declineRequest(r.id)} className="px-2.5 py-1.5 text-[11px] font-semibold" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>
                      Decline
                    </button>
                    <button onClick={() => acceptRequest(r.id)} className="px-2.5 py-1.5 text-[11px] font-semibold" style={{ ...display, background: T.good, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowSm }}>
                      Accept
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          <Eyebrow>My Friends</Eyebrow>
          {friendsLoading ? (
            <p className="text-[13px] py-4 text-center" style={{ ...body, color: T.ashFaint }}>Loading…</p>
          ) : friends.length === 0 ? (
            <p className="text-[13px] py-4 text-center" style={{ ...body, color: T.ashFaint }}>
              No friends yet — search for a callsign above to find someone.
            </p>
          ) : (
            friends.map((f) => (
              <button
                key={f.uid}
                onClick={() => onOpenPlayer(f.uid)}
                className="w-full mb-2 p-3 flex items-center gap-3 text-left"
                style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}
              >
                {f.avatarUrl ? (
                  <div className="w-10 h-10 flex-shrink-0" style={{ backgroundImage: `url("${f.avatarUrl}")`, backgroundSize: "cover", backgroundPosition: "center", borderRadius: 999 }} />
                ) : (
                  <div className="w-10 h-10 flex-shrink-0 flex items-center justify-center text-[13px] font-semibold" style={{ ...display, background: T.panelAlt, borderRadius: 999, color: T.ash }}>
                    {f.callsign.charAt(0).toUpperCase()}
                  </div>
                )}
                <span className="text-[13px] font-semibold flex-1" style={{ ...display, color: T.ash }}>{f.callsign}</span>
                <ChevronRight size={15} color={T.ashFaint} />
              </button>
            ))
          )}
        </>
      )}
    </div>
  );
}

function PlayerProfileScreen({ uid, onBack, currentUser, currentProfile, currentUserFriendUids, outgoingRequestUids,
  sendRequest, cancelOrUnfriend, events, onOpenEvent, onOpenPlayerDeck }) {
  const { T, display, body, mono } = useTheme();
  const { profile, profileLoading } = usePublicProfile(uid);
  const creatorTag = useCreatorTag(uid);
  // Trading cards (beta): their card + deck. Decks are public.
  const cardBeta = useCardBeta(currentUser?.uid);
  const { card: theirCard } = useCardOwner("adult", cardBeta ? uid : null);
  const deckCount = useDeckCount(cardBeta ? uid : null);
  const cardTotal = useCardsTotal();
  const [viewingCard, setViewingCard] = useState(false);
  const { favorites: theirFavorites } = useFavorites(uid);
  const { patches: theirPatches } = usePatches(uid);
  const [tab, setTab] = useState("interested");
  const [confirmUnfriend, setConfirmUnfriend] = useState(false);

  const today = localDateStr();
  const savedEventIds = theirFavorites.filter((f) => f.type === "event").map((f) => f.refId);
  const interested = events.filter((e) => savedEventIds.includes(e.id) && (e.endDate || e.date) >= today);
  const past = events.filter((e) => savedEventIds.includes(e.id) && (e.endDate || e.date) < today);

  const isFriend = currentUserFriendUids.has(uid);
  const isPending = outgoingRequestUids.has(uid);
  const isSelf = uid === currentUser?.uid;

  // Only actually queries when they're a real, confirmed friend — the
  // rules enforce this too, but gating the call itself avoids a doomed
  // request and console noise for anyone who isn't. Friends-only, on
  // purpose: a booking is a real commitment ("I will be at this specific
  // place, on this date"), not a soft signal like a favorite, and that's
  // real physical-location information worth keeping away from strangers.
  const { bookings: theirBookings, bookingsLoading: theirBookingsLoading } = useMyBookings(isFriend || isSelf ? uid : null);
  // Their older saved/booked events aren't in the app-wide list (item 4,
  // 2026-12-06); read them once by id.
  useRequestEvents([...savedEventIds, ...theirBookings.map((b) => b.eventId)]);
  const booked = theirBookings
    // A parent's child-only bookings aren't games they're playing.
    .filter((b) => isSelf || isPlayedBooking(b))
    .map((b) => events.find((e) => e.id === b.eventId))
    .filter(Boolean)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (profileLoading) return <ProfileLoading onBack={onBack} />;
  if (!profile) {
    return (
      <div className="h-full flex flex-col items-center justify-center" style={{ backgroundColor: T.void }}>
        <p className="text-[13px]" style={{ ...body, color: T.ashDim }}>Player not found.</p>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto pb-6 lg:grid lg:content-start lg:items-start lg:[grid-template-columns:minmax(280px,340px)_minmax(0,1fr)]" style={{ backgroundColor: T.void }}>
      <div className="desk-head lg:col-span-2 px-6 pt-2 pb-4 flex items-center" style={{ borderBottom: `1px solid ${T.line}` }}>
        <button onClick={onBack} className="w-9 h-9 -ml-2 flex items-center justify-center">
          <ChevronLeft size={20} color={T.ash} />
        </button>
        <h1 className="flex-1 text-center text-[18px] font-semibold mr-9" style={{ ...display, color: T.ash }}>{profile.callsign}</h1>
      </div>

      <div className="px-6 pt-5 flex flex-col items-center text-center">
        {profile.avatarUrl ? (
          <div className="w-20 h-20 mb-3" style={{ backgroundImage: `url("${profile.avatarUrl}")`, backgroundSize: "cover", backgroundPosition: "center", borderRadius: 999, border: `1px solid ${T.line}` }} />
        ) : (
          <div className="w-20 h-20 mb-3 flex items-center justify-center text-[24px] font-semibold" style={{ ...display, background: T.panelAlt, borderRadius: 999, color: T.ash }}>
            {profile.callsign.charAt(0).toUpperCase()}
          </div>
        )}
        <div className="flex items-center gap-1.5 mb-1">
          <span className="text-[18px] font-semibold" style={{ ...display, color: T.ash }}>{profile.callsign}</span>
          {profile.verified && <BadgeCheck size={16} color={T.accent} />}
        </div>
        {creatorTag?.label && (
          <div className="mb-2 px-2.5 py-1 text-[10px] font-semibold uppercase" style={{ ...mono, letterSpacing: "0.16em", color: "#2a1302", background: "linear-gradient(90deg,#ffb347,#e8731c,#ffe1a8)", borderRadius: 999 }}>
            {creatorTag.label}
          </div>
        )}
        {profile.teamName && <div className="text-[12px] mb-3" style={{ ...body, color: T.ashDim }}>{profile.teamName}</div>}
        {!isSelf && profile.avatarUrl && <div className="mb-3"><ReportPhotoButton ownerKind="adult" ownerId={uid} target="profile" /></div>}

        {cardBeta && theirCard && (
          <div className="flex gap-2 mb-3">
            {!theirCard.optedOut && <button onClick={() => setViewingCard(true)} className="px-4 py-2 text-[12px] font-semibold" style={{ ...body, border: `1px solid ${T.line}`, color: T.ash, borderRadius: T.rPill }}>View card</button>}
            <button onClick={() => onOpenPlayerDeck?.(uid)} className="px-4 py-2 text-[12px] font-semibold" style={{ ...body, border: `1px solid ${T.line}`, color: T.ash, borderRadius: T.rPill }}>
              Deck{deckCount != null ? ` (${deckCount})` : ""}
            </button>
          </div>
        )}
        {viewingCard && theirCard && !theirCard.optedOut && <CardViewer card={theirCard} total={cardTotal} onClose={() => setViewingCard(false)} />}

        {!isSelf && (
          <>
            {isFriend ? (
              confirmUnfriend ? (
                <div className="flex gap-2 mb-4" style={{ maxWidth: 280 }}>
                  <button onClick={() => setConfirmUnfriend(false)} className="flex-1 py-2 text-[12px] font-medium" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>Cancel</button>
                  <button onClick={() => { cancelOrUnfriend(currentUser.uid, uid); setConfirmUnfriend(false); }} className="flex-1 py-2 text-[12px] font-semibold" style={{ ...display, background: T.alert, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowSm }}>Unfriend</button>
                </div>
              ) : (
                <button onClick={() => setConfirmUnfriend(true)} className="px-4 py-2 mb-4 text-[13px] font-semibold" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>Friends ✓</button>
              )
            ) : isPending ? (
              <span className="px-4 py-2 mb-4 text-[13px] font-medium" style={{ ...body, color: T.ashFaint }}>Request Sent</span>
            ) : (
              <button onClick={() => sendRequest(currentUser.uid, currentProfile, uid, profile)} className="px-4 py-2 mb-4 text-[13px] font-semibold" style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowSm }}>
                + Add Friend
              </button>
            )}
          </>
        )}
      </div>

      <div className="px-6 lg:pt-5">
        <div className="grid grid-cols-2 gap-2 mb-5">
          <div className="p-3 text-center" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <div className="text-[16px] font-semibold" style={{ ...display, color: T.ash }}>
              {profile.createdAt?.toDate ? profile.createdAt.toDate().getFullYear() : "—"}
            </div>
            <div className="text-[10px]" style={{ ...body, color: T.ashFaint }}>Member Since</div>
          </div>
          <div className="p-3 text-center" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <div className="text-[16px] font-semibold" style={{ ...display, color: T.ash }}>{theirPatches.length}</div>
            <div className="text-[10px]" style={{ ...body, color: T.ashFaint }}>Patches</div>
          </div>
        </div>

        {theirPatches.length > 0 && (
          <>
            <Eyebrow>Patches</Eyebrow>
            <div className="grid grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-2 mb-5">
              {theirPatches.map((p) => (
                <div key={p.id} className="aspect-square flex items-center justify-center" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                  <img src={p.imageUrl} alt={p.name} className="w-full h-full" style={{ objectFit: "contain", padding: 6 }} />
                </div>
              ))}
            </div>
          </>
        )}

        <div className="flex gap-1 mb-3" style={{ borderBottom: `1px solid ${T.line}` }}>
          {[["booked", "Reserved"], ["interested", "Interested"], ["past", "Past"]].map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className="px-3 py-2 text-[12px] font-semibold"
              style={{ ...body, color: tab === key ? T.ash : T.ashFaint, borderBottom: tab === key ? `2px solid ${T.ash}` : "2px solid transparent" }}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "booked" && (
          !isFriend && !isSelf ? (
            <p className="text-[12px] py-4 text-center" style={{ ...body, color: T.ashFaint }}>Only visible to friends.</p>
          ) : theirBookingsLoading ? (
            <p className="text-[12px] py-4 text-center" style={{ ...body, color: T.ashFaint }}>Loading…</p>
          ) : booked.length === 0 ? (
            <p className="text-[12px] py-4 text-center" style={{ ...body, color: T.ashFaint }}>No reserved games.</p>
          ) : (
            booked.map((ev) => (
              <button key={ev.id} onClick={() => onOpenEvent(ev)} className="mb-2 p-3 w-full text-left" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                <div className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>{ev.title}</div>
                <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>{ev.fieldName}<ClaimedBadge fieldId={ev.fieldId} size={11} /></div>
              </button>
            ))
          )
        )}
        {tab === "interested" && (
          interested.length === 0 ? <p className="text-[12px] py-4 text-center" style={{ ...body, color: T.ashFaint }}>Nothing upcoming.</p> :
          interested.map((ev) => (
            <button key={ev.id} onClick={() => onOpenEvent(ev)} className="mb-2 p-3 w-full text-left" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <div className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>{ev.title}</div>
              <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>{ev.fieldName}<ClaimedBadge fieldId={ev.fieldId} size={11} /></div>
            </button>
          ))
        )}
        {tab === "past" && (
          past.length === 0 ? <p className="text-[12px] py-4 text-center" style={{ ...body, color: T.ashFaint }}>No past events.</p> :
          past.map((ev) => (
            <button key={ev.id} onClick={() => onOpenEvent(ev)} className="mb-2 p-3 w-full text-left" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd, opacity: 0.7 }}>
              <div className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>{ev.title}</div>
              <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>{ev.fieldName}<ClaimedBadge fieldId={ev.fieldId} size={11} /></div>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

function TeamsTabContent({ onOpenTeam, profile, user, createTeam }) {
  const { T, display, body, mono } = useTheme();
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [teamName, setTeamName] = useState("");
  const [teamDesc, setTeamDesc] = useState("");
  const fileInputRef = useRef(null);
  const [pickedFile, setPickedFile] = useState(null);
  const [pickedPreview, setPickedPreview] = useState(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  // Players can be on several teams (2026-10-25). The one shown on their
  // profile is listed first, then the rest in the order they joined.
  const { memberships } = useMyTeamMemberships(user?.uid);
  // Item 4 (2026-12-06): my teams by id, plus the first 20 teams or a name
  // search, instead of every team in memory.
  const myTeamDocs = useTeamsByIds(memberships.map((m) => m.teamId));
  const { teams: directoryTeams, loading: teamsLoading } = useTeamDirectory(search);
  const searchTooShort = search.trim().length > 0 && search.trim().length < TEAM_SEARCH_MIN;
  const myTeams = memberships
    .map((m) => ({ ...m, team: myTeamDocs.find((t) => t.id === m.teamId) }))
    .filter((m) => m.team)
    .sort((a, b) => (b.teamId === profile?.teamId) - (a.teamId === profile?.teamId) || a.joinedAtMs - b.joinedAtMs)
    .map((m) => m.team);
  const filteredTeams = directoryTeams;

  const handlePick = () => fileInputRef.current?.click();
  const handleFileSelected = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPickedFile(file);
    setPickedPreview(URL.createObjectURL(file));
  };

  const handleCreate = async () => {
    if (!teamName.trim()) return;
    setCreating(true);
    setCreateError("");
    try {
      const patchBlob = pickedFile ? await resizeImageFile(pickedFile, 400, 0.9) : null;
      const teamId = await createTeam(user.uid, profile, { name: teamName.trim(), description: teamDesc.trim(), patchBlob });
      setShowCreate(false);
      setTeamName("");
      setTeamDesc("");
      setPickedFile(null);
      setPickedPreview(null);
      onOpenTeam(teamId);
    } catch (err) {
      setCreateError(err.message || "Couldn't create that team — try again.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="px-6 pt-4">
        {myTeams.length > 0 && (
          <>
            <Eyebrow>{myTeams.length > 1 ? "My Teams" : "My Team"}</Eyebrow>
            {myTeams.map((t) => {
              const shown = t.id === profile?.teamId;
              return (
                <button
                  key={t.id}
                  onClick={() => onOpenTeam(t.id)}
                  className="w-full mb-3 p-3 flex items-center gap-3 text-left transition-transform duration-100 active:scale-[0.98]"
                  style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd, ...(shown ? { outline: `1.5px solid ${T.accent}`, outlineOffset: -1 } : {}) }}
                >
                  <div className="w-14 h-14 flex-shrink-0 flex items-center justify-center" style={{ background: T.panelAlt, borderRadius: 4 }}>
                    {t.patchUrl ? (
                      <img src={t.patchUrl} alt={t.name} className="w-full h-full" style={{ objectFit: "contain" }} />
                    ) : (
                      <Shield size={22} color={T.ashDim} />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[15px] font-semibold" style={{ ...display, color: T.ash }}>{t.name}</div>
                    <div className="text-[11px]" style={{ ...body, color: shown ? T.accent : T.ashFaint }}>{shown ? "Shown on your profile" : "View roster & team info"}</div>
                  </div>
                  <ChevronRight size={16} color={T.ashFaint} />
                </button>
              );
            })}
            <div className="mb-2" />
          </>
        )}

        <div className="mb-4 flex items-center justify-between">
          <Eyebrow>{myTeams.length > 0 ? "Other Teams" : "Find a Team"}</Eyebrow>
          <button onClick={() => setShowCreate(!showCreate)} className="text-[12px] font-semibold" style={{ ...body, color: T.accent }}>
            {showCreate ? "Cancel" : "+ Create a Team"}
          </button>
        </div>

        {showCreate && (
          <div className="mb-4 p-4" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileSelected} className="hidden" />
            <div className="flex items-center gap-3 mb-3">
              <button onClick={handlePick} className="w-14 h-14 flex-shrink-0 flex items-center justify-center" style={{ background: T.panelAlt, borderRadius: T.rPill }}>
                {pickedPreview ? (
                  <img src={pickedPreview} alt="Preview" className="w-full h-full" style={{ objectFit: "contain" }} />
                ) : (
                  <Camera size={18} color={T.ashDim} />
                )}
              </button>
              <input
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="Team name"
                className="flex-1 px-3 py-2.5 text-[14px] bg-transparent outline-none"
                style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }}
              />
            </div>
            <textarea
              value={teamDesc}
              onChange={(e) => setTeamDesc(e.target.value)}
              placeholder="Short description (optional)"
              rows={2}
              className="w-full px-3 py-2.5 text-[13px] bg-transparent outline-none mb-3"
              style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash, resize: "none" }}
            />
            {createError && <p className="text-[11px] mb-2" style={{ ...body, color: T.alert }}>{createError}</p>}
            <button
              onClick={handleCreate}
              disabled={!teamName.trim() || creating}
              className="w-full py-2.5 text-[13px] font-semibold"
              style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd, opacity: !teamName.trim() || creating ? 0.5 : 1 }}
            >
              {creating ? "Creating…" : "Create Team"}
            </button>
          </div>
        )}

        <div className="mb-4 flex items-center gap-2 px-4 py-2.5" style={{ background: T.panel, borderRadius: T.rPill, boxShadow: T.shadowMd }}>
          <Users size={15} color={T.ashFaint} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search teams"
            className="flex-1 text-[13px] bg-transparent outline-none"
            style={{ ...body, color: T.ash }}
          />
        </div>

        {searchTooShort ? (
          <div className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>Keep typing — at least {TEAM_SEARCH_MIN} letters of a team name.</div>
        ) : teamsLoading ? (
          <div className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>{search.trim() ? "Searching…" : "Loading teams…"}</div>
        ) : filteredTeams.length === 0 ? (
          <div className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>
            {!search.trim() ? "No teams yet — be the first to create one." : `No teams start with "${search.trim()}".`}
          </div>
        ) : (
          filteredTeams.map((t) => (
            <button
              key={t.id}
              onClick={() => onOpenTeam(t.id)}
              className="w-full mb-3 p-3 flex items-center gap-3 text-left transition-transform duration-100 active:scale-[0.98]"
              style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}
            >
              <div className="w-12 h-12 flex-shrink-0 flex items-center justify-center" style={{ background: T.panelAlt, borderRadius: 4 }}>
                {t.patchUrl ? (
                  <img src={t.patchUrl} alt={t.name} className="w-full h-full" style={{ objectFit: "contain" }} />
                ) : (
                  <Shield size={18} color={T.ashDim} />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[14px] font-semibold" style={{ ...display, color: T.ash }}>{t.name}</div>
                {t.description && <div className="text-[11px] line-clamp-2 break-words" style={{ ...body, color: T.ashFaint }}>{t.description}</div>}
              </div>
              <ChevronRight size={16} color={T.ashFaint} />
            </button>
          ))
        )}
        {!search.trim() && !teamsLoading && filteredTeams.length >= TEAM_DIRECTORY_PAGE && (
          <p className="text-[12px] pb-4 text-center" style={{ ...body, color: T.ashFaint }}>Showing the first {TEAM_DIRECTORY_PAGE} teams. Search to find more.</p>
        )}
    </div>
  );
}

// ── Team event calendar & custom roles (2026-10-06, WhiteHorse Milsim) ──
// Calendar events live under teams/{teamId}/events — the team's own "we're
// attending this" posts (external ticket link, no Atlas booking). Public
// read, officer-only write. Roles are labels only; no permissions.

// Local-date "YYYY-MM-DD" (NOT toISOString, which is UTC and can be a day off).
function todayLocalStr() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

// Accepts "example.com/x" or "https://…"; returns a clean http(s) URL, ""
// for empty input, or null when it isn't a usable web link (blocks things
// like javascript: that would be dangerous in an href on a public page).
function normalizeWebUrl(raw) {
  const v = (raw || "").trim();
  if (!v) return "";
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withScheme);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

const RSVP_OPTIONS = [
  { status: "going", label: "Going" },
  { status: "interested", label: "Interested" },
  { status: "notGoing", label: "Not going" },
];

function TeamEventForm({ team, fields, atlasEvents, initial, onCancel, onSave, saving, error }) {
  const { T, display, body } = useTheme();
  const bannerInputRef = useRef(null);
  const [title, setTitle] = useState(initial?.title || "");
  const [date, setDate] = useState(initial?.date || "");
  const [endDate, setEndDate] = useState(initial?.endDate || "");
  const [startTime, setStartTime] = useState(initial?.startTime || "");
  const [endTime, setEndTime] = useState(initial?.endTime || "");
  const [fieldId, setFieldId] = useState(initial?.fieldId || null);
  const [fieldName, setFieldName] = useState(initial?.fieldName || "");
  const [locationName, setLocationName] = useState(initial?.locationName || "");
  const [pickingField, setPickingField] = useState(false);
  const [fieldSearch, setFieldSearch] = useState("");
  const [regionalArea, setRegionalArea] = useState(initial?.regionalArea || "");
  const [ticketUrl, setTicketUrl] = useState(initial?.ticketUrl || "");
  const [opordUrl, setOpordUrl] = useState(initial?.opordUrl || "");
  const [bannerBlob, setBannerBlob] = useState(null);
  const [bannerPreview, setBannerPreview] = useState(initial?.bannerUrl || null);
  const [removeBanner, setRemoveBanner] = useState(false);
  const [localError, setLocalError] = useState("");
  // "atlas" = link a live Atlas event (details are pulled from it);
  // "manual" = a milsim event that isn't an Atlas event (typed in by hand).
  const [mode, setMode] = useState(initial?.atlasEventId ? "atlas" : "manual");
  const [atlasEventId, setAtlasEventId] = useState(initial?.atlasEventId || null);
  const [eventSearch, setEventSearch] = useState("");

  const inputStyle = { ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash };
  // iOS Safari gives native date/time inputs an intrinsic width wider than a
  // flex child, so they spill out of their container. Strip the native
  // appearance, let them shrink (minWidth 0), and keep a fixed height since
  // an unstyled empty date input otherwise collapses on iOS.
  const dateTimeStyle = { ...inputStyle, display: "block", minWidth: 0, width: "100%", maxWidth: "100%", boxSizing: "border-box", WebkitAppearance: "none", appearance: "none", minHeight: 38, textAlign: "left" };

  const handleBannerSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const resized = await resizeImageFile(file, 1200, 0.85);
      setBannerBlob(resized);
      setBannerPreview(URL.createObjectURL(resized));
      setRemoveBanner(false);
    } catch (err) {
      setLocalError("Couldn't use that image — try another.");
    }
  };

  const pickedAtlasEvent = (atlasEvents || []).find((e) => e.id === atlasEventId) || null;
  const linkableEvents = (atlasEvents || [])
    .filter((e) => !e.canceled && (e.endDate || e.date) >= todayLocalStr())
    .filter((e) => `${e.title} ${e.fieldName}`.toLowerCase().includes(eventSearch.toLowerCase()))
    .sort((a, b) => a.date.localeCompare(b.date));

  const handleSave = () => {
    setLocalError("");
    if (mode === "atlas") {
      if (!pickedAtlasEvent) return setLocalError("Pick the Atlas event to link.");
      const opordLinked = normalizeWebUrl(opordUrl);
      if (opordLinked === null) return setLocalError("OPORD link doesn't look like a valid web address.");
      // Snapshot of the Atlas event's basics, kept only as a fallback for
      // if it's later canceled or removed; the card always shows the live
      // event while it exists. Manual-only fields are cleared.
      onSave(
        {
          atlasEventId: pickedAtlasEvent.id,
          title: pickedAtlasEvent.title,
          date: pickedAtlasEvent.date,
          endDate: pickedAtlasEvent.endDate || null,
          startTime: pickedAtlasEvent.startTime || null,
          endTime: pickedAtlasEvent.endTime || null,
          fieldId: pickedAtlasEvent.fieldId || null,
          fieldName: pickedAtlasEvent.fieldName || null,
          locationName: null,
          regionalArea: null,
          ticketUrl: null,
          opordUrl: opordLinked || null,
        },
        null,
        !!initial?.bannerUrl // drop a manual banner left over from before linking
      );
      return;
    }
    if (!title.trim()) return setLocalError("Give the event a name.");
    if (!date) return setLocalError("Pick a start date.");
    if (endDate && endDate < date) return setLocalError("End date can't be before the start date.");
    const ticket = normalizeWebUrl(ticketUrl);
    if (ticket === null) return setLocalError("Ticket link doesn't look like a valid web address.");
    const opord = normalizeWebUrl(opordUrl);
    if (opord === null) return setLocalError("OPORD link doesn't look like a valid web address.");
    onSave(
      {
        atlasEventId: null,
        title: title.trim(),
        date,
        endDate: endDate || null,
        startTime: startTime || null,
        endTime: endTime || null,
        fieldId: fieldId || null,
        fieldName: fieldId ? fieldName : null,
        locationName: fieldId ? null : locationName.trim() || null,
        regionalArea: regionalArea.trim() || null,
        ticketUrl: ticket || null,
        opordUrl: opord || null,
      },
      bannerBlob,
      removeBanner && !bannerBlob
    );
  };

  return (
    <div className="mb-4 p-3 flex flex-col gap-2" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
      <button
        onClick={() => { setMode(mode === "atlas" ? "manual" : "atlas"); setLocalError(""); }}
        className="text-[12px] font-semibold text-left"
        style={{ ...body, color: T.accent }}
      >
        {mode === "atlas" ? "Enter event details manually instead" : "Link an event that's on Atlas instead"}
      </button>
      {mode === "atlas" ? (
        pickedAtlasEvent ? (
          <div className="flex items-center justify-between gap-3 px-3 py-2" style={{ background: T.panelAlt, borderRadius: 4, border: `1px solid ${T.line}` }}>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold truncate" style={{ ...display, color: T.ash }}>{pickedAtlasEvent.title}</div>
              <div className="text-[11px]" style={{ ...body, color: T.ashDim }}>
                {pickedAtlasEvent.fieldName}<ClaimedBadge fieldId={pickedAtlasEvent.fieldId} size={11} />{pickedAtlasEvent.fieldName ? " · " : ""}{formatDate(pickedAtlasEvent.date, pickedAtlasEvent.endDate)}
              </div>
            </div>
            <button onClick={() => setAtlasEventId(null)} className="text-[11px] font-semibold flex-shrink-0" style={{ ...body, color: T.accent }}>Change</button>
          </div>
        ) : (
          <div className="p-2" style={{ background: T.panelAlt, borderRadius: 4, border: `1px solid ${T.line}` }}>
            <input value={eventSearch} onChange={(e) => setEventSearch(e.target.value)} placeholder="Search Atlas events…"
              className="w-full mb-2 px-3 py-2 text-[13px] outline-none" style={{ ...body, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
            <div style={{ maxHeight: 220, overflowY: "auto" }}>
              {linkableEvents.length === 0 && (
                <p className="text-[12px] py-2" style={{ ...body, color: T.ashFaint }}>No matching upcoming Atlas events.</p>
              )}
              {linkableEvents.map((e) => (
                <button key={e.id} onClick={() => { setAtlasEventId(e.id); setEventSearch(""); }}
                  className="w-full py-2 text-left" style={{ ...body, color: T.ash }}>
                  <div className="text-[13px]">{e.title}</div>
                  <div className="text-[11px]" style={{ color: T.ashFaint }}>{e.fieldName}<ClaimedBadge fieldId={e.fieldId} size={11} />{e.fieldName ? " · " : ""}{formatDate(e.date, e.endDate)}</div>
                </button>
              ))}
            </div>
          </div>
        )
      ) : (
      <>
      <input ref={bannerInputRef} type="file" accept="image/*" onChange={handleBannerSelected} className="hidden" />
      {bannerPreview && !removeBanner ? (
        <div className="relative w-full" style={{ height: 120, borderRadius: 6, overflow: "hidden", background: T.panelAlt }}>
          <img src={bannerPreview} alt="" className="w-full h-full" style={{ objectFit: "cover" }} />
          <button
            onClick={() => { setRemoveBanner(true); setBannerBlob(null); }}
            className="absolute top-1.5 right-1.5 w-6 h-6 flex items-center justify-center"
            style={{ background: "rgba(0,0,0,0.6)", borderRadius: 12 }}
            aria-label="Remove banner"
          >
            <X size={13} color="#fff" />
          </button>
        </div>
      ) : (
        <button
          onClick={() => bannerInputRef.current?.click()}
          className="w-full py-6 text-[12px] font-medium flex items-center justify-center gap-2"
          style={{ ...body, color: T.accent, border: `1px dashed ${T.line}`, borderRadius: 6 }}
        >
          <Camera size={14} /> Add banner image
        </button>
      )}
      {bannerPreview && !removeBanner && (
        <button onClick={() => bannerInputRef.current?.click()} className="text-[11px] font-semibold text-left" style={{ ...body, color: T.accent }}>
          Change banner
        </button>
      )}

      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Event name" maxLength={100}
        className="w-full px-3 py-2 text-[13px] outline-none" style={inputStyle} />

      <div className="flex gap-2">
        <label className="flex-1 min-w-0 text-[10px]" style={{ ...body, color: T.ashFaint }}>
          Start date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full mt-0.5 px-2 py-2 text-[13px] outline-none" style={dateTimeStyle} />
        </label>
        <label className="flex-1 min-w-0 text-[10px]" style={{ ...body, color: T.ashFaint }}>
          End date (optional)
          <input type="date" value={endDate} min={date || undefined} onChange={(e) => setEndDate(e.target.value)} className="w-full mt-0.5 px-2 py-2 text-[13px] outline-none" style={dateTimeStyle} />
        </label>
      </div>
      <div className="flex gap-2">
        <label className="flex-1 min-w-0 text-[10px]" style={{ ...body, color: T.ashFaint }}>
          Start time
          <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-full mt-0.5 px-2 py-2 text-[13px] outline-none" style={dateTimeStyle} />
        </label>
        <label className="flex-1 min-w-0 text-[10px]" style={{ ...body, color: T.ashFaint }}>
          End time
          <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="w-full mt-0.5 px-2 py-2 text-[13px] outline-none" style={dateTimeStyle} />
        </label>
      </div>

      <div className="text-[10px]" style={{ ...body, color: T.ashFaint }}>Location</div>
      {fieldId && !pickingField ? (
        <div className="flex items-center justify-between px-3 py-2" style={{ background: T.panelAlt, borderRadius: 4, border: `1px solid ${T.line}` }}>
          <span className="text-[13px]" style={{ ...body, color: T.ash }}>{fieldName}<ClaimedBadge fieldId={fieldId} size={13} /></span>
          <button onClick={() => { setFieldId(null); setFieldName(""); setPickingField(true); }} className="text-[11px] font-semibold" style={{ ...body, color: T.accent }}>
            Change
          </button>
        </div>
      ) : pickingField ? (
        <div className="p-2" style={{ background: T.panelAlt, borderRadius: 4, border: `1px solid ${T.line}` }}>
          <input value={fieldSearch} onChange={(e) => setFieldSearch(e.target.value)} placeholder="Search fields…"
            className="w-full mb-2 px-3 py-2 text-[13px] outline-none" style={{ ...body, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }} />
          <div style={{ maxHeight: 180, overflowY: "auto" }}>
            {(fields || [])
              .filter((f) => !["relocated", "closed", "no-airsoft", "delisted"].includes(f.status))
              .filter((f) => f.name.toLowerCase().includes(fieldSearch.toLowerCase()))
              .map((f) => (
                <button key={f.id}
                  onClick={() => { setFieldId(f.id); setFieldName(f.name); setPickingField(false); setFieldSearch(""); }}
                  className="w-full py-2 text-left text-[13px]" style={{ ...body, color: T.ash }}>
                  {f.name}<ClaimedBadge claimed={f.ownerId} size={12} /> <span style={{ color: T.ashFaint }}>· {f.city}</span>
                </button>
              ))}
          </div>
          <button onClick={() => { setPickingField(false); setFieldSearch(""); }} className="text-[11px] font-medium mt-1" style={{ ...body, color: T.ashFaint }}>Cancel</button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <button onClick={() => setPickingField(true)} className="w-full py-2 text-[12px] font-medium"
            style={{ ...body, color: T.accent, border: `1px dashed ${T.line}`, borderRadius: T.rPill }}>
            Choose a field in Atlas
          </button>
          <input value={locationName} onChange={(e) => setLocationName(e.target.value)} placeholder="…or type a location (not on Atlas)" maxLength={120}
            className="w-full px-3 py-2 text-[13px] outline-none" style={inputStyle} />
        </div>
      )}

      <input value={regionalArea} onChange={(e) => setRegionalArea(e.target.value)} placeholder="Regional area (e.g. Region 1)" maxLength={100}
        className="w-full px-3 py-2 text-[13px] outline-none" style={inputStyle} />
      <input value={ticketUrl} onChange={(e) => setTicketUrl(e.target.value)} placeholder="Ticket link" inputMode="url" autoCapitalize="none"
        className="w-full px-3 py-2 text-[13px] outline-none" style={inputStyle} />
      </>
      )}
      <input value={opordUrl} onChange={(e) => setOpordUrl(e.target.value)} placeholder="OPORD link (Google Docs, etc.)" inputMode="url" autoCapitalize="none"
        className="w-full px-3 py-2 text-[13px] outline-none" style={inputStyle} />
      <p className="text-[10px]" style={{ ...body, color: T.ashFaint }}>The OPORD link is visible to anyone who opens this team page.</p>

      {(localError || error) && <p className="text-[12px]" style={{ ...body, color: T.alert }}>{localError || error}</p>}
      <div className="flex gap-2">
        <button onClick={onCancel} className="flex-1 py-2 text-[12px] font-medium" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>
          Cancel
        </button>
        <button onClick={handleSave} disabled={saving}
          className="flex-1 py-2 text-[12px] font-semibold"
          style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd, opacity: saving ? 0.6 : 1 }}>
          {saving ? "Saving…" : initial ? "Save changes" : "Add event"}
        </button>
      </div>
    </div>
  );
}

function TeamEventCard({ team, event, user, profile, isMember, isOfficer, onEdit, onDelete, onOpenEvent, past, highlighted }) {
  const { T, display, body } = useTheme();
  const { setTeamEventRsvp, clearTeamEventRsvp } = useTeamActions();
  const myStatus = useMyTeamEventRsvp(team.id, event.id, user?.uid);
  const rsvps = useTeamEventRsvps(team.id, event.id, isMember);
  const [showWho, setShowWho] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [shareState, setShareState] = useState(null);
  const cardRef = useRef(null);

  useEffect(() => {
    if (highlighted) cardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlighted]);

  const handleShare = async () => {
    const url = `https://playerapp.airsoftatlas.app/?team=${team.id}&event=${event.id}`;
    const text = `${team.name}: ${event.title} — ${formatDate(event.date, event.endDate)}`;
    const result = await shareContent(event.title, text, url);
    if (result === "copied") {
      setShareState("copied");
      setTimeout(() => setShareState(null), 2000);
    }
  };

  const options = isMember ? RSVP_OPTIONS : RSVP_OPTIONS.filter((o) => o.status === "interested");
  const location = event.fieldName || event.locationName;
  const timeLine = [event.startTime && formatTimeStr(event.startTime), event.endTime && formatTimeStr(event.endTime)].filter(Boolean).join(" – ");

  const choose = async (status) => {
    if (!user) return;
    setBusy(true);
    setErr("");
    try {
      if (myStatus === status) await clearTeamEventRsvp(team.id, event.id, user.uid);
      else await setTeamEventRsvp(team.id, event.id, user.uid, profile, status);
    } catch (e) {
      setErr("Couldn't update your response — try again.");
    } finally {
      setBusy(false);
    }
  };

  const linkStyle = { ...body, border: `1px solid ${T.line}`, color: T.accent, borderRadius: T.rPill };
  const groups = RSVP_OPTIONS.map((o) => ({ ...o, people: rsvps.filter((r) => r.status === o.status) }));

  return (
    <div ref={cardRef} className="mb-3 overflow-hidden" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd, opacity: past ? 0.8 : 1, outline: highlighted ? `2px solid ${T.accent}` : "none" }}>
      {event.bannerUrl && <img src={event.bannerUrl} alt="" className="w-full" style={{ height: 120, objectFit: "cover" }} />}
      <div className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="text-[14px] font-semibold" style={{ ...display, color: T.ash }}>{event.title}</div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button onClick={handleShare} className="w-6 h-6 flex items-center justify-center" aria-label="Share event invite">
              {shareState === "copied" ? <Check size={15} color={T.good} /> : <Share2 size={14} color={T.ashDim} />}
            </button>
          {isOfficer && (
            <div className="flex gap-2 flex-shrink-0">
              <button onClick={() => onEdit(event)} className="text-[11px] font-semibold" style={{ ...body, color: T.accent }}>Edit</button>
              <button onClick={() => onDelete(event)} className="text-[11px] font-semibold" style={{ ...body, color: T.alert }}>Delete</button>
            </div>
          )}
          </div>
        </div>
        {event._atlas && <div className="mt-1"><Tag tone="accent">ON ATLAS</Tag></div>}
        <div className="text-[12px] mt-1" style={{ ...body, color: T.ashDim }}>
          {formatDate(event.date, event.endDate)}{timeLine ? ` · ${timeLine}` : ""}{event._atlas && !isPriceHidden(event._atlas) ? ` · ${eventPriceLabel(event._atlas, eventStateFor(event._atlas))}` : ""}
        </div>
        {(location || event.regionalArea) && (
          <div className="flex items-center gap-1.5 mt-1">
            <MapPin size={12} color={T.ashFaint} />
            <span className="text-[12px]" style={{ ...body, color: T.ashDim }}>
              {location}{event.fieldName && <ClaimedBadge fieldId={event.fieldId} size={12} />}{location && event.regionalArea ? " · " : ""}{event.regionalArea}
            </span>
          </div>
        )}

        {event._atlasMissing && (
          <p className="text-[11px] mt-1" style={{ ...body, color: T.ashFaint }}>This event is no longer listed on Atlas.</p>
        )}

        {(event._atlas || event.ticketUrl || event.opordUrl) && (
          <div className="flex gap-2 mt-2">
            {event._atlas && (
              <button onClick={() => onOpenEvent(event._atlas)} className="px-3 py-1.5 text-[11px] font-semibold" style={{ ...body, background: T.cta, color: T.inverse, borderRadius: T.rPill }}>
                View in Atlas
              </button>
            )}
            {!event._atlas && event.ticketUrl && (
              <a href={event.ticketUrl} target="_blank" rel="noreferrer noopener" className="px-3 py-1.5 text-[11px] font-semibold" style={linkStyle}>Tickets</a>
            )}
            {event.opordUrl && (
              <a href={event.opordUrl} target="_blank" rel="noreferrer noopener" className="px-3 py-1.5 text-[11px] font-semibold" style={linkStyle}>OPORD</a>
            )}
          </div>
        )}

        {!past && user && (
          <div className="flex gap-1.5 mt-3">
            {options.map((o) => {
              const active = myStatus === o.status;
              return (
                <button key={o.status} onClick={() => choose(o.status)} disabled={busy}
                  className="flex-1 py-1.5 text-[11px] font-semibold"
                  style={{
                    ...body,
                    borderRadius: T.rPill,
                    background: active ? T.cta : "transparent",
                    color: active ? T.inverse : T.ashDim,
                    border: `1px solid ${active ? T.cta : T.line}`,
                    opacity: busy ? 0.6 : 1,
                  }}>
                  {o.label}
                </button>
              );
            })}
          </div>
        )}
        {err && <p className="text-[11px] mt-1" style={{ ...body, color: T.alert }}>{err}</p>}
        {!isMember && !past && user && myStatus === "interested" && (
          <p className="text-[10px] mt-1" style={{ ...body, color: T.ashFaint }}>Only team members see who's attending.</p>
        )}

        {isMember && (
          <>
            <button onClick={() => setShowWho((v) => !v)} className="text-[11px] font-medium mt-2" style={{ ...body, color: T.ashFaint }}>
              {groups.map((g) => `${g.people.length} ${g.label.toLowerCase()}`).join(" · ")} {showWho ? "▴" : "▾"}
            </button>
            {showWho && (
              <div className="mt-1 flex flex-col gap-1">
                {groups.map((g) => (
                  <div key={g.status} className="text-[11px]" style={{ ...body, color: T.ashDim }}>
                    <span style={{ color: T.ashFaint }}>{g.label}: </span>
                    {g.people.length ? g.people.map((p) => p.callsign).join(", ") : "—"}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function TeamCalendarSection({ team, user, profile, isMember, isOfficer, fields, atlasEvents, onOpenEvent, highlightEventId }) {
  const { T, body } = useTheme();
  const { events: rawEvents } = useTeamEvents(team.id);
  const { createTeamEvent, updateTeamEvent, deleteTeamEvent } = useTeamActions();
  // Linked Atlas events that are already past aren't in the app-wide list
  // (item 4, 2026-12-06); read them once by id.
  useRequestEvents(rawEvents.map((e) => e.atlasEventId));
  // A team event linked to a live Atlas event shows that event's current
  // details (so a reschedule or price change follows automatically); the
  // stored copy is only the fallback if it's canceled or removed. Resolved
  // here, before sorting and the past/upcoming split, so the live date wins.
  const events = rawEvents.map((e) => {
    if (!e.atlasEventId) return e;
    const live = (atlasEvents || []).find((a) => a.id === e.atlasEventId);
    if (!live || live.canceled) return { ...e, _atlasMissing: true };
    return {
      ...e,
      _atlas: live,
      title: live.title,
      date: live.date,
      endDate: live.endDate || null,
      startTime: live.startTime || null,
      endTime: live.endTime || null,
      fieldId: live.fieldId || null,
      fieldName: live.fieldName || null,
      bannerUrl: live.imageUrl || null,
    };
  });
  const [formOpen, setFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [showPast, setShowPast] = useState(false);

  const today = todayLocalStr();
  const isPast = (e) => (e.endDate || e.date) < today;
  const upcoming = events.filter((e) => !isPast(e)).sort((a, b) => a.date.localeCompare(b.date));
  const past = events.filter(isPast).sort((a, b) => b.date.localeCompare(a.date));

  // A shared link to an event that's already past lives in the collapsed
  // "Past events" list — open it so the link doesn't land on nothing.
  useEffect(() => {
    if (highlightEventId && past.some((e) => e.id === highlightEventId)) setShowPast(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightEventId, events.length]);

  const closeForm = () => { setFormOpen(false); setEditingEvent(null); setFormError(""); };

  const handleSave = async (fieldsData, bannerBlob, removeBanner) => {
    setSaving(true);
    setFormError("");
    try {
      if (editingEvent) await updateTeamEvent(team.id, editingEvent.id, fieldsData, bannerBlob, removeBanner);
      else await createTeamEvent(team.id, user.uid, fieldsData, bannerBlob);
      closeForm();
    } catch (err) {
      console.error("save team event:", err);
      setFormError("Couldn't save the event — try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (event) => {
    if (!window.confirm(`Delete "${event.title}"? This can't be undone.`)) return;
    try {
      await deleteTeamEvent(team.id, event.id);
    } catch (err) {
      console.error("delete team event:", err);
      setFormError("Couldn't delete the event — try again.");
    }
  };

  const card = (e, isPastCard) => (
    <TeamEventCard key={e.id} team={team} event={e} user={user} profile={profile} isMember={isMember} isOfficer={isOfficer} onOpenEvent={onOpenEvent}
      highlighted={e.id === highlightEventId} past={isPastCard} onEdit={(ev) => { setEditingEvent(ev); setFormOpen(true); }} onDelete={handleDelete} />
  );

  return (
    <>
      <Eyebrow>Events</Eyebrow>
      {isOfficer && !formOpen && (
        <button onClick={() => setFormOpen(true)} className="w-full mb-3 p-3 text-left text-[13px] font-medium"
          style={{ ...body, color: T.accent, border: `1px dashed ${T.line}`, borderRadius: T.rPill }}>
          + Add an event
        </button>
      )}
      {formOpen && (
        <TeamEventForm key={editingEvent?.id || "new"} team={team} fields={fields} atlasEvents={atlasEvents} initial={editingEvent}
          onCancel={closeForm} onSave={handleSave} saving={saving} error={formError} />
      )}
      {!formOpen && formError && <p className="text-[12px] mb-2" style={{ ...body, color: T.alert }}>{formError}</p>}

      {upcoming.length === 0 && !formOpen && (
        <p className="text-[12px] mb-4" style={{ ...body, color: T.ashFaint }}>No upcoming events posted.</p>
      )}
      {upcoming.map((e) => card(e, false))}

      {past.length > 0 && (
        <>
          <button onClick={() => setShowPast((v) => !v)} className="text-[12px] font-semibold mb-2 mt-1" style={{ ...body, color: T.ashDim }}>
            Past events ({past.length}) {showPast ? "▴" : "▾"}
          </button>
          {showPast && past.map((e) => card(e, true))}
        </>
      )}
      <div className="mb-3" />
    </>
  );
}

// Officer-only role manager (create / edit / delete). Everyone can see the
// role list; assignment to members happens in the roster.
// Collapsible section header for Team Ranks / Team Roles — same ▴/▾ idiom
// as the "Past events" and "who's going" toggles. Collapsed by default.
function CollapsibleEyebrow({ label, count, open, onToggle }) {
  const { T, mono } = useTheme();
  return (
    <button
      onClick={onToggle}
      aria-expanded={open}
      className="w-full flex items-center justify-between text-[10px] font-semibold uppercase mb-2 text-left"
      style={{ ...mono, color: T.ashFaint, letterSpacing: "0.08em" }}
    >
      <span>{label}{count > 0 ? ` (${count})` : ""}</span>
      <span>{open ? "▴" : "▾"}</span>
    </button>
  );
}

function TeamRolesSection({ team, user, members, roles, isOfficer }) {
  const { T, display, body } = useTheme();
  const { createTeamRole, reorderTeamRoles, updateTeamRole, deleteTeamRole } = useTeamActions();
  const [open, setOpen] = useState(false); // collapsed by default
  const [editingId, setEditingId] = useState(null); // role id, or "new"
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const startNew = () => { setEditingId("new"); setTitle(""); setDescription(""); setError(""); };
  const startEdit = (r) => { setEditingId(r.id); setTitle(r.title || ""); setDescription(r.description || ""); setError(""); };
  const cancel = () => { setEditingId(null); setError(""); };

  const save = async () => {
    if (!title.trim()) return setError("A role needs a title.");
    setSaving(true);
    setError("");
    try {
      const data = { title: title.trim(), description: description.trim() };
      if (editingId === "new") await createTeamRole(team.id, user.uid, data, roles);
      else await updateTeamRole(team.id, editingId, data);
      setEditingId(null);
    } catch (err) {
      console.error("save role:", err);
      setError("Couldn't save the role — try again.");
    } finally {
      setSaving(false);
    }
  };

  const move = async (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= roles.length) return;
    const next = [...roles];
    [next[index], next[target]] = [next[target], next[index]];
    setError("");
    try {
      await reorderTeamRoles(team.id, next);
    } catch (err) {
      console.error("move role:", err);
      setError("Couldn't reorder — try again.");
    }
  };

  const remove = async (r) => {
    if (!window.confirm(`Delete the "${r.title}" role? It will be removed from anyone who holds it.`)) return;
    try {
      await deleteTeamRole(team.id, r.id, members);
    } catch (err) {
      console.error("delete role:", err);
      setError("Couldn't delete the role — try again.");
    }
  };

  if (!isOfficer && roles.length === 0) return null;

  const inputStyle = { ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash };

  return (
    <>
      <CollapsibleEyebrow label="Team Roles" count={roles.length} open={open} onToggle={() => setOpen((o) => !o)} />
      {!open && <div className="mb-5" />}
      {open && (<>
      <div className="flex flex-col gap-2 mb-3">
        {roles.map((r, i) => (
          <div key={r.id} className="p-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <div className="flex items-start justify-between gap-2">
              <div className="text-[13px] font-semibold" style={{ ...display, color: T.ash }}>{r.title}</div>
              {isOfficer && (
                <div className="flex flex-col items-end gap-1 flex-shrink-0">
                  <div className="flex gap-2">
                    <button onClick={() => startEdit(r)} className="text-[11px] font-semibold" style={{ ...body, color: T.accent }}>Edit</button>
                    <button onClick={() => remove(r)} className="text-[11px] font-semibold" style={{ ...body, color: T.alert }}>Delete</button>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up" className="text-[13px]" style={{ ...body, color: T.ashDim, opacity: i === 0 ? 0.3 : 1 }}>↑</button>
                    <button onClick={() => move(i, 1)} disabled={i === roles.length - 1} aria-label="Move down" className="text-[13px]" style={{ ...body, color: T.ashDim, opacity: i === roles.length - 1 ? 0.3 : 1 }}>↓</button>
                  </div>
                </div>
              )}
            </div>
            {r.description && <p className="text-[12px] mt-1" style={{ ...body, color: T.ashDim }}>{r.description}</p>}
          </div>
        ))}
      </div>

      {isOfficer && editingId && (
        <div className="mb-3 p-3 flex flex-col gap-2" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Role title (e.g. Medic)" maxLength={50}
            className="w-full px-3 py-2 text-[13px] outline-none" style={inputStyle} />
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What does this role do?" rows={2} maxLength={300}
            className="w-full px-3 py-2 text-[13px] outline-none" style={{ ...inputStyle, resize: "none" }} />
          {error && <p className="text-[12px]" style={{ ...body, color: T.alert }}>{error}</p>}
          <div className="flex gap-2">
            <button onClick={cancel} className="flex-1 py-2 text-[12px] font-medium" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>Cancel</button>
            <button onClick={save} disabled={saving} className="flex-1 py-2 text-[12px] font-semibold"
              style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd, opacity: saving ? 0.6 : 1 }}>
              {saving ? "Saving…" : "Save role"}
            </button>
          </div>
        </div>
      )}
      {isOfficer && !editingId && (
        <>
          {error && <p className="text-[12px] mb-2" style={{ ...body, color: T.alert }}>{error}</p>}
          <button onClick={startNew} className="w-full mb-5 p-3 text-left text-[13px] font-medium"
            style={{ ...body, color: T.accent, border: `1px dashed ${T.line}`, borderRadius: T.rPill }}>
            + Add a role
          </button>
        </>
      )}
      </>)}
    </>
  );
}

// Team ranks: an officer-defined, military-style ladder. Everyone sees the
// list (insignia, name, what it takes to earn it) so they know what's
// achievable; officers get add/edit/delete/reorder. Shown highest first.
function TeamRanksSection({ team, user, members, ranks, isOfficer }) {
  const { T, display, body } = useTheme();
  const { createTeamRank, updateTeamRank, deleteTeamRank, swapTeamRankOrder } = useTeamActions();
  const [open, setOpen] = useState(false); // collapsed by default
  const [editingId, setEditingId] = useState(null); // rank id, or "new"
  const [title, setTitle] = useState("");
  const [requirements, setRequirements] = useState("");
  const [imageBlob, setImageBlob] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef(null);

  const reset = () => { setImageBlob(null); setPreviewUrl(null); setRemoveImage(false); setError(""); };
  const startNew = () => { reset(); setEditingId("new"); setTitle(""); setRequirements(""); };
  const startEdit = (r) => { reset(); setEditingId(r.id); setTitle(r.title || ""); setRequirements(r.requirements || ""); setPreviewUrl(r.imageUrl || null); };
  const cancel = () => { setEditingId(null); reset(); };

  const pickImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    try {
      // PNG so a transparent insignia stays transparent.
      const blob = await resizeImageFile(file, 256, 1, "image/png");
      setImageBlob(blob);
      setRemoveImage(false);
      setPreviewUrl(URL.createObjectURL(blob));
    } catch (err) {
      setError("Couldn't use that image — try a different one.");
    }
  };

  const clearImage = () => { setImageBlob(null); setPreviewUrl(null); setRemoveImage(true); };

  const save = async () => {
    if (!title.trim()) return setError("A rank needs a name.");
    setSaving(true);
    setError("");
    try {
      const data = { title: title.trim(), requirements: requirements.trim(), imageBlob };
      if (editingId === "new") {
        const nextOrder = ranks.length ? Math.max(...ranks.map((r) => r.order ?? 0)) + 1 : 0;
        await createTeamRank(team.id, user.uid, { ...data, order: nextOrder });
      } else {
        await updateTeamRank(team.id, editingId, { ...data, removeImage });
      }
      setEditingId(null);
      reset();
    } catch (err) {
      console.error("save rank:", err);
      setError("Couldn't save the rank — try again.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (r) => {
    if (!window.confirm(`Delete the "${r.title}" rank? It will be removed from anyone who holds it.`)) return;
    try {
      await deleteTeamRank(team.id, r.id, members);
    } catch (err) {
      console.error("delete rank:", err);
      setError("Couldn't delete the rank — try again.");
    }
  };

  const move = async (index, delta) => {
    const other = ranks[index + delta];
    if (!other) return;
    setError("");
    try {
      await swapTeamRankOrder(team.id, ranks[index], other);
    } catch (err) {
      console.error("move rank:", err);
      setError("Couldn't reorder — try again.");
    }
  };

  if (!isOfficer && ranks.length === 0) return null;

  const inputStyle = { ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash };

  return (
    <>
      <CollapsibleEyebrow label="Team Ranks" count={ranks.length} open={open} onToggle={() => setOpen((o) => !o)} />
      {!open && <div className="mb-5" />}
      {open && (<>
      <div className="flex flex-col gap-2 mb-3">
        {ranks.map((r, i) => (
          <div key={r.id} className="p-3 flex items-start gap-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            {r.imageUrl && (
              <img src={r.imageUrl} alt={r.title} className="w-12 h-12 flex-shrink-0" style={{ objectFit: "contain" }} />
            )}
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-semibold" style={{ ...display, color: T.ash }}>{r.title}</div>
              {r.requirements && <p className="text-[12px] mt-1 whitespace-pre-wrap" style={{ ...body, color: T.ashDim }}>{r.requirements}</p>}
            </div>
            {isOfficer && (
              <div className="flex flex-col items-end gap-1 flex-shrink-0">
                <div className="flex gap-2">
                  <button onClick={() => startEdit(r)} className="text-[11px] font-semibold" style={{ ...body, color: T.accent }}>Edit</button>
                  <button onClick={() => remove(r)} className="text-[11px] font-semibold" style={{ ...body, color: T.alert }}>Delete</button>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up" className="text-[13px]" style={{ ...body, color: T.ashDim, opacity: i === 0 ? 0.3 : 1 }}>↑</button>
                  <button onClick={() => move(i, 1)} disabled={i === ranks.length - 1} aria-label="Move down" className="text-[13px]" style={{ ...body, color: T.ashDim, opacity: i === ranks.length - 1 ? 0.3 : 1 }}>↓</button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {isOfficer && editingId && (
        <div className="mb-3 p-3 flex flex-col gap-2" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Rank name (e.g. Sergeant)" maxLength={50}
            className="w-full px-3 py-2 text-[13px] outline-none" style={inputStyle} />
          <textarea value={requirements} onChange={(e) => setRequirements(e.target.value)} placeholder="Requirements for this rank (optional)" rows={3} maxLength={500}
            className="w-full px-3 py-2 text-[13px] outline-none" style={{ ...inputStyle, resize: "none" }} />
          <input ref={fileRef} type="file" accept="image/*" onChange={pickImage} className="hidden" />
          <div className="flex items-center gap-3">
            {previewUrl ? (
              <img src={previewUrl} alt="Insignia preview" className="w-12 h-12 flex-shrink-0" style={{ objectFit: "contain" }} />
            ) : (
              <div className="w-12 h-12 flex-shrink-0 flex items-center justify-center text-[10px]" style={{ ...body, background: T.panelAlt, borderRadius: 6, color: T.ashFaint }}>No image</div>
            )}
            <button onClick={() => fileRef.current?.click()} className="text-[12px] font-semibold" style={{ ...body, color: T.accent }}>
              {previewUrl ? "Change image" : "Add image (optional)"}
            </button>
            {previewUrl && (
              <button onClick={clearImage} className="text-[12px] font-semibold" style={{ ...body, color: T.alert }}>Remove</button>
            )}
          </div>
          {error && <p className="text-[12px]" style={{ ...body, color: T.alert }}>{error}</p>}
          <div className="flex gap-2">
            <button onClick={cancel} className="flex-1 py-2 text-[12px] font-medium" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>Cancel</button>
            <button onClick={save} disabled={saving} className="flex-1 py-2 text-[12px] font-semibold"
              style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd, opacity: saving ? 0.6 : 1 }}>
              {saving ? "Saving…" : "Save rank"}
            </button>
          </div>
        </div>
      )}
      {isOfficer && !editingId && (
        <>
          {error && <p className="text-[12px] mb-2" style={{ ...body, color: T.alert }}>{error}</p>}
          <button onClick={startNew} className="w-full mb-5 p-3 text-left text-[13px] font-medium"
            style={{ ...body, color: T.accent, border: `1px dashed ${T.line}`, borderRadius: T.rPill }}>
            + Add a rank
          </button>
        </>
      )}
      </>)}
    </>
  );
}

const TEAM_LINK_FIELDS = [
  { key: "discord", label: "Discord", placeholder: "Discord invite link" },
  { key: "website", label: "Website", placeholder: "Website" },
  { key: "facebook", label: "Facebook", placeholder: "Facebook page or group" },
  { key: "instagram", label: "Instagram", placeholder: "Instagram profile" },
  { key: "youtube", label: "YouTube", placeholder: "YouTube channel" },
];

// Team links: a `links` map on the team doc. Everyone sees the pills (opens
// in a new tab); officers get an Edit form. Fixed set + one custom link.
function TeamLinksSection({ team, isOfficer }) {
  const { T, display, body } = useTheme();
  const { updateTeamLinks } = useTeamActions();
  const links = team.links || {};
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState({});
  const [otherLabel, setOtherLabel] = useState("");
  const [otherUrl, setOtherUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const pills = [
    ...TEAM_LINK_FIELDS.filter((f) => links[f.key]).map((f) => ({ label: f.label, url: links[f.key] })),
    ...(links.other?.url ? [{ label: links.other.label || "Link", url: links.other.url }] : []),
  ];

  const startEdit = () => {
    const v = {};
    TEAM_LINK_FIELDS.forEach((f) => { v[f.key] = links[f.key] || ""; });
    setValues(v);
    setOtherLabel(links.other?.label || "");
    setOtherUrl(links.other?.url || "");
    setError("");
    setEditing(true);
  };

  const save = async () => {
    setError("");
    const next = {};
    for (const f of TEAM_LINK_FIELDS) {
      const url = normalizeWebUrl(values[f.key]);
      if (url === null) return setError(`${f.label} link doesn't look like a valid web address.`);
      if (url) next[f.key] = url;
    }
    const otherNorm = normalizeWebUrl(otherUrl);
    if (otherNorm === null) return setError("The custom link doesn't look like a valid web address.");
    if (otherNorm) next.other = { label: otherLabel.trim().slice(0, 30) || "Link", url: otherNorm };
    setSaving(true);
    try {
      await updateTeamLinks(team.id, next);
      setEditing(false);
    } catch (err) {
      console.error("save team links:", err);
      setError("Couldn't save links — try again.");
    } finally {
      setSaving(false);
    }
  };

  if (!isOfficer && pills.length === 0) return null;
  const inputStyle = { ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash };

  return (
    <>
      <Eyebrow>Links</Eyebrow>
      {!editing ? (
        <div className="flex flex-wrap items-center gap-2 mb-4">
          {pills.map((l) => (
            <a key={l.label + l.url} href={l.url} target="_blank" rel="noreferrer noopener"
              className="px-3 py-1.5 text-[12px] font-semibold"
              style={{ ...body, border: `1px solid ${T.line}`, color: T.accent, borderRadius: T.rPill }}>
              {l.label}
            </a>
          ))}
          {isOfficer && (
            <button onClick={startEdit} className="text-[12px] font-medium" style={{ ...body, color: T.accent }}>
              {pills.length ? "Edit links" : "+ Add links"}
            </button>
          )}
        </div>
      ) : (
        <div className="mb-4 p-3 flex flex-col gap-2" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
          {TEAM_LINK_FIELDS.map((f) => (
            <input key={f.key} value={values[f.key] || ""} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
              placeholder={f.placeholder} inputMode="url" autoCapitalize="none"
              className="w-full px-3 py-2 text-[13px] outline-none" style={inputStyle} />
          ))}
          <div className="flex gap-2">
            <input value={otherLabel} onChange={(e) => setOtherLabel(e.target.value)} placeholder="Other (label)" maxLength={30}
              className="w-1/3 px-3 py-2 text-[13px] outline-none" style={inputStyle} />
            <input value={otherUrl} onChange={(e) => setOtherUrl(e.target.value)} placeholder="Other link" inputMode="url" autoCapitalize="none"
              className="flex-1 px-3 py-2 text-[13px] outline-none" style={inputStyle} />
          </div>
          {error && <p className="text-[12px]" style={{ ...body, color: T.alert }}>{error}</p>}
          <div className="flex gap-2">
            <button onClick={() => setEditing(false)} className="flex-1 py-2 text-[12px] font-medium" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>Cancel</button>
            <button onClick={save} disabled={saving} className="flex-1 py-2 text-[12px] font-semibold"
              style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd, opacity: saving ? 0.6 : 1 }}>
              {saving ? "Saving…" : "Save links"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

// Team patch library (2026-10-27). Everyone sees what the team awards;
// officers can add patches (transparent PNG) and give any of them to current
// members. Given patches are permanent — leaving the team doesn't remove them,
// and removing an entry from the library doesn't take it back from anyone.
const PATCH_NAME_MAX = 40;
const PATCH_DETAILS_MAX = 200;

// A team/field patch can't reuse an Atlas catalog patch's name: the app's
// catalog auto-grant treats "owns a patch called X" as "already earned X",
// so a look-alike would block the real one forever.
function clashesWithCatalog(name, catalog) {
  const n = name.trim().toLowerCase();
  return (catalog || []).some((c) => (c.name || "").trim().toLowerCase() === n);
}

function TeamPatchesSection({ team, members, isOfficer, user }) {
  const { T, display, body, mono } = useTheme();
  const { library, libraryLoading } = useTeamPatchLibrary(team?.id);
  const { catalog } = useAchievementCatalog();
  const [openId, setOpenId] = useState(null);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDetails, setNewDetails] = useState("");
  const [newBlob, setNewBlob] = useState(null);
  const [newPreview, setNewPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [giving, setGiving] = useState(false);
  const [holders, setHolders] = useState(null); // Set of uids, null = loading
  const [picked, setPicked] = useState(new Set());
  const fileRef = useRef(null);

  const open = library.find((p) => p.id === openId) || null;
  const inputStyle = { ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash };

  useEffect(() => () => { if (newPreview) URL.revokeObjectURL(newPreview); }, [newPreview]);

  if (libraryLoading) return null;
  if (!isOfficer && library.length === 0) return null;

  const resetAdd = () => {
    setAdding(false);
    setNewName("");
    setNewDetails("");
    setNewBlob(null);
    setNewPreview(null);
    setError("");
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    try {
      const blob = await resizeImageFile(file, 512, 1, "image/png");
      setNewBlob(blob);
      setNewPreview(URL.createObjectURL(blob));
    } catch (err) {
      setError(err.message || "Couldn't read that image.");
    }
  };

  const handleAdd = async () => {
    const name = newName.trim();
    if (!newBlob) return setError("Pick an image for the patch.");
    if (!name) return setError("Give the patch a name.");
    if (clashesWithCatalog(name, catalog)) return setError(`"${name}" is already an Atlas patch name. Pick a different name.`);
    if (library.some((p) => p.name.trim().toLowerCase() === name.toLowerCase())) return setError("Your team already has a patch with that name.");
    setBusy(true);
    setError("");
    try {
      await addTeamPatch(team.id, user.uid, { name, details: newDetails.trim().slice(0, PATCH_DETAILS_MAX) }, newBlob);
      resetAdd();
      setToast(`${name} added. Tap it to give it out.`);
    } catch (err) {
      console.error("addTeamPatch:", err);
      setError("Couldn't add the patch — try again.");
    } finally {
      setBusy(false);
    }
  };

  const openPatch = (id) => {
    setToast("");
    setError("");
    setGiving(false);
    setOpenId(openId === id ? null : id);
  };

  const startGive = async () => {
    setGiving(true);
    setHolders(null);
    setPicked(new Set());
    try {
      setHolders(await fetchPatchHolders(open.grantDocId, members.map((m) => m.uid)));
    } catch (err) {
      console.error("fetchPatchHolders:", err);
      setHolders(new Set());
    }
  };

  const togglePick = (uid) => setPicked((prev) => {
    const next = new Set(prev);
    if (next.has(uid)) next.delete(uid); else next.add(uid);
    return next;
  });

  const handleGive = async () => {
    if (picked.size === 0) return;
    setBusy(true);
    setError("");
    try {
      const r = await grantTeamPatch(team.id, open, [...picked], user.uid);
      const parts = [];
      if (r.granted) parts.push(`Given to ${r.granted} ${r.granted === 1 ? "member" : "members"}`);
      if (r.already) parts.push(`${r.already} already had it`);
      if (r.failed) parts.push(`${r.failed} couldn't be given (they may have left the team)`);
      setToast(parts.join(" · ") || "Nothing to give.");
      setGiving(false);
    } catch (err) {
      console.error("grantTeamPatch:", err);
      setError("Couldn't give the patch — try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    if (!window.confirm(`Remove ${open.name} from the team's patches? Anyone who already has it keeps it.`)) return;
    setBusy(true);
    try {
      await deleteTeamPatch(team.id, open.id);
      setOpenId(null);
    } catch (err) {
      console.error("deleteTeamPatch:", err);
      setError("Couldn't remove it — try again.");
    } finally {
      setBusy(false);
    }
  };

  const givable = holders ? members.filter((m) => !holders.has(m.uid)) : [];

  return (
    <>
      <Eyebrow>Team Patches</Eyebrow>
      <div className="mb-4 p-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
        {library.length === 0 ? (
          <p className="text-[12px] mb-2" style={{ ...body, color: T.ashDim }}>
            Add your team's patches here, then give them to members. They show up on each member's profile.
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {library.map((p) => (
              <button key={p.id} onClick={() => openPatch(p.id)} className="p-2 flex flex-col items-center gap-1 transition-transform duration-100 active:scale-[0.97]"
                style={{ background: openId === p.id ? T.panelAlt : "transparent", borderRadius: 8, border: `1px solid ${openId === p.id ? T.line : "transparent"}` }}>
                <img src={p.imageUrl} alt="" className="w-14 h-14" style={{ objectFit: "contain" }} />
                <span className="text-[11px] font-medium text-center leading-tight" style={{ ...body, color: T.ash }}>{p.name}</span>
              </button>
            ))}
          </div>
        )}

        {open && (
          <div className="mt-3 pt-3" style={{ borderTop: `1px solid ${T.line}` }}>
            <div className="text-[13px] font-semibold" style={{ ...display, color: T.ash }}>{open.name}</div>
            {open.details && <p className="text-[12px] mt-1" style={{ ...body, color: T.ashDim }}>{open.details}</p>}
            {isOfficer && !giving && (
              <div className="flex gap-2 mt-3">
                <button onClick={startGive} disabled={busy} className="flex-1 py-2 text-[12px] font-semibold"
                  style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd }}>
                  Give to members
                </button>
                {!open.catalogId && (
                  <button onClick={handleRemove} disabled={busy} className="px-3 py-2 text-[12px] font-medium"
                    style={{ ...body, border: `1px solid ${T.line}`, color: T.alert, borderRadius: T.rPill }}>
                    Remove
                  </button>
                )}
              </div>
            )}
            {isOfficer && giving && (
              <div className="mt-3">
                {holders === null ? (
                  <p className="text-[12px]" style={{ ...body, color: T.ashFaint }}>Checking who already has it…</p>
                ) : (
                  <>
                    {givable.length > 0 && (
                      <button onClick={() => setPicked(new Set(givable.map((m) => m.uid)))} className="text-[12px] font-medium mb-2" style={{ ...body, color: T.accent }}>
                        Select everyone who doesn't have it ({givable.length})
                      </button>
                    )}
                    <div className="flex flex-col max-h-72 overflow-y-auto">
                      {members.map((m) => {
                        const has = holders.has(m.uid);
                        return (
                          <label key={m.uid} className="flex items-center justify-between gap-2 py-2" style={{ borderBottom: `1px solid ${T.line}`, opacity: has ? 0.55 : 1 }}>
                            <span className="text-[13px] truncate" style={{ ...body, color: T.ash }}>{m.callsign || "Player"}</span>
                            {has ? (
                              <span className="text-[11px]" style={{ ...mono, color: T.good }}>HAS IT</span>
                            ) : (
                              <input type="checkbox" checked={picked.has(m.uid)} onChange={() => togglePick(m.uid)} className="w-4 h-4" />
                            )}
                          </label>
                        );
                      })}
                    </div>
                    <div className="flex gap-2 mt-3">
                      <button onClick={() => setGiving(false)} className="flex-1 py-2 text-[12px] font-medium" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>Cancel</button>
                      <button onClick={handleGive} disabled={busy || picked.size === 0} className="flex-1 py-2 text-[12px] font-semibold"
                        style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd, opacity: busy || picked.size === 0 ? 0.5 : 1 }}>
                        {busy ? "Giving…" : `Give to ${picked.size}`}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {isOfficer && !adding && (
          <button onClick={() => { setAdding(true); setOpenId(null); setToast(""); }} className="text-[12px] font-medium mt-3" style={{ ...body, color: T.accent }}>
            + Add a patch
          </button>
        )}
        {isOfficer && adding && (
          <div className="mt-3 pt-3 flex flex-col gap-2" style={{ borderTop: `1px solid ${T.line}` }}>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
            <button onClick={() => fileRef.current?.click()} className="flex items-center gap-3 p-2" style={{ border: `1px dashed ${T.line}`, borderRadius: 8 }}>
              {newPreview ? (
                <img src={newPreview} alt="" className="w-14 h-14" style={{ objectFit: "contain" }} />
              ) : (
                <div className="w-14 h-14 flex items-center justify-center text-[20px]" style={{ background: T.panelAlt, borderRadius: 8, color: T.ashFaint }}>+</div>
              )}
              <span className="text-[12px] text-left" style={{ ...body, color: T.ashDim }}>
                {newPreview ? "Change image" : "Choose patch image (a PNG with a transparent background looks best)"}
              </span>
            </button>
            <input value={newName} onChange={(e) => setNewName(e.target.value.slice(0, PATCH_NAME_MAX))} placeholder="Patch name"
              className="w-full px-3 py-2 text-[13px] outline-none" style={inputStyle} />
            <textarea value={newDetails} onChange={(e) => setNewDetails(e.target.value.slice(0, PATCH_DETAILS_MAX))} placeholder="What it's for (optional)" rows={2}
              className="w-full px-3 py-2 text-[13px] outline-none resize-none" style={inputStyle} />
            <div className="flex gap-2">
              <button onClick={resetAdd} className="flex-1 py-2 text-[12px] font-medium" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>Cancel</button>
              <button onClick={handleAdd} disabled={busy} className="flex-1 py-2 text-[12px] font-semibold"
                style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd, opacity: busy ? 0.6 : 1 }}>
                {busy ? "Adding…" : "Add patch"}
              </button>
            </div>
          </div>
        )}
        {error && <p className="text-[12px] mt-2" style={{ ...body, color: T.alert }}>{error}</p>}
        {toast && <p className="text-[12px] mt-2" style={{ ...body, color: T.good }}>{toast}</p>}
      </div>
    </>
  );
}

function TeamScreen({ team, members, teamLoading, myOfficerRequest, officerRequests, myJoinRequest, joinRequests, profile, user, onBack, onNavigate, fields, onOpenPlayer,
  joinTeam, leaveTeam, setDisplayedTeam, updateTeamInfo, setHomeField, updateTeamPatch, setMemberRole, removeMember,
  requestOfficer, deleteOfficerRequest, approveOfficerRequest, requestToJoin, deleteJoinRequest, approveJoinRequest, atlasEvents, onOpenEvent, highlightEventId,
  publicChildren = [], onChildTeamAction }) {
  const { T, display, body, mono } = useTheme();
  const isDesktop = useIsDesktop();
  // Public Child Profiles: the parent's public kids and where they stand on
  // this team, for the "Who's joining?" sheet.
  const hasPublicKids = publicChildren.length > 0;
  const childTeamStatus = useChildTeamStatus(team?.id, publicChildren.map((k) => k.publicId));
  const kidsHere = publicChildren.filter((k) => (childTeamStatus[k.publicId] || "none") !== "none").length;
  const [showWhosJoining, setShowWhosJoining] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const fileInputRef = useRef(null);
  const [patchUploading, setPatchUploading] = useState(false);
  const [showFieldPicker, setShowFieldPicker] = useState(false);
  const [fieldSearch, setFieldSearch] = useState("");
  const [officerRequestBusy, setOfficerRequestBusy] = useState(false);
  const [joinBusy, setJoinBusy] = useState(false);
  const roles = useTeamRoles(team?.id);
  const ranks = useTeamRanks(team?.id);
  const { setMemberRoleIds, setJoinPolicy, setMemberRank } = useTeamActions();
  const [assigningUid, setAssigningUid] = useState(null);
  const [menuUid, setMenuUid] = useState(null); // roster row whose kebab menu is open
  const [policyBusy, setPolicyBusy] = useState(false);

  const myMembership = members.find((m) => m.uid === user?.uid);
  const isOfficer = myMembership?.role === "officer";
  const isMember = !!myMembership;
  const shownOnProfile = isMember && profile?.teamId === team?.id;
  const [displayBusy, setDisplayBusy] = useState(false);

  const startEdit = () => {
    setEditName(team?.name || "");
    setEditDesc(team?.description || "");
    setEditing(true);
  };

  const handleSaveInfo = async () => {
    if (!editName.trim()) return;
    setSaving(true);
    setActionError("");
    try {
      await updateTeamInfo(team.id, { name: editName.trim(), description: editDesc.trim() });
      setEditing(false);
    } catch (err) {
      setActionError("Couldn't save changes — try again.");
    } finally {
      setSaving(false);
    }
  };

  const handlePatchPick = () => fileInputRef.current?.click();
  const handlePatchSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPatchUploading(true);
    setActionError("");
    try {
      const resized = await resizeImageFile(file, 400, 0.9);
      await updateTeamPatch(team.id, resized);
    } catch (err) {
      setActionError("Couldn't upload patch — try again.");
    } finally {
      setPatchUploading(false);
    }
  };

  const handleJoin = async () => {
    setActionError("");
    try {
      await joinTeam(user.uid, profile, team.id, team.name);
    } catch (err) {
      setActionError("Couldn't join — try again.");
    }
  };

  // Saves immediately, no Save button: it's a setting, not a draft. The live
  // team snapshot reflects the write at once and rolls back if it's rejected.
  const handleTogglePolicy = async () => {
    setActionError("");
    setPolicyBusy(true);
    try {
      await setJoinPolicy(team.id, team.joinPolicy === "approval" ? "open" : "approval");
    } catch (err) {
      setActionError("Couldn't change the join setting — try again.");
    } finally {
      setPolicyBusy(false);
    }
  };

  const handleRequestToJoin = async () => {
    setActionError("");
    setJoinBusy(true);
    try {
      await requestToJoin(team.id, user.uid, profile);
    } catch (err) {
      setActionError("Couldn't send your request — try again.");
    } finally {
      setJoinBusy(false);
    }
  };

  const handleCancelJoinRequest = async () => {
    setActionError("");
    setJoinBusy(true);
    try {
      await deleteJoinRequest(team.id, user.uid);
    } catch (err) {
      setActionError("Couldn't cancel your request — try again.");
    } finally {
      setJoinBusy(false);
    }
  };

  const handleApproveJoinRequest = async (r) => {
    setActionError("");
    try {
      await approveJoinRequest(team.id, r);
    } catch (err) {
      setActionError("Couldn't approve — try again.");
    }
  };

  const handleDenyJoinRequest = async (uid) => {
    setActionError("");
    try {
      await deleteJoinRequest(team.id, uid);
    } catch (err) {
      setActionError("Couldn't deny — try again.");
    }
  };

  const handleShowOnProfile = async () => {
    setActionError("");
    setDisplayBusy(true);
    try {
      await setDisplayedTeam(user.uid, team.id, team.name);
    } catch (err) {
      setActionError("Couldn't update your profile — try again.");
    } finally {
      setDisplayBusy(false);
    }
  };

  const handleLeave = async () => {
    setActionError("");
    try {
      await leaveTeam(user.uid, team.id, profile);
      onBack();
    } catch (err) {
      setActionError("Couldn't leave — try again.");
    }
  };

  const handleRequestOfficer = async () => {
    setActionError("");
    setOfficerRequestBusy(true);
    try {
      await requestOfficer(team.id, user.uid, profile);
    } catch (err) {
      setActionError("Couldn't send request — try again.");
    } finally {
      setOfficerRequestBusy(false);
    }
  };

  const handleCancelOfficerRequest = async () => {
    setActionError("");
    setOfficerRequestBusy(true);
    try {
      await deleteOfficerRequest(team.id, user.uid);
    } catch (err) {
      setActionError("Couldn't cancel your request — try again.");
    } finally {
      setOfficerRequestBusy(false);
    }
  };

  // Shared by every officer acting on someone else's request — approve
  // (promotes + clears the request) and deny (just clears it) both read
  // as "resolve this request," so one busy/error path covers both.
  const handleApproveOfficerRequest = async (uid) => {
    setActionError("");
    try {
      await approveOfficerRequest(team.id, uid);
    } catch (err) {
      setActionError("Couldn't approve — try again.");
    }
  };

  const handleDenyOfficerRequest = async (uid) => {
    setActionError("");
    try {
      await deleteOfficerRequest(team.id, uid);
    } catch (err) {
      setActionError("Couldn't deny — try again.");
    }
  };

  if (teamLoading) {
    return (
      <div className="h-full flex items-center justify-center" style={{ backgroundColor: T.void }}>
        <p className="text-[13px]" style={{ ...body, color: T.ashDim }}>Loading…</p>
      </div>
    );
  }
  if (!team) {
    return (
      <div className="h-full flex flex-col items-center justify-center" style={{ backgroundColor: T.void }}>
        <p className="text-[13px]" style={{ ...body, color: T.ashDim }}>Team not found.</p>
      </div>
    );
  }

  const t0 = (
    <>
        {actionError && <p className="text-[12px] mb-3 text-center" style={{ ...body, color: T.alert }}>{actionError}</p>}
    </>
  );
  const t1 = (
    <>
        {showWhosJoining && (
          <WhosJoiningSheet
            team={team}
            profile={profile}
            isMember={isMember}
            myJoinRequest={myJoinRequest}
            onJoinSelf={handleJoin}
            onRequestSelf={handleRequestToJoin}
            onCancelSelf={handleCancelJoinRequest}
            publicChildren={publicChildren}
            childStatus={childTeamStatus}
            onChildAction={onChildTeamAction}
            onClose={() => setShowWhosJoining(false)}
          />
        )}
    </>
  );
  const t2 = (
    <>
        {!isMember && team.joinPolicy !== "approval" && (
          <button
            onClick={hasPublicKids ? () => setShowWhosJoining(true) : handleJoin}
            className="w-full py-3 font-semibold text-[14px] mb-5"
            style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd }}
          >
            Join Team
          </button>
        )}
    </>
  );
  const t3 = (
    <>
        {!isMember && team.joinPolicy === "approval" && !myJoinRequest && (
          <button
            onClick={hasPublicKids ? () => setShowWhosJoining(true) : handleRequestToJoin}
            disabled={joinBusy}
            className="w-full py-3 font-semibold text-[14px] mb-5"
            style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd, opacity: joinBusy ? 0.6 : 1 }}
          >
            {joinBusy ? "…" : "Request to Join"}
          </button>
        )}
    </>
  );
  const t4 = (
    <>
        {!isMember && team.joinPolicy === "approval" && myJoinRequest && (
          <div className="mb-5 text-center">
            <div
              className="w-full py-3 font-semibold text-[14px]"
              style={{ ...display, background: T.panelAlt, color: T.ashDim, borderRadius: T.rPill }}
            >
              {myJoinRequest.approved ? "Approved — joining…" : "Approval pending"}
            </div>
            {!myJoinRequest.approved && (
              <button onClick={handleCancelJoinRequest} disabled={joinBusy} className="text-[12px] font-medium mt-2" style={{ ...body, color: T.ashFaint }}>
                {joinBusy ? "…" : "Cancel request"}
              </button>
            )}
          </div>
        )}
    </>
  );
  const t5 = (
    <>
        {hasPublicKids && (isMember || myJoinRequest) && (
          <button
            onClick={() => setShowWhosJoining(true)}
            className="w-full py-3 font-medium text-[14px] mb-5"
            style={{ ...body, border: `1px solid ${T.line}`, color: T.ash, borderRadius: T.rPill }}
          >
            {kidsHere > 0 ? "Your kids on this team" : publicChildren.length === 1 ? `Add ${publicChildren[0].callsign} to this team` : "Add your kids to this team"}
          </button>
        )}
    </>
  );
  const t6 = (
    <>
        {isMember && (shownOnProfile ? (
          <div className="mb-5 flex items-center justify-center gap-1.5 text-[12px] font-medium" style={{ ...body, color: T.accent }}>
            <Check size={14} color={T.accent} /> Shown on your profile
          </div>
        ) : (
          <button
            onClick={handleShowOnProfile}
            disabled={displayBusy}
            className="w-full py-3 font-medium text-[14px] mb-5"
            style={{ ...body, border: `1px solid ${T.line}`, color: T.ash, borderRadius: T.rPill, opacity: displayBusy ? 0.6 : 1 }}
          >
            {displayBusy ? "…" : "Display this team on my profile"}
          </button>
        ))}
    </>
  );
  const t7 = (
    <>
        <TeamLinksSection team={team} isOfficer={isOfficer} />
    </>
  );
  const t8 = (
    <>
        {/* Children have no account to hold team patches (Public Child Profiles). */}
        <TeamPatchesSection team={team} members={members.filter((m) => m.kind !== "child")} isOfficer={isOfficer} user={user} />
    </>
  );
  const t9 = (
    <>
        <Eyebrow>Home Field</Eyebrow>
    </>
  );
  const t10 = (
    <>
        {team.homeFieldName ? (
          <div className="mb-4 p-3 flex items-center justify-between" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <div className="flex items-center gap-2">
              <MapPin size={14} color={T.ashFaint} />
              <span className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>{team.homeFieldName}<ClaimedBadge fieldId={team.homeFieldId} size={13} /></span>
            </div>
            {isOfficer && (
              <button onClick={() => setShowFieldPicker(true)} className="text-[11px] font-semibold" style={{ ...body, color: T.accent }}>Change</button>
            )}
          </div>
        ) : isOfficer ? (
          <button
            onClick={() => setShowFieldPicker(true)}
            className="w-full mb-4 p-3 text-left text-[13px] font-medium"
            style={{ ...body, color: T.accent, border: `1px dashed ${T.line}`, borderRadius: T.rPill }}
          >
            + Set a home field
          </button>
        ) : (
          <p className="text-[12px] mb-4" style={{ ...body, color: T.ashFaint }}>No home field set yet.</p>
        )}
    </>
  );
  const t11 = (
    <>
        {showFieldPicker && (
          <div className="mb-4 p-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <input
              value={fieldSearch}
              onChange={(e) => setFieldSearch(e.target.value)}
              placeholder="Search fields…"
              className="w-full mb-2 px-3 py-2 text-[13px] bg-transparent outline-none"
              style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }}
            />
            <div style={{ maxHeight: 200, overflowY: "auto" }}>
              {fields
                .filter((f) => !["relocated", "closed", "no-airsoft", "delisted"].includes(f.status))
                .filter((f) => f.name.toLowerCase().includes(fieldSearch.toLowerCase()))
                .map((f) => (
                <button
                  key={f.id}
                  onClick={async () => { await setHomeField(team.id, f.id, f.name); setShowFieldPicker(false); setFieldSearch(""); }}
                  className="w-full py-2 text-left text-[13px]"
                  style={{ ...body, color: T.ash }}
                >
                  {f.name}<ClaimedBadge claimed={f.ownerId} size={12} /> <span style={{ color: T.ashFaint }}>· {f.city}</span>
                </button>
              ))}
            </div>
            <button onClick={() => setShowFieldPicker(false)} className="text-[11px] font-medium mt-1" style={{ ...body, color: T.ashFaint }}>Cancel</button>
          </div>
        )}
    </>
  );
  const t12 = (
    <>
        <TeamCalendarSection team={team} user={user} profile={profile} isMember={isMember} isOfficer={isOfficer} fields={fields} atlasEvents={atlasEvents} onOpenEvent={onOpenEvent} highlightEventId={highlightEventId} />
    </>
  );
  const t13 = (
    <>
        {isOfficer && officerRequests.length > 0 && (
          <>
            <Eyebrow>Pending Officer Requests ({officerRequests.length})</Eyebrow>
            <div className="flex flex-col gap-2 mb-5">
              {officerRequests.map((r) => (
                <div key={r.uid} className="p-3 flex items-center gap-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                  {r.avatarUrl ? (
                    <div className="w-10 h-10 flex-shrink-0" style={{ backgroundImage: `url("${r.avatarUrl}")`, backgroundSize: "cover", backgroundPosition: "center", borderRadius: 999, border: `1px solid ${T.line}` }} />
                  ) : (
                    <div className="w-10 h-10 flex-shrink-0 flex items-center justify-center text-[13px] font-semibold" style={{ ...display, background: T.panelAlt, borderRadius: 999, color: T.ash }}>
                      {r.callsign.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="flex-1">
                    <div className="text-[13px] font-semibold" style={{ ...display, color: T.ash }}>{r.callsign}</div>
                    <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>Requesting Officer</div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => handleApproveOfficerRequest(r.uid)}
                      className="px-2 py-1 text-[10px] font-semibold"
                      style={{ ...body, background: T.cta, color: T.inverse, borderRadius: T.rPill }}
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => handleDenyOfficerRequest(r.uid)}
                      className="px-2 py-1 text-[10px] font-semibold"
                      style={{ ...body, border: `1px solid ${T.alert}`, color: T.alert, borderRadius: T.rPill }}
                    >
                      Deny
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
    </>
  );
  const t14 = (
    <>
        {isOfficer && team && (
          <TeamInviteSection team={team} user={user} members={members} />
        )}
    </>
  );
  const t15 = (
    <>
        {isOfficer && joinRequests.length > 0 && (
          <>
            <Eyebrow>Pending Join Requests ({joinRequests.length})</Eyebrow>
            <div className="flex flex-col gap-2 mb-5">
              {joinRequests.map((r) => (
                <div key={r.uid} className="p-3 flex items-center gap-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                  {r.avatarUrl ? (
                    <div className="w-10 h-10 flex-shrink-0" style={{ backgroundImage: `url("${r.avatarUrl}")`, backgroundSize: "cover", backgroundPosition: "center", borderRadius: 999, border: `1px solid ${T.line}` }} />
                  ) : (
                    <div className="w-10 h-10 flex-shrink-0 flex items-center justify-center text-[13px] font-semibold" style={{ ...display, background: T.panelAlt, borderRadius: 999, color: T.ash }}>
                      {r.callsign.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="flex-1">
                    <div className="text-[13px] font-semibold" style={{ ...display, color: T.ash }}>{r.callsign}</div>
                    <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>Requesting to join</div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => handleApproveJoinRequest(r)}
                      className="px-2 py-1 text-[10px] font-semibold"
                      style={{ ...body, background: T.cta, color: T.inverse, borderRadius: T.rPill }}
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => handleDenyJoinRequest(r.uid)}
                      className="px-2 py-1 text-[10px] font-semibold"
                      style={{ ...body, border: `1px solid ${T.alert}`, color: T.alert, borderRadius: T.rPill }}
                    >
                      Deny
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
    </>
  );
  const t16 = (
    <>
        <TeamRanksSection team={team} user={user} members={members} ranks={ranks} isOfficer={isOfficer} />
    </>
  );
  const t17 = (
    <>
        <TeamRolesSection team={team} user={user} members={members} roles={roles} isOfficer={isOfficer} />
    </>
  );
  const t18 = (
    <>
        <Eyebrow>Roster ({members.length})</Eyebrow>
    </>
  );
  const t19 = (
    <>
        <div className="flex flex-col gap-2 mb-5">
          {members.map((m) => (
            <div key={m.uid} className="p-3 relative" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <div className="flex items-center gap-3">
              <button onClick={() => onOpenPlayer(m.uid)} className="flex-1 min-w-0 flex items-center gap-3 text-left">
                {m.avatarUrl ? (
                  <div className="w-10 h-10 flex-shrink-0" style={{ backgroundImage: `url("${m.avatarUrl}")`, backgroundSize: "cover", backgroundPosition: "center", borderRadius: 999, border: `1px solid ${T.line}` }} />
                ) : (
                  <div className="w-10 h-10 flex-shrink-0 flex items-center justify-center text-[13px] font-semibold" style={{ ...display, background: T.panelAlt, borderRadius: 999, color: T.ash }}>
                    {m.callsign.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-semibold truncate" style={{ ...display, color: T.ash }}>{m.callsign}</div>
                  {ranks.find((r) => r.id === m.rankId) && (
                    <div className="flex items-center gap-1.5 text-[11px]" style={{ ...body, color: T.ashDim }}>
                      {ranks.find((r) => r.id === m.rankId).imageUrl && (
                        <img src={ranks.find((r) => r.id === m.rankId).imageUrl} alt="" className="w-4 h-4 flex-shrink-0" style={{ objectFit: "contain" }} />
                      )}
                      <span>{ranks.find((r) => r.id === m.rankId).title}</span>
                    </div>
                  )}
                  {roles.filter((r) => (m.roleIds || []).includes(r.id)).length > 0 && (
                    <div className="text-[11px]" style={{ ...body, color: T.ashDim }}>
                      {roles.filter((r) => (m.roleIds || []).includes(r.id)).map((r) => r.title).join(" · ")}
                    </div>
                  )}
                </div>
              </button>
              {m.role === "officer" && <div className="flex-shrink-0"><Tag tone="accent">OFFICER</Tag></div>}
            {isOfficer && ((roles.length > 0 || ranks.length > 0) || m.uid !== user?.uid) && (
              <div className="relative flex-shrink-0 flex items-center">
                <button
                  onClick={() => setMenuUid(menuUid === m.uid ? null : m.uid)}
                  aria-label="Member options"
                  aria-expanded={menuUid === m.uid}
                  className="w-8 h-8 flex items-center justify-center"
                  style={{ color: T.ashDim, borderRadius: 999 }}
                >
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                    <circle cx="8" cy="3" r="1.4" /><circle cx="8" cy="8" r="1.4" /><circle cx="8" cy="13" r="1.4" />
                  </svg>
                </button>
                {menuUid === m.uid && (
                  <>
                    <button aria-label="Close menu" onClick={() => setMenuUid(null)} className="fixed inset-0 z-40 cursor-default" style={{ background: "transparent" }} />
                    <div className="absolute right-0 top-9 z-50 flex flex-col py-1 min-w-[150px]" style={{ background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                      {(roles.length > 0 || ranks.length > 0) && (
                        <button
                          onClick={() => { setAssigningUid(assigningUid === m.uid ? null : m.uid); setMenuUid(null); }}
                          className="px-3 py-2 text-left text-[12px] font-semibold"
                          style={{ ...body, color: T.accent }}
                        >
                          {assigningUid === m.uid ? "Close assign" : "Assign rank / roles"}
                        </button>
                      )}
                      {m.uid !== user?.uid && (
                        <>
                          {m.kind !== "child" && (
                          <button
                            onClick={() => { setMemberRole(team.id, m.uid, m.role === "officer" ? "member" : "officer"); setMenuUid(null); }}
                            className="px-3 py-2 text-left text-[12px] font-semibold"
                            style={{ ...body, color: T.ash }}
                          >
                            {m.role === "officer" ? "Demote to member" : "Promote to officer"}
                          </button>
                          )}
                          <button
                            onClick={() => {
                              setMenuUid(null);
                              if (!window.confirm(`Remove ${m.callsign} from ${team.name}? They'll lose their rank and roles on this team.`)) return;
                              removeMember(team.id, m.uid);
                            }}
                            className="px-3 py-2 text-left text-[12px] font-semibold"
                            style={{ ...body, color: T.alert }}
                          >
                            Remove from team
                          </button>
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
            </div>
            {isOfficer && assigningUid === m.uid && ranks.length > 0 && (
              <div className="mt-2">
                <div className="text-[10px] font-semibold mb-1" style={{ ...body, color: T.ashFaint }}>RANK</div>
                <div className="flex flex-wrap gap-1.5">
                  {ranks.map((r) => {
                    const has = m.rankId === r.id;
                    return (
                      <button
                        key={r.id}
                        onClick={async () => {
                          setActionError("");
                          try {
                            await setMemberRank(team.id, m.uid, has ? null : r.id);
                          } catch (err) {
                            setActionError("Couldn't update rank — try again.");
                          }
                        }}
                        className="px-2.5 py-1 text-[11px] font-semibold"
                        style={{ ...body, borderRadius: T.rPill, background: has ? T.cta : "transparent", color: has ? T.inverse : T.ashDim, border: `1px solid ${has ? T.cta : T.line}` }}
                      >
                        {r.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {isOfficer && assigningUid === m.uid && roles.length > 0 && (
              <div className="mt-2">
                {ranks.length > 0 && <div className="text-[10px] font-semibold mb-1" style={{ ...body, color: T.ashFaint }}>ROLES</div>}
              <div className="flex flex-wrap gap-1.5">
                {roles.map((r) => {
                  const has = (m.roleIds || []).includes(r.id);
                  return (
                    <button
                      key={r.id}
                      onClick={async () => {
                        setActionError("");
                        try {
                          const current = m.roleIds || [];
                          await setMemberRoleIds(team.id, m.uid, has ? current.filter((id) => id !== r.id) : [...current, r.id]);
                        } catch (err) {
                          setActionError("Couldn't update roles — try again.");
                        }
                      }}
                      className="px-2.5 py-1 text-[11px] font-semibold"
                      style={{ ...body, borderRadius: T.rPill, background: has ? T.cta : "transparent", color: has ? T.inverse : T.ashDim, border: `1px solid ${has ? T.cta : T.line}` }}
                    >
                      {r.title}
                    </button>
                  );
                })}
              </div>
              </div>
            )}
            </div>
          ))}
        </div>
    </>
  );
  const t20 = (
    <>
        {isMember && !isOfficer && (
          <button
            onClick={myOfficerRequest ? handleCancelOfficerRequest : handleRequestOfficer}
            disabled={officerRequestBusy}
            className="w-full py-3 font-medium text-[14px] mb-3"
            style={{
              ...body,
              border: `1px solid ${T.line}`,
              color: myOfficerRequest ? T.ashFaint : T.accent,
              borderRadius: T.rPill,
              opacity: officerRequestBusy ? 0.6 : 1,
            }}
          >
            {officerRequestBusy ? "…" : myOfficerRequest ? "Officer Request Pending — Cancel" : "Request Officer"}
          </button>
        )}
    </>
  );
  const t21 = (
    <>
        {isMember && (
          <button
            onClick={handleLeave}
            className="w-full py-3 font-medium text-[14px] mb-4"
            style={{ ...body, border: `1px solid ${T.line}`, color: T.alert, borderRadius: T.rPill }}
          >
            Leave Team
          </button>
        )}
    </>
  );
  return (
    <div className="h-full overflow-y-auto pb-6" style={{ backgroundColor: T.void }}>
      <div className="desk-head px-6 pt-2 pb-4 flex items-center" style={{ borderBottom: `1px solid ${T.line}` }}>
        <button onClick={onBack} className="w-9 h-9 -ml-2 flex items-center justify-center">
          <ChevronLeft size={20} color={T.ash} />
        </button>
        <h1 className="flex-1 text-center text-[18px] font-semibold mr-9" style={{ ...display, color: T.ash }}>{team.name}</h1>
      </div>

      <div className="px-6 pt-5 flex flex-col items-center text-center">
        <input ref={fileInputRef} type="file" accept="image/*" onChange={handlePatchSelected} className="hidden" />
        <button
          onClick={isOfficer ? handlePatchPick : undefined}
          disabled={!isOfficer || patchUploading}
          className="relative w-24 h-24 mb-3 flex items-center justify-center"
          style={{ background: T.panelAlt, borderRadius: 8 }}
        >
          {team.patchUrl ? (
            <img src={team.patchUrl} alt={team.name} className="w-full h-full" style={{ objectFit: "contain" }} />
          ) : (
            <Shield size={32} color={T.ashDim} />
          )}
          {isOfficer && (
            <div className="absolute -bottom-1 -right-1 w-7 h-7 flex items-center justify-center" style={{ background: T.cta, borderRadius: 14, border: `2px solid ${T.void}` }}>
              {patchUploading ? <span className="text-[9px]" style={{ ...mono, color: T.inverse }}>…</span> : <Camera size={13} color={T.inverse} strokeWidth={2.5} />}
            </div>
          )}
        </button>

        {!editing ? (
          <>
            {team.description && <p className="text-[13px] max-w-xs mb-3" style={{ ...body, color: T.ashDim }}>{team.description}</p>}
            {isOfficer ? (
              <button
                type="button"
                role="switch"
                aria-checked={team.joinPolicy === "approval"}
                onClick={handleTogglePolicy}
                disabled={policyBusy}
                className="w-full flex items-center gap-3 px-3 py-2.5 mb-3 text-left"
                style={{ background: T.panel, border: `1px solid ${T.line}`, borderRadius: 4, opacity: policyBusy ? 0.6 : 1 }}
              >
                <div className="flex-1">
                  <div className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>Require approval to join</div>
                  <div className="text-[11px]" style={{ ...body, color: T.ashFaint }}>
                    {team.joinPolicy === "approval" ? "Officers approve each request" : "Anyone can join"}
                  </div>
                </div>
                <div
                  className="relative flex-shrink-0"
                  style={{ width: 40, height: 22, borderRadius: 11, background: team.joinPolicy === "approval" ? T.cta : T.line, transition: "background 0.15s" }}
                >
                  <div
                    className="absolute"
                    style={{ top: 2, left: team.joinPolicy === "approval" ? 20 : 2, width: 18, height: 18, borderRadius: 9, background: T.inverse, transition: "left 0.15s" }}
                  />
                </div>
              </button>
            ) : (
              team.joinPolicy === "approval" && (
                <p className="text-[11px] mb-3" style={{ ...body, color: T.ashFaint }}>Officer approval required to join</p>
              )
            )}
            {isOfficer && (
              <button onClick={startEdit} className="text-[12px] font-medium mb-2" style={{ ...body, color: T.accent }}>
                Edit team info
              </button>
            )}
          </>
        ) : (
          <div className="w-full px-0 mb-3">
            <input
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full px-3 py-2.5 text-[14px] bg-transparent outline-none mb-2"
              style={{ ...body, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }}
            />
            <textarea
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              rows={2}
              className="w-full px-3 py-2.5 text-[13px] bg-transparent outline-none mb-2"
              style={{ ...body, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash, resize: "none" }}
            />
            <div className="flex gap-2">
              <button onClick={() => setEditing(false)} className="flex-1 py-2 text-[12px] font-medium" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>
                Cancel
              </button>
              <button
                onClick={handleSaveInfo}
                disabled={saving}
                className="flex-1 py-2 text-[12px] font-semibold"
                style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd, opacity: saving ? 0.6 : 1 }}
              >
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        )}
      </div>

      {isDesktop ? (
        // Desktop (2026-12-27): team info and calendar beside the roster.
        <div className="px-6 pt-2 grid gap-6 items-start" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
          <div className="min-w-0">{t0}{t1}{t2}{t3}{t4}{t5}{t6}{t7}{t9}{t10}{t11}{t12}{t8}</div>
          <div className="min-w-0">{t13}{t14}{t15}{t18}{t19}{t16}{t17}{t20}{t21}</div>
        </div>
      ) : (
      <div className="px-6 pt-2">
        {t0}
        {t1}
        {t2}
        {t3}
        {t4}
        {t5}
        {t6}
        {t7}
        {t8}
        {t9}
        {t10}
        {t11}
        {t12}
        {t13}
        {t14}
        {t15}
        {t16}
        {t17}
        {t18}
        {t19}
        {t20}
        {t21}
      </div>
      )}
    </div>
  );
}

// A patch's achievement text can come from two different places: the
// achievement catalog stores name/details as separate fields, while an
// owner's check-in patch has the whole thing baked into one "Name: What
// earns it" string (matching the format they were guided to type). This
// normalizes both into the same {title, subtitle} shape for display,
// without needing to touch how either is actually stored.
function splitPatchDisplay(patch) {
  if (patch.details) return { title: patch.name, subtitle: patch.details };
  const colonIndex = patch.name.indexOf(":");
  if (colonIndex > -1) {
    return { title: patch.name.slice(0, colonIndex).trim(), subtitle: patch.name.slice(colonIndex + 1).trim() };
  }
  return { title: patch.name, subtitle: null };
}

// Only ever shown to the one hardcoded owner UID — see ATLAS_OWNER_UID in
// App(). Currently generates a QR for "secret-agent" specifically since
// that's the only owner-redeemable patch that exists; if more get added
// later, this is the spot to turn into a picker rather than a hardcoded id.
function SecretPatchScreen({ onBack }) {
  const { T, display, body, mono } = useTheme();
  const [qrDataUrl, setQrDataUrl] = useState(null);

  useEffect(() => {
    QRCode.toDataURL(`atlas:redeem:secret-agent`, {
      width: 280,
      margin: 4, // real quiet zone (ISO/IEC 18004 standard is 4 modules) — 1 was under-spec and slows real scanning
      color: { dark: "#002C48", light: "#FFFFFF" } /* fixed — always scannable regardless of theme */,
    }).then(setQrDataUrl);
  }, []);

  return (
    <div className="h-full overflow-y-auto flex flex-col items-center justify-center px-6" style={{ backgroundColor: T.void }}>
      <button onClick={onBack} className="absolute top-4 left-4 w-9 h-9 flex items-center justify-center">
        <ChevronLeft size={20} color={T.ash} />
      </button>
      <div className="text-[13px] font-semibold uppercase mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.06em" }}>Owner Only</div>
      <div className="text-[20px] font-semibold mb-6" style={{ ...display, color: T.ash }}>Secret Agent Patch</div>
      {qrDataUrl ? (
        <img src={qrDataUrl} alt="Secret Agent redemption code" className="w-64 h-64" style={{ borderRadius: 8, border: `1px solid ${T.line}` }} />
      ) : (
        <div className="w-64 h-64 flex items-center justify-center" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
          <span className="text-[13px]" style={{ ...body, color: T.ashFaint }}>Generating…</span>
        </div>
      )}
      <p className="text-[13px] text-center mt-6 max-w-xs" style={{ ...body, color: T.ashDim }}>
        Have a player scan this from Profile → Patches → Scan a patch code (or the scan button at the top of Profile). Same idempotent grant as everything
        else — showing it to the same person twice is harmless, it won't duplicate.
      </p>
    </div>
  );
}

// Available to any signed-in player — reads "atlas:redeem:{patchId}" from
// any owner-issued QR (like Secret Agent's) and grants that catalog entry.
// Not scoped to a specific patch; whatever the code points to is what gets
// granted, so this scanner doesn't need updating if more redeemable
// patches get added later.
// 2026-11-08: "Scan a Code" — one scanner for patch codes, trading-card
// codes (?card=, beta only server-side) and referral links (explained, not redeemed).
// mode: "card" | "patch" | "any" — only the title and hint change; every
// kind of Atlas code is still read.
function RedeemScannerScreen({ onBack, user, grantPatch, onCardCollected, mode = "any" }) {
  const cardBeta = useCardBeta(user?.uid);
  const cardBetaRef = useRef(cardBeta);
  cardBetaRef.current = cardBeta;
  const { T, display, body, mono } = useTheme();
  const containerRef = useRef(null);
  const scannerRef = useRef(null);
  const [status, setStatus] = useState(null);
  const busyRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    import("html5-qrcode").then(({ Html5Qrcode }) => {
      if (cancelled || !containerRef.current) return;
      const scanner = new Html5Qrcode(containerRef.current.id);
      scannerRef.current = scanner;
      scanner
        .start(
          { facingMode: "environment" },
          {
            fps: 10,
            // A function, not a fixed size — the library's own recommended
            // pattern specifically because a fixed pixel box can get
            // unevenly constrained on a different camera aspect ratio than
            // expected (a tablet vs. a phone, for example). Computing it
            // from the real viewfinder size at runtime guarantees a true
            // square everywhere, on every device shape.
            qrbox: (viewfinderWidth, viewfinderHeight) => {
              const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
              const size = Math.floor(minEdge * 0.7);
              return { width: size, height: size };
            },
          },
          async (decodedText) => {
            if (busyRef.current) return;
            busyRef.current = true;
            const cardToken = parseCardToken(decodedText);
            if (cardToken && !cardBetaRef.current) {
              setStatus({ ok: false, message: "That code isn't recognized." });
              setTimeout(() => { setStatus(null); busyRef.current = false; }, 2600);
              return;
            }
            if (cardToken) {
              const r = await collectCardCode(cardToken);
              if (r.ok) {
                busyRef.current = false;
                onCardCollected?.(r);
                return;
              }
              setStatus({ ok: false, message: r.message });
              setTimeout(() => { setStatus(null); busyRef.current = false; }, 2600);
              return;
            }
            if (/[?&]ref=/.test(decodedText)) {
              setStatus({ ok: false, message: cardBetaRef.current ? "That's a referral link — it's for signing up, not a patch or card." : "That's a referral link — it's for signing up, not a patch." });
              setTimeout(() => { setStatus(null); busyRef.current = false; }, 2600);
              return;
            }
            const result = await redeemPatchCode(decodedText, user.uid, grantPatch);
            if (result.ok) {
              setStatus({ ok: true, message: `${result.name} unlocked!` });
            } else if (result.reason === "already-owned") {
              setStatus({ ok: false, message: `You already have ${result.name}` });
            } else if (result.reason === "not-found") {
              setStatus({ ok: false, message: "That code doesn't match a real patch" });
            } else {
              setStatus({ ok: false, message: "Not a valid Atlas redemption code" });
            }
            setTimeout(() => {
              setStatus(null);
              busyRef.current = false;
            }, 2200);
          },
          () => {}
        )
        .catch((err) => {
          console.error("scanner start failed:", err);
          setStatus({ ok: false, message: "Couldn't access the camera — check permissions and try again." });
        });
    });
    return () => {
      cancelled = true;
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {}).finally(() => scannerRef.current?.clear());
      }
    };
  }, [user.uid]);

  return (
    <div className="h-full flex flex-col" style={{ background: "#000" }}>
      <div className="px-6 pt-2 pb-4 flex items-center" style={{ background: T.panel, borderBottom: `1px solid ${T.line}` }}>
        <button onClick={onBack} className="w-9 h-9 -ml-2 flex items-center justify-center">
          <ChevronLeft size={20} color={T.ash} />
        </button>
        <h1 className="flex-1 text-center text-[16px] font-semibold mr-9" style={{ ...display, color: T.ash }}>{mode === "card" && cardBeta ? "Scan a card" : mode === "patch" ? "Scan a patch code" : "Scan a Code"}</h1>
      </div>

      <div id="atlas-redeem-reader" ref={containerRef} className="flex-1 min-h-0" />

      <div className="px-6 py-4" style={{ background: T.panel, borderTop: `1px solid ${T.line}` }}>
        {status ? (
          <div className="py-3 text-center font-semibold text-[14px]" style={{ ...display, color: status.ok ? T.good : T.alert }}>
            {status.message}
          </div>
        ) : (
          <div className="py-3 text-center text-[13px]" style={{ ...body, color: T.ashFaint }}>
            {mode === "card" && cardBeta ? "Point the camera at the code on another player's phone" : mode === "patch" ? "Point the camera at the patch code" : "Point the camera at an Atlas code"}
          </div>
        )}
      </div>
    </div>
  );
}

// Active Achievements (2026-10-27): every patch the player is still working
// toward, with live progress. Rows come from achievementProgress() in
// achievementEngine.js — the same counters the unlock itself uses — so a bar
// can never read full while the patch stays locked. A patch with two ways to
// earn it (e.g. DTB: events in a row OR games total) shows both.
function ActiveAchievementsScreen({ onBack, rows, loading, fields }) {
  const { T, display, body, mono } = useTheme();
  return (
    <div className="h-full overflow-y-auto pb-24" style={{ backgroundColor: T.void }}>
      <div className="desk-head px-6 pt-2 pb-4 flex items-center" style={{ borderBottom: `1px solid ${T.line}` }}>
        <button onClick={onBack} className="w-9 h-9 -ml-2 flex items-center justify-center">
          <ChevronLeft size={20} color={T.ash} />
        </button>
        <h1 className="flex-1 text-center text-[18px] font-semibold mr-9" style={{ ...display, color: T.ash }}>Active Achievements</h1>
      </div>
      <div className="px-5 pt-4">
        {loading ? (
          <p className="text-[13px]" style={{ ...body, color: T.ashFaint }}>Loading…</p>
        ) : rows.length === 0 ? (
          <p className="text-[13px]" style={{ ...body, color: T.ashDim }}>
            Nothing in progress right now. Check in to games to start working toward new patches.
          </p>
        ) : (
          <div className="flex flex-col gap-3 lg:grid lg:grid-cols-2 xl:grid-cols-3 lg:items-start">
            {rows.map(({ patch, paths }) => {
              const fieldName = patch.fieldId ? fields.find((f) => f.id === patch.fieldId)?.name : null;
              return (
                <div key={patch.grantDocId || patch.id || patch.name} className="p-3 flex gap-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                  <img src={patch.imageUrl} alt="" className="w-14 h-14 shrink-0" style={{ objectFit: "contain", filter: "grayscale(0.6)", opacity: 0.85 }} />
                  <div className="flex-1 min-w-0">
                    <div className="text-[14px] font-semibold" style={{ ...display, color: T.ash }}>{patch.name}</div>
                    {fieldName && <div className="text-[11px]" style={{ ...mono, color: T.ashFaint }}>{fieldName.toUpperCase()}</div>}
                    {patch.details && <p className="text-[12px] mt-0.5" style={{ ...body, color: T.ashDim }}>{patch.details}</p>}
                    {paths.map((p, i) => (
                      <div key={i} className="mt-2">
                        {i > 0 && <div className="text-[10px] font-semibold uppercase mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.08em" }}>or</div>}
                        <div className="flex items-center justify-between text-[12px] mb-1" style={body}>
                          <span style={{ color: T.ash }}>{p.current.toLocaleString("en-US")} of {p.target.toLocaleString("en-US")} {p.label}</span>
                          <span style={{ ...mono, color: T.ashFaint }}>{p.remaining.toLocaleString("en-US")} to go</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden" style={{ background: T.panelAlt, borderRadius: 999 }}>
                          <div className="h-full" style={{ width: `${Math.round((p.current / Math.max(1, p.target)) * 100)}%`, background: T.accent, borderRadius: 999 }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function PatchesScreen({ profile, user, onBack, patches, patchesLoading, setFeaturedPatch, onScan }) {
  const { T, display, body, mono } = useTheme();
  const featuredImageUrl = profile?.featuredPatch?.imageUrl;
  const [viewerIndex, setViewerIndex] = useState(null);
  const openViewer = (index) => setViewerIndex(index);
  const closeViewer = () => setViewerIndex(null);
  const showPrev = () => setViewerIndex((i) => (i - 1 + patches.length) % patches.length);
  const showNext = () => setViewerIndex((i) => (i + 1) % patches.length);

  const handleSelectFeatured = (patch) => {
    const isCurrent = featuredImageUrl === patch.imageUrl;
    setFeaturedPatch(user.uid, isCurrent ? null : patch);
  };

  return (
    <div className="h-full overflow-y-auto pb-24" style={{ backgroundColor: T.void }}>
      <div className="desk-head px-6 pt-2 pb-4 flex items-center" style={{ borderBottom: `1px solid ${T.line}` }}>
        <button onClick={onBack} className="w-9 h-9 -ml-2 flex items-center justify-center">
          <ChevronLeft size={20} color={T.ash} />
        </button>
        <h1 className="flex-1 text-center text-[18px] font-semibold mr-9" style={{ ...display, color: T.ash }}>Patches</h1>
      </div>

      <div className="px-6 pt-4">
        <p className="text-[12px] mb-3" style={{ ...body, color: T.ashFaint }}>
          Earned by checking in to events. Tap one to feature it next to your callsign.
        </p>
        {onScan && (
          <button onClick={onScan} className="w-full mb-4 flex items-center justify-center gap-2 py-3 text-[13px] font-semibold"
            style={{ ...display, background: T.panel, color: T.ash, border: `1.5px solid ${T.accent}`, borderRadius: T.rPill }}>
            <ScanLine size={16} strokeWidth={2.2} /> Scan a patch code
          </button>
        )}

        {patchesLoading ? (
          <div className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>Loading…</div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3 mb-4">
            {patches.map((patch, i) => {
              const isFeatured = featuredImageUrl === patch.imageUrl;
              const { title, subtitle } = splitPatchDisplay(patch);
              return (
                <button
                  key={patch.id}
                  onClick={() => handleSelectFeatured(patch)}
                  className="relative p-3 flex flex-col items-center text-center transition-transform duration-100 active:scale-[0.98]"
                  style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd, outline: isFeatured ? `1.5px solid ${T.accent}` : "none", outlineOffset: -1 }}
                >
                  {isFeatured && (
                    <div className="absolute top-2 right-2 w-5 h-5 flex items-center justify-center" style={{ background: T.accent, borderRadius: 999 }}>
                      <Check size={12} color={T.inverse} strokeWidth={3} />
                    </div>
                  )}
                  <button
                    onClick={(e) => { e.stopPropagation(); openViewer(i); }}
                    className="absolute top-2 left-2 w-6 h-6 flex items-center justify-center"
                    style={{ background: T.panelAlt, borderRadius: 999 }}
                  >
                    <Maximize2 size={12} color={T.ashDim} />
                  </button>
                  <img src={patch.imageUrl} alt={patch.name} className="w-16 h-16 mb-2 mt-2" style={{ objectFit: "contain" }} />
                  <div className="text-[12px] font-semibold" style={{ ...display, color: T.ash }}>{title}</div>
                  {subtitle && <div className="text-[10px] mt-0.5 leading-snug" style={{ ...body, color: T.ashFaint }}>{subtitle}</div>}
                </button>
              );
            })}
          </div>
        )}

        {patches.length === 0 && !patchesLoading && (
          <p className="text-[13px] py-6 text-center" style={{ ...body, color: T.ashFaint }}>
            No patches yet — check in to an event that has one attached and it'll show up here.
          </p>
        )}
      </div>

      {viewerIndex !== null && patches[viewerIndex] && (
        <div
          onClick={closeViewer}
          className="fixed inset-0 flex flex-col items-center justify-center px-6"
          style={{ background: "rgba(0,0,0,0.88)", zIndex: 2000 }}
        >
          <button
            onClick={(e) => { e.stopPropagation(); closeViewer(); }}
            className="absolute top-6 right-6 w-10 h-10 flex items-center justify-center"
            style={{ background: "rgba(255,255,255,0.15)", borderRadius: 999 }}
          >
            <X size={20} color="#FFFFFF" />
          </button>

          {patches.length > 1 && (
            <button
              onClick={(e) => { e.stopPropagation(); showPrev(); }}
              className="absolute left-3 w-11 h-11 flex items-center justify-center transition-transform duration-100 active:scale-90"
              style={{ background: "rgba(255,255,255,0.15)", borderRadius: 999, top: "50%", transform: "translateY(-50%)" }}
            >
              <ChevronLeft size={22} color="#FFFFFF" />
            </button>
          )}

          <img
            src={patches[viewerIndex].imageUrl}
            alt={patches[viewerIndex].name}
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: "78%", maxHeight: "55vh", objectFit: "contain" }}
          />
          <div className="text-[17px] font-semibold mt-4 text-center px-6" style={{ ...display, color: "#FFFFFF" }}>
            {splitPatchDisplay(patches[viewerIndex]).title}
          </div>
          {splitPatchDisplay(patches[viewerIndex]).subtitle && (
            <div className="text-[13px] mt-1 text-center px-8" style={{ ...body, color: "rgba(255,255,255,0.75)" }}>
              {splitPatchDisplay(patches[viewerIndex]).subtitle}
            </div>
          )}
          {patches.length > 1 && (
            <div className="text-[12px] mt-1" style={{ ...mono, color: "rgba(255,255,255,0.6)" }}>
              {viewerIndex + 1} / {patches.length}
            </div>
          )}

          {patches.length > 1 && (
            <button
              onClick={(e) => { e.stopPropagation(); showNext(); }}
              className="absolute right-3 w-11 h-11 flex items-center justify-center transition-transform duration-100 active:scale-90"
              style={{ background: "rgba(255,255,255,0.15)", borderRadius: 999, top: "50%", transform: "translateY(-50%)" }}
            >
              <ChevronRight size={22} color="#FFFFFF" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// A once-a-year recap, Wrapped-style: one full-screen card per stat,
// tapped or swiped through rather than shown all at once. Reuses
// PatchesScreen's own lightbox idiom (dark full-bleed background, side
// arrow buttons, X to close) instead of inventing a new visual language,
// just as its own full screen rather than a lightbox over other content.
// No real drag-swipe gesture — tap zones (left third = back, right
// two-thirds = forward) plus visible arrow buttons, same trade-off as
// everywhere else in this app that "swipes" today.
//
// Data is computed once by the caller (computePlayerYearStats) from
// state AppShell already has loaded (myBookings, patches) — no new
// Firestore reads for this screen at all.
// Fixed blue treatment regardless of the player's own light/dark theme
// setting — same deliberate exception the home-screen banner already
// makes, so this feels like its own special-occasion moment (matching
// the owner app's identical recap) rather than just another themed
// screen. The gradient position animates slowly so the backdrop feels
// alive even on the intro/closing cards, which have no number to pop.
const YEAR_IN_REVIEW_KEYFRAMES = `
@keyframes yirBgShift {
  0%, 100% { background-position: 0% 50%; }
  50% { background-position: 100% 50%; }
}
@keyframes yirCardIn {
  0% { opacity: 0; transform: translateY(14px); }
  100% { opacity: 1; transform: translateY(0); }
}
@keyframes yirNumberPop {
  0% { transform: scale(0.5); opacity: 0; }
  60% { transform: scale(1.08); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
}
@keyframes yirGlow {
  0%, 100% { text-shadow: 0 0 18px rgba(255,255,255,0.25); }
  50% { text-shadow: 0 0 34px rgba(255,255,255,0.55); }
}
@keyframes yirDotFill {
  0% { transform: scaleX(0); }
  100% { transform: scaleX(1); }
}
@keyframes yirSparkOut {
  0% { transform: translateY(0) scale(1); opacity: 1; }
  70% { opacity: 1; }
  100% { transform: translateY(-72px) scale(0.3); opacity: 0; }
}
@keyframes yirConfettiFall {
  0% { transform: translateY(0) rotate(0deg); opacity: 0; }
  10% { opacity: 1; }
  100% { transform: translateY(380px) rotate(320deg); opacity: 0; }
}
@keyframes yirTwinkle {
  0%, 100% { opacity: 0; transform: scale(0.6); }
  50% { opacity: 1; transform: scale(1.15); }
}
`;

// Three small, hand-rolled flourishes (no canvas, no new dependency) —
// sprinkled across cards rather than on every one, so the effect stays a
// surprise rather than becoming visual noise. "fireworks" marks the two
// big moments (the open and the sendoff); "confetti" and "sparkle"
// alternate across the stat cards in between for variety.
function YearInReviewEffect({ kind }) {
  if (kind === "fireworks") {
    const sparks = 14;
    const colors = ["#FFFFFF", "#FFD54A", "#7EC8FF", "#FF8AC8"];
    return (
      <>
        {Array.from({ length: sparks }).map((_, i) => {
          const angle = (360 / sparks) * i;
          const color = colors[i % colors.length];
          const delay = 0.05 + (i % 4) * 0.05;
          return (
            <div key={i} className="absolute top-[38%] left-1/2" style={{ transform: `rotate(${angle}deg)` }}>
              <div
                style={{
                  width: 5, height: 5, borderRadius: 999, background: color,
                  boxShadow: `0 0 6px ${color}`,
                  animation: `yirSparkOut 1.1s ease-out ${delay}s both`,
                }}
              />
            </div>
          );
        })}
      </>
    );
  }
  if (kind === "confetti") {
    const pieces = 16;
    const colors = ["#FFD54A", "#7EC8FF", "#FF8AC8", "#8AFFC1", "#FFFFFF"];
    return (
      <>
        {Array.from({ length: pieces }).map((_, i) => {
          const left = (i * 61) % 100;
          const color = colors[i % colors.length];
          const duration = 2.4 + (i % 5) * 0.35;
          const delay = (i % 8) * 0.18;
          return (
            <div
              key={i}
              className="absolute -top-4"
              style={{ left: `${left}%`, width: 6, height: 10, background: color, borderRadius: 1, animation: `yirConfettiFall ${duration}s linear ${delay}s infinite` }}
            />
          );
        })}
      </>
    );
  }
  if (kind === "sparkle") {
    const spots = [
      { top: "18%", left: "20%" }, { top: "22%", left: "78%" },
      { top: "68%", left: "16%" }, { top: "72%", left: "82%" },
      { top: "10%", left: "50%" },
    ];
    return (
      <>
        {spots.map((pos, i) => (
          <div key={i} className="absolute" style={{ ...pos, fontSize: 16, color: "#FFFFFF", animation: `yirTwinkle 1.8s ease-in-out ${i * 0.3}s infinite` }}>
            ✦
          </div>
        ))}
      </>
    );
  }
  return null;
}

// intro/closing always get the big fireworks moment; everything in
// between alternates between the two lighter effects so no two adjacent
// stat cards look the same.
function effectForCard(card, index) {
  if (card.intro || card.closing) return "fireworks";
  return index % 2 === 1 ? "sparkle" : "confetti";
}

function YearInReviewScreen({ onBack, year, stats, uid }) {
  const { display, body } = useTheme();
  const [index, setIndex] = useState(0);
  // Trading cards (2026-12-16): only for players whose card is shareable
  // (opted in) and who had card activity this year. Private card = no section.
  const cardConsent = useCardConsent(uid);
  const { card: myCard } = useCardOwner("adult", uid);
  const cardYear = useCardYearStats(uid, year);
  const rankStyle = myCard && TIER_STYLE[myCard.tier] ? { ...TIER_STYLE[myCard.tier], ...(myCard.rankLabel ? { label: myCard.rankLabel } : {}) } : null;
  const cardCards = [];
  if (cardConsent.optedIn && !cardYear.loading) {
    if (cardYear.collected > 0) cardCards.push({ big: cardYear.collected, label: cardYear.collected === 1 ? "Card Collected" : "Cards Collected", sub: "Added to your deck this year" });
    if (cardYear.collectedBy > 0) cardCards.push({ big: cardYear.collectedBy, label: cardYear.collectedBy === 1 ? "Time Your Card Was Collected" : "Times Your Card Was Collected", sub: "By other players this year" });
    if (cardCards.length > 0 && rankStyle) cardCards[cardCards.length - 1].rank = rankStyle;
  }

  const cards = [
    { intro: true, title: String(year), subtitle: "Your Year in Review" },
    { big: stats.eventsAttended, label: stats.eventsAttended === 1 ? "Event Attended" : "Events Attended" },
    {
      big: stats.fieldsVisited,
      label: stats.fieldsVisited === 1 ? "Field Visited" : "Fields Visited",
      sub: stats.mostVisitedField ? `Most often at ${stats.mostVisitedField.fieldName}` : null,
    },
    {
      big: stats.patchesEarned.length,
      label: stats.patchesEarned.length === 1 ? "Patch Earned" : "Patches Earned",
      patchImages: stats.patchesEarned.slice(0, 6).map((p) => p.imageUrl).filter(Boolean),
      patchOverflow: Math.max(0, stats.patchesEarned.length - 6),
    },
    ...cardCards,
    { closing: true, title: "See You Out There", subtitle: `Here's to an even bigger ${year + 1}.` },
  ];

  const isFirst = index === 0;
  const isLast = index === cards.length - 1;
  const goNext = () => (isLast ? onBack() : setIndex((i) => i + 1));
  const goPrev = () => { if (!isFirst) setIndex((i) => i - 1); };
  const card = cards[index];

  return (
    <div
      className="h-full w-full relative overflow-hidden"
      style={{ background: "linear-gradient(135deg, #1554B8, #0B2E5C, #1554B8)", backgroundSize: "200% 200%", animation: "yirBgShift 10s ease-in-out infinite" }}
    >
      <style>{YEAR_IN_REVIEW_KEYFRAMES}</style>
      <div className="absolute top-6 left-6 right-16 flex gap-1.5 z-20">
        {cards.map((_, i) => (
          <div key={i} className="flex-1 h-1 overflow-hidden" style={{ borderRadius: 999, background: "rgba(255,255,255,0.25)" }}>
            <div
              key={i === index ? `active-${index}` : i < index ? "done" : "todo"}
              className="h-full w-full"
              style={{
                borderRadius: 999,
                background: "#FFFFFF",
                transformOrigin: "left",
                transform: i <= index ? "scaleX(1)" : "scaleX(0)",
                animation: i === index ? "yirDotFill 0.4s ease-out" : "none",
              }}
            />
          </div>
        ))}
      </div>
      <button
        onClick={onBack}
        className="absolute top-5 right-5 w-10 h-10 flex items-center justify-center z-20 transition-transform duration-100 active:scale-90"
        style={{ background: "rgba(255,255,255,0.12)", borderRadius: 999 }}
      >
        <X size={18} color="#FFFFFF" />
      </button>

      <button onClick={goPrev} className="absolute left-0 top-0 bottom-0 w-1/3 z-10" aria-label="Previous" style={{ background: "transparent" }} />
      <button onClick={goNext} className="absolute right-0 top-0 bottom-0 w-2/3 z-10" aria-label="Next" style={{ background: "transparent" }} />

      <div
        key={index}
        className="h-full w-full flex flex-col items-center justify-center px-8 text-center relative z-0"
        style={{ pointerEvents: "none", animation: "yirCardIn 0.4s ease-out" }}
      >
        <div className="absolute inset-0 overflow-hidden" style={{ zIndex: 0 }}>
          <YearInReviewEffect kind={effectForCard(card, index)} />
        </div>
        <div className="relative flex flex-col items-center" style={{ zIndex: 1 }}>
        {card.intro && (
          <>
            <div className="text-[15px] font-semibold uppercase mb-2" style={{ ...body, color: "rgba(255,255,255,0.6)", letterSpacing: "0.08em" }}>Atlas</div>
            <div className="text-[56px] font-bold leading-none mb-3" style={{ ...display, color: "#FFFFFF", animation: "yirNumberPop 0.55s cubic-bezier(0.34,1.56,0.64,1)" }}>{card.title}</div>
            <div className="text-[18px]" style={{ ...body, color: "rgba(255,255,255,0.85)" }}>{card.subtitle}</div>
          </>
        )}
        {card.closing && (
          <>
            <div className="text-[26px] font-bold mb-3" style={{ ...display, color: "#FFFFFF" }}>{card.title}</div>
            <div className="text-[16px]" style={{ ...body, color: "rgba(255,255,255,0.85)" }}>{card.subtitle}</div>
          </>
        )}
        {!card.intro && !card.closing && (
          <>
            <div
              className="text-[72px] font-bold leading-none mb-3"
              style={{ ...display, color: "#FFFFFF", animation: "yirNumberPop 0.55s cubic-bezier(0.34,1.56,0.64,1), yirGlow 2.4s ease-in-out infinite 0.55s" }}
            >
              {card.big}
            </div>
            <div className="text-[20px] font-semibold mb-2" style={{ ...display, color: "#FFFFFF" }}>{card.label}</div>
            {card.sub && <div className="text-[14px]" style={{ ...body, color: "rgba(255,255,255,0.7)" }}>{card.sub}</div>}
            {card.rank && (
              <div className="mt-4 flex items-center gap-2">
                <span className="text-[12px]" style={{ ...body, color: "rgba(255,255,255,0.7)" }}>Your rank</span>
                <span className="text-[12px] font-bold px-3 py-1" style={{ ...body, letterSpacing: "0.06em", borderRadius: 999, color: card.rank.ink, background: `linear-gradient(135deg, ${card.rank.c[0]}, ${card.rank.c[1]})` }}>{card.rank.label}</span>
              </div>
            )}
            {card.patchImages && card.patchImages.length > 0 && (
              <div className="flex items-center justify-center gap-2 mt-4 flex-wrap" style={{ maxWidth: 260 }}>
                {card.patchImages.map((url, i) => (
                  <img
                    key={i}
                    src={url}
                    alt=""
                    className="w-12 h-12"
                    style={{ objectFit: "contain", animation: `yirNumberPop 0.5s cubic-bezier(0.34,1.56,0.64,1) ${0.1 + i * 0.06}s both` }}
                  />
                ))}
                {card.patchOverflow > 0 && (
                  <div className="text-[13px]" style={{ ...body, color: "rgba(255,255,255,0.7)" }}>+{card.patchOverflow} more</div>
                )}
              </div>
            )}
          </>
        )}
        </div>
      </div>

      {!isFirst && (
        <button
          onClick={goPrev}
          className="absolute left-3 w-11 h-11 flex items-center justify-center z-20 transition-transform duration-100 active:scale-90"
          style={{ background: "rgba(255,255,255,0.15)", borderRadius: 999, top: "50%", transform: "translateY(-50%)" }}
        >
          <ChevronLeft size={22} color="#FFFFFF" />
        </button>
      )}
      <button
        onClick={goNext}
        className="absolute right-3 w-11 h-11 flex items-center justify-center z-20 transition-transform duration-100 active:scale-90"
        style={{ background: "rgba(255,255,255,0.15)", borderRadius: 999, top: "50%", transform: "translateY(-50%)" }}
      >
        <ChevronRight size={22} color="#FFFFFF" />
      </button>
    </div>
  );
}

// Preset avatar ids -> icons. A child's avatar is only ever one of these —
// never an uploaded photo — and only the parent and the field owner see it
// at all (everyone else gets the standard avatar icon).
const CHILD_AVATAR_ICONS = { shield: Shield, target: Target, crosshair: Crosshair, compass: Compass, flag: Flag, star: Star, rocket: Rocket, medal: Medal };

// url (2026-10-28): the child's uploaded photo, when there is one. The preset
// icon is only ever drawn on the parent's own screens — public screens draw a
// child exactly like an adult (photo or initial circle).
function ChildAvatar({ id, size = 40, url = null }) {
  const { T } = useTheme();
  if (url) {
    return <div className="flex-shrink-0" style={{ width: size, height: size, borderRadius: size / 2, backgroundImage: `url("${url}")`, backgroundSize: "cover", backgroundPosition: "center", border: `1px solid ${T.line}` }} />;
  }
  const Icon = CHILD_AVATAR_ICONS[id] || Shield;
  return (
    <div className="flex items-center justify-center flex-shrink-0" style={{ width: size, height: size, borderRadius: size / 2, background: T.panelAlt }}>
      <Icon size={Math.round(size * 0.5)} color={T.ash} />
    </div>
  );
}

// Child profiles are NOT accounts — no login, no email. The parent keeps
// them here, then picks who's attending when booking and signs the waiver
// for them. Birthdate is set once and can't be edited afterward (the rules
// enforce it too), so a guardian can't change a child's age to get past a
// field's minimum age.
function ChildProfilesScreen({ profile, dependents, dependentsLoading, addDependent, updateDependent, deleteDependent, onBack, onOpenAccount, graduatedDependents = [], childGraduations = {}, childPatchesByDep = {}, childHistoryByDep = {}, events = [], publicIds = {} }) {
  const { T, display, body, mono } = useTheme();
  const [editingId, setEditingId] = useState(null); // null = list, "new" = creating, else a dependent id
  // A child's own page (patches, games, hand-over). Editing opens on top of
  // it and returns to it.
  const [viewingId, setViewingId] = useState(null);
  const viewingDep = viewingId ? dependents.find((d) => d.id === viewingId) : null;
  const [fullName, setFullName] = useState("");
  const [callsign, setCallsign] = useState("");
  const [dob, setDob] = useState("");
  const [avatar, setAvatar] = useState(CHILD_AVATAR_IDS[0]);
  // Photo (2026-10-28): undefined = unchanged, a Blob = new photo, null = remove.
  const [photoChange, setPhotoChange] = useState(undefined);
  const [photoPreview, setPhotoPreview] = useState(null);
  const photoInputRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const hasPhone = !!normalizeUSPhone(profile?.phone);
  const today = localDateStr();
  const atLimit = dependents.length >= MAX_DEPENDENTS;
  const isNew = editingId === "new";

  const startNew = () => {
    setFullName(""); setCallsign(""); setDob(""); setAvatar(CHILD_AVATAR_IDS[0]);
    setPhotoChange(undefined); setPhotoPreview(null);
    setError(""); setConfirmDelete(false); setEditingId("new");
  };
  const startEdit = (d) => {
    setFullName(d.fullName || ""); setCallsign(d.callsign || ""); setDob(d.dob || ""); setAvatar(d.avatar || CHILD_AVATAR_IDS[0]);
    setPhotoChange(undefined); setPhotoPreview(d.avatarUrl || null);
    setError(""); setConfirmDelete(false); setEditingId(d.id);
  };
  const closeForm = () => { setEditingId(null); setError(""); setConfirmDelete(false); };

  const handleSave = async () => {
    setError("");
    if (!fullName.trim() || !callsign.trim()) {
      setError("Enter your child's full name and a callsign.");
      return;
    }
    if (isNew) {
      const age = ageOnDate(dob, today);
      if (age === null || age < 0) {
        setError("Enter a valid birthdate.");
        return;
      }
      if (age >= ADULT_AGE) {
        setError("Players 18 and older need their own Atlas account.");
        return;
      }
    }
    setSaving(true);
    let savedId = null;
    try {
      if (isNew) savedId = await addDependent({ fullName, callsign, dob, avatar });
      else { await updateDependent(editingId, { fullName, callsign, avatar }); savedId = editingId; }
    } catch (err) {
      console.error("save child profile failed:", err);
      setError("Couldn't save — try again.");
      setSaving(false);
      return;
    }
    if (savedId && photoChange !== undefined) {
      try {
        await setChildAvatar(savedId, photoChange);
      } catch (err) {
        console.error("setChildAvatar failed:", err);
        // The profile itself saved; keep the form open on it so the photo can be retried.
        if (isNew) setEditingId(savedId);
        setError(err?.message ? `Saved, but the photo didn't upload: ${err.message}` : "Saved, but the photo didn't upload. Try again.");
        setSaving(false);
        return;
      }
    }
    closeForm();
    setSaving(false);
  };

  const handlePhotoPicked = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }
    setError("");
    try {
      const resized = await resizeImageFile(file);
      setPhotoChange(resized);
      setPhotoPreview(URL.createObjectURL(resized));
    } catch (err) {
      setError(err?.message || "Couldn't read that image.");
    }
  };

  const handleDelete = async () => {
    setSaving(true);
    try {
      await deleteDependent(editingId);
      closeForm();
      setViewingId(null);
    } catch (err) {
      console.error("delete child profile failed:", err);
      setError("Couldn't delete — try again.");
    }
    setSaving(false);
  };

  const labelStyle = { ...mono, color: T.ashFaint, letterSpacing: "0.04em" };
  const inputStyle = { ...body, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash };

  return (
    <div className="h-full overflow-y-auto pb-24" style={{ backgroundColor: T.void }}>
      <div className="desk-head px-6 pt-2 pb-4 flex items-center" style={{ borderBottom: `1px solid ${T.line}` }}>
        <button onClick={editingId ? closeForm : viewingDep ? () => setViewingId(null) : onBack} className="w-9 h-9 -ml-2 flex items-center justify-center">
          <ChevronLeft size={20} color={T.ash} />
        </button>
        <h1 className="flex-1 text-center text-[18px] font-semibold mr-9" style={{ ...display, color: T.ash }}>
          {isNew ? "New Child Profile" : editingId ? "Edit Child Profile" : viewingDep ? viewingDep.callsign : "Child Profiles"}
        </h1>
      </div>

      {!editingId && viewingDep ? (
        <ChildProfileDetail
          dep={viewingDep}
          patches={childPatchesByDep[viewingDep.id] || []}
          history={childHistoryByDep[viewingDep.id] || []}
          events={events}
          graduation={childGraduations[viewingDep.id] || null}
          onEdit={() => startEdit(viewingDep)}
          publicId={publicIds[viewingDep.id] || null}
        />
      ) : !editingId ? (
        <div className="px-6 pt-5 flex flex-col gap-3 lg:grid lg:grid-cols-2 xl:grid-cols-3 lg:items-start">
          <p className="text-[12px] lg:col-span-full" style={{ ...body, color: T.ashDim }}>
            A child profile isn't a separate account — you book, sign waivers, and manage everything from yours. Your child's legal name and avatar are only visible to you and the field you book with.
          </p>

          {!hasPhone && (
            <div className="p-4" style={{ background: T.panel, border: `1px solid ${T.line}`, borderRadius: T.rCard }}>
              <div className="text-[13px] font-semibold mb-1" style={{ ...display, color: T.ash }}>Add your phone number first</div>
              <p className="text-[12px] mb-3" style={{ ...body, color: T.ashDim }}>
                Fields use it to reach you if anything happens while your child is on site.
              </p>
              <button onClick={onOpenAccount} className="px-4 py-2 text-[12px] font-semibold" style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill }}>
                Add Phone Number
              </button>
            </div>
          )}

          {dependentsLoading ? (
            <p className="text-[12px]" style={{ ...body, color: T.ashFaint }}>Loading…</p>
          ) : (
            dependents.map((d) => {
              const age = ageOnDate(d.dob, today);
              const patchCount = (childPatchesByDep[d.id] || []).length;
              return (
                <button key={d.id} onClick={() => setViewingId(d.id)} className="w-full flex items-center gap-3 p-3 text-left" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                  <ChildAvatar id={d.avatar} url={d.avatarUrl} size={44} />
                  <div className="flex-1 min-w-0">
                    <div className="text-[14px] font-semibold truncate" style={{ ...display, color: T.ash }}>{d.callsign}</div>
                    <div className="text-[11px] truncate" style={{ ...mono, color: T.ashDim }}>{d.fullName}{age !== null ? ` · Age ${age}` : ""}{` · ${patchCount} ${patchCount === 1 ? "patch" : "patches"}`}</div>
                  </div>
                  <ChevronRight size={15} color={T.ashFaint} />
                </button>
              );
            })
          )}

          {!dependentsLoading && graduatedDependents.length > 0 && (
            <>
              <div className="text-[10px] font-semibold uppercase mt-2" style={labelStyle}>Moved to their own account</div>
              {graduatedDependents.map((d) => (
                <div key={d.id} className="w-full flex items-center gap-3 p-3" style={{ background: T.panel, borderRadius: T.rCard, opacity: 0.75 }}>
                  <ChildAvatar id={d.avatar} size={36} />
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-semibold truncate" style={{ ...display, color: T.ash }}>{d.callsign}</div>
                    <div className="text-[11px]" style={{ ...body, color: T.ashDim }}>Their patches and games are on their own Atlas account now.</div>
                  </div>
                </div>
              ))}
            </>
          )}

          {hasPhone && (
            atLimit ? (
              <p className="text-[12px]" style={{ ...body, color: T.ashFaint }}>You've added the maximum of {MAX_DEPENDENTS} child profiles.</p>
            ) : (
              <button onClick={startNew} className="w-full py-3 font-semibold text-[14px] flex items-center justify-center gap-2" style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd }}>
                <Plus size={16} /> Add Child Profile
              </button>
            )
          )}
        </div>
      ) : (
        <div className="px-6 pt-5 flex flex-col gap-3">
          <div>
            <label className="text-[10px] font-semibold uppercase block mb-1" style={labelStyle}>Full Legal Name</label>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={80} autoComplete="off" className="w-full px-3 py-2.5 text-[14px] bg-transparent outline-none" style={inputStyle} />
          </div>
          <div>
            <label className="text-[10px] font-semibold uppercase block mb-1" style={labelStyle}>Callsign</label>
            <input value={callsign} onChange={(e) => setCallsign(e.target.value)} maxLength={40} autoComplete="off" className="w-full px-3 py-2.5 text-[14px] bg-transparent outline-none" style={inputStyle} />
            <p className="text-[11px] mt-1" style={{ ...body, color: T.ashFaint }}>Callsigns are public, like yours. Pick one you're comfortable with other players seeing.</p>
          </div>
          <div>
            <label className="text-[10px] font-semibold uppercase block mb-1" style={labelStyle}>Birthdate (Month / Day / Year)</label>
            {isNew ? (
              <>
                <input type="date" value={dob} max={today} onChange={(e) => setDob(e.target.value)} className="w-full px-3 py-2.5 text-[14px] bg-transparent outline-none" style={inputStyle} />
                <p className="text-[11px] mt-1" style={{ ...body, color: T.ashFaint }}>Can't be changed after you save.</p>
              </>
            ) : (
              <>
                <div className="w-full px-3 py-2.5 text-[14px]" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ashDim }}>
                  {dob ? new Date(dob + "T00:00:00").toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" }) : ""}
                </div>
                <p className="text-[11px] mt-1" style={{ ...body, color: T.ashFaint }}>Birthdate is locked once saved. Contact support if it needs correcting.</p>
              </>
            )}
          </div>
          <div>
            <label className="text-[10px] font-semibold uppercase block mb-2" style={labelStyle}>Photo (optional)</label>
            <div className="flex items-center gap-3">
              {photoPreview ? (
                <div className="w-14 h-14 flex-shrink-0" style={{ backgroundImage: `url("${photoPreview}")`, backgroundSize: "cover", backgroundPosition: "center", borderRadius: 999, border: `1px solid ${T.line}` }} />
              ) : (
                <div className="w-14 h-14 flex-shrink-0 flex items-center justify-center text-[18px] font-semibold" style={{ ...display, background: T.panelAlt, borderRadius: 999, color: T.ash }}>
                  {(callsign.trim() || "?").charAt(0).toUpperCase()}
                </div>
              )}
              <div className="flex flex-col gap-1.5">
                <button onClick={() => photoInputRef.current?.click()} className="px-3 py-1.5 text-[12px] font-semibold text-left" style={{ ...display, border: `1px solid ${T.line}`, color: T.ash, borderRadius: T.rPill }}>
                  {photoPreview ? "Change Photo" : "Upload Photo"}
                </button>
                {photoPreview && (
                  <button onClick={() => { setPhotoChange(null); setPhotoPreview(null); }} className="text-[12px] text-left" style={{ ...body, color: T.ashFaint }}>
                    Remove photo
                  </button>
                )}
              </div>
              <input ref={photoInputRef} type="file" accept="image/*" onChange={handlePhotoPicked} className="hidden" />
            </div>
            <p className="text-[11px] mt-1" style={{ ...body, color: T.ashFaint }}>
              Shown like any player's photo: to field staff at check-in, and to everyone if the profile is public. Without one, other players see a plain initial, the same as anyone without a photo.
            </p>
          </div>
          <div>
            <label className="text-[10px] font-semibold uppercase block mb-2" style={labelStyle}>Icon (only you see this)</label>
            <div className="grid grid-cols-4 gap-3">
              {CHILD_AVATAR_IDS.map((id) => (
                <button key={id} onClick={() => setAvatar(id)} className="flex items-center justify-center py-2" style={{ borderRadius: T.rCard, border: `2px solid ${avatar === id ? T.cta : "transparent"}`, background: T.panel }}>
                  <ChildAvatar id={id} size={44} />
                </button>
              ))}
            </div>
          </div>

          {error && <p className="text-[12px]" style={{ ...body, color: T.alert }}>{error}</p>}

          <button onClick={handleSave} disabled={saving} className="w-full py-3 font-semibold text-[14px] mt-1" style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd, opacity: saving ? 0.6 : 1 }}>
            {saving ? "Saving…" : isNew ? "Add Child Profile" : "Save Changes"}
          </button>

          {!isNew && (
            <div className="mt-2">
              {!confirmDelete ? (
                <button onClick={() => setConfirmDelete(true)} className="w-full text-center text-[13px] font-medium py-2" style={{ ...body, color: T.alert }}>
                  Delete Profile
                </button>
              ) : (
                <div className="p-4" style={{ background: "rgba(188,51,39,0.08)", border: `1px solid ${T.alert}`, borderRadius: 6 }}>
                  <p className="text-[12px] mb-3" style={{ ...body, color: T.ashDim }}>
                    Delete this profile? Bookings and waivers already signed for past events are kept.
                  </p>
                  <div className="flex gap-2">
                    <button onClick={() => setConfirmDelete(false)} className="flex-1 py-2.5 text-[12px] font-medium" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>
                      Cancel
                    </button>
                    <button onClick={handleDelete} disabled={saving} className="flex-1 py-2.5 text-[12px] font-semibold" style={{ ...display, background: T.alert, color: T.inverse, borderRadius: T.rPill, opacity: saving ? 0.5 : 1 }}>
                      Delete
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// One child's page (Child Patches + Graduation, 2026-10-27): the patches they
// earned, the games they checked in to, and — once they're 18 — the hand-over
// of all of it to their own Atlas account (startChildGraduation emails them a
// single-use link; claimChildProfile moves everything when they use it).
function ChildProfileDetail({ dep, patches, history, events, graduation, onEdit, publicId = null }) {
  const { T, display, body, mono } = useTheme();
  const today = localDateStr();
  const age = ageOnDate(dep.dob, today);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const games = history
    .filter((b) => b.checkedIn)
    .map((b) => {
      const ev = events.find((e) => e.id === b.eventId);
      return { id: b.eventId, title: ev?.title || b.eventTitle || "Game", fieldName: ev?.fieldName || b.fieldName || "", date: ev?.date || b.date || "" };
    })
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const sortedPatches = [...patches].sort((a, b) => (b.addedAt?.toMillis?.() || 0) - (a.addedAt?.toMillis?.() || 0));
  const pending = graduation?.status === "pending" && graduation.expiresAtMs > Date.now() ? graduation : null;
  const fmtDate = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "");

  const send = async (addr) => {
    setMessage(""); setError("");
    const clean = (addr || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setError("Enter the email address your child will sign in with.");
      return;
    }
    setBusy(true);
    try {
      const res = await startChildGraduation(dep.id, clean);
      if (res?.throttled) setMessage("A link was just sent. Give it a minute before resending.");
      else if (!res?.emailSent) setError("The link was saved, but the email didn't send. Tap Resend.");
      else { setMessage(`Link sent to ${clean}.`); setEmail(""); }
    } catch (err) {
      console.error("startChildGraduation failed:", err);
      setError(err?.message || "Couldn't send the link. Try again.");
    }
    setBusy(false);
  };

  const cancel = async () => {
    setMessage(""); setError(""); setBusy(true);
    try {
      await cancelChildGraduation(dep.id);
      setMessage("Link canceled. It won't work anymore.");
    } catch (err) {
      console.error("cancelChildGraduation failed:", err);
      setError("Couldn't cancel. Try again.");
    }
    setBusy(false);
  };

  const labelStyle = { ...mono, color: T.ashFaint, letterSpacing: "0.04em" };
  const cardStyle = { background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd };

  return (
    <div className="px-6 pt-5 flex flex-col gap-4">
      <div className="flex items-center gap-3 p-3" style={cardStyle}>
        <ChildAvatar id={dep.avatar} url={dep.avatarUrl} size={52} />
        <div className="flex-1 min-w-0">
          <div className="text-[16px] font-semibold truncate" style={{ ...display, color: T.ash }}>{dep.callsign}</div>
          <div className="text-[11px] truncate" style={{ ...mono, color: T.ashDim }}>{dep.fullName}{age !== null ? ` · Age ${age}` : ""}</div>
        </div>
        <button onClick={onEdit} className="px-3 py-1.5 text-[12px] font-semibold flex-shrink-0" style={{ ...display, border: `1px solid ${T.line}`, color: T.ash, borderRadius: T.rPill }}>
          Edit
        </button>
      </div>

      <div>
        <div className="text-[10px] font-semibold uppercase mb-2" style={labelStyle}>Patches ({sortedPatches.length})</div>
        {sortedPatches.length === 0 ? (
          <p className="text-[12px]" style={{ ...body, color: T.ashFaint }}>
            No patches yet. {dep.callsign} earns them by checking in to games, the same way you do. Only you can see them.
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {sortedPatches.map((patch) => (
              <div key={patch.id} className="flex flex-col items-center p-2 text-center" style={cardStyle}>
                <img src={patch.imageUrl} alt={patch.name} className="w-14 h-14 mb-1" style={{ objectFit: "contain" }} />
                <div className="text-[11px] font-semibold leading-tight" style={{ ...display, color: T.ash }}>{splitPatchDisplay(patch).title}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <div className="text-[10px] font-semibold uppercase mb-2" style={labelStyle}>Games Played ({games.length})</div>
        {games.length === 0 ? (
          <p className="text-[12px]" style={{ ...body, color: T.ashFaint }}>
            Games show here once {dep.callsign} is checked in at the gate.
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {games.map((g) => (
              <div key={g.id} className="p-3" style={cardStyle}>
                <div className="text-[13px] font-semibold truncate" style={{ ...display, color: T.ash }}>{g.title}</div>
                <div className="text-[11px] truncate" style={{ ...mono, color: T.ashDim }}>{[g.fieldName, fmtDate(g.date)].filter(Boolean).join(" · ")}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ChildPublicProfileCard dep={dep} publicId={publicId} />

      <div className="p-4" style={cardStyle}>
        <div className="text-[13px] font-semibold mb-1" style={{ ...display, color: T.ash }}>Move to their own account</div>
        {age === null || age < ADULT_AGE ? (
          <p className="text-[12px]" style={{ ...body, color: T.ashDim }}>
            When {dep.callsign} turns 18, you can move their patches and games to their own Atlas account, so their record starts from their first game.
          </p>
        ) : pending ? (
          <>
            <p className="text-[12px] mb-3" style={{ ...body, color: T.ashDim }}>
              Link sent to <span style={{ color: T.ash }}>{pending.emailLower}</span>. It works until {new Date(pending.expiresAtMs).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}. When {dep.callsign} opens it and signs in with that email, their patches and games move to their account and this profile is locked.
            </p>
            <div className="flex gap-2">
              <button onClick={cancel} disabled={busy} className="flex-1 py-2.5 text-[12px] font-medium" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill, opacity: busy ? 0.5 : 1 }}>
                Cancel Link
              </button>
              <button onClick={() => send(pending.emailLower)} disabled={busy} className="flex-1 py-2.5 text-[12px] font-semibold" style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, opacity: busy ? 0.5 : 1 }}>
                Resend
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-[12px] mb-3" style={{ ...body, color: T.ashDim }}>
              {dep.callsign} is 18. Send them a link to claim their patches and games on their own Atlas account (a new one, or one they already have). Once they claim it, this profile is locked and can't be booked from your account.
            </p>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Their email address"
              autoComplete="off"
              className="w-full px-3 py-2.5 text-[14px] bg-transparent outline-none mb-2"
              style={{ ...body, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }}
            />
            <button onClick={() => send(email)} disabled={busy} className="w-full py-2.5 text-[13px] font-semibold" style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, opacity: busy ? 0.6 : 1 }}>
              {busy ? "Sending…" : "Send Link"}
            </button>
          </>
        )}
        {message && <p className="text-[12px] mt-2" style={{ ...body, color: T.good }}>{message}</p>}
        {error && <p className="text-[12px] mt-2" style={{ ...body, color: T.alert }}>{error}</p>}
      </div>
    </div>
  );
}

// Public Child Profiles (2026-10-27): the one toggle that turns a child
// profile into a public player profile (callsign, avatar icon, team,
// patches — never name, age, birthdate, games or the parent link). Once on,
// the parent adds the child to teams from any team page ("Who's joining?").
// Turning it off takes the child off every team; the confirm names them.
function ChildPublicProfileCard({ dep, publicId }) {
  const { T, display, body, mono } = useTheme();
  const [confirm, setConfirm] = useState(null); // null | "on" | "off"
  const [teams, setTeams] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isPublic = !!publicId;
  const name = dep.callsign || "Your child";
  // Parent consent (legal review 2026-12-13): asked before a child goes
  // public, and of parents whose child was public before it was asked.
  const consent = useChildConsent(firebaseAuth.currentUser?.uid, dep.id);
  const [consentTicked, setConsentTicked] = useState(false);
  const needsConsent = !consent.loading && !consent.given;
  const confirmConsent = async () => {
    setBusy(true); setError("");
    try {
      await giveChildConsent(dep.id);
    } catch (err) {
      console.error("setChildConsent failed:", err);
      setError(err?.message || "Couldn't save your consent. Try again.");
    }
    setBusy(false);
  };

  useEffect(() => {
    if (!publicId) {
      setTeams(null);
      return undefined;
    }
    let cancelled = false;
    fetchChildTeams(publicId)
      .then((t) => { if (!cancelled) setTeams(t); })
      .catch(() => { if (!cancelled) setTeams([]); });
    return () => { cancelled = true; };
  }, [publicId, confirm]);

  const apply = async (on) => {
    setBusy(true); setError("");
    try {
      if (on && needsConsent) await giveChildConsent(dep.id);
      await setChildProfilePublic(dep.id, on);
      setConfirm(null);
    } catch (err) {
      console.error("setChildProfilePublic failed:", err);
      setError(err?.message || "Couldn't update. Try again.");
    }
    setBusy(false);
  };

  const teamNames = (teams || []).map((t) => t.teamName).filter(Boolean);
  const listNames = (names) => (names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);
  const cardStyle = { background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd };
  const primary = { ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill };
  const secondary = { ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill };

  return (
    <div className="p-4" style={cardStyle}>
      <div className="flex items-center justify-between mb-1">
        <div className="text-[13px] font-semibold" style={{ ...display, color: T.ash }}>Public profile</div>
        <span className="text-[10px] font-semibold px-2 py-0.5" style={{ ...mono, color: isPublic ? T.inverse : T.ashDim, background: isPublic ? T.good : T.panelAlt, borderRadius: T.rPill }}>
          {isPublic ? "ON" : "OFF"}
        </span>
      </div>
      {!isPublic && confirm !== "on" && (
        <>
          <p className="text-[12px] mb-3" style={{ ...body, color: T.ashDim }}>
            {name} is private. Only you, and fields you book with, can see them. Make the profile public to add {name} to teams.
          </p>
          <button onClick={() => setConfirm("on")} className="w-full py-2.5 text-[13px] font-semibold" style={primary}>Make Public</button>
        </>
      )}
      {!isPublic && confirm === "on" && (
        <>
          <p className="text-[12px] mb-3" style={{ ...body, color: T.ashDim }}>
            {name} will appear to everyone on Atlas like any player, in player search and on team rosters: <span style={{ color: T.ash }}>callsign, avatar icon, team and patches</span>. Their name, age, birthdate, games and your link to them stay private. You'll add {name} to teams from each team's page.
          </p>
          {needsConsent && (
            <div className="mb-3"><ChildConsentBox name={name} ticked={consentTicked} onToggle={() => setConsentTicked((x) => !x)} /></div>
          )}
          <div className="flex gap-2">
            <button onClick={() => setConfirm(null)} disabled={busy} className="flex-1 py-2.5 text-[12px] font-medium" style={secondary}>Cancel</button>
            <button onClick={() => apply(true)} disabled={busy || consent.loading || (needsConsent && !consentTicked)} className="flex-1 py-2.5 text-[13px] font-semibold" style={{ ...primary, opacity: busy || consent.loading || (needsConsent && !consentTicked) ? 0.6 : 1 }}>
              {busy ? "…" : `Make ${name} Public`}
            </button>
          </div>
        </>
      )}
      {isPublic && confirm !== "off" && needsConsent && (
        <div className="mb-3 p-3" style={{ background: T.panelAlt, borderRadius: T.rCard }}>
          <p className="text-[12px] mb-2" style={{ ...body, color: T.ash }}>
            Atlas now asks parents to confirm consent for a public child profile. Confirm below to keep {name} public. If you haven't confirmed by January 1, 2027, {name}'s profile becomes private, and you can confirm and make it public again any time. Until you confirm, {name}'s card can't be shared.
          </p>
          <ChildConsentBox name={name} ticked={consentTicked} onToggle={() => setConsentTicked((x) => !x)} />
          <button onClick={confirmConsent} disabled={busy || !consentTicked} className="w-full mt-3 py-2.5 text-[13px] font-semibold" style={{ ...primary, opacity: busy || !consentTicked ? 0.6 : 1 }}>
            {busy ? "…" : "Confirm consent"}
          </button>
        </div>
      )}
      {isPublic && confirm !== "off" && (
        <>
          <p className="text-[12px] mb-1" style={{ ...body, color: T.ashDim }}>
            Everyone on Atlas can see {name}'s callsign, avatar icon, team and patches.
          </p>
          <p className="text-[12px] mb-3" style={{ ...body, color: T.ashDim }}>
            {teams === null ? "" : teamNames.length ? `On ${listNames(teamNames)}.` : "Not on any teams yet. Open a team's page and tap Join to add them."}
          </p>
          <button onClick={() => setConfirm("off")} className="w-full py-2.5 text-[12px] font-medium" style={secondary}>Make Private</button>
        </>
      )}
      {isPublic && confirm === "off" && (
        <>
          <p className="text-[12px] mb-3" style={{ ...body, color: T.ashDim }}>
            {teamNames.length
              ? `${name} will leave ${listNames(teamNames)} and disappear from player search. Their rank and roles on ${teamNames.length === 1 ? "that team" : "those teams"} are lost.`
              : `${name} will disappear from player search.`}
          </p>
          <div className="flex gap-2">
            <button onClick={() => setConfirm(null)} disabled={busy} className="flex-1 py-2.5 text-[12px] font-medium" style={secondary}>Cancel</button>
            <button onClick={() => apply(false)} disabled={busy} className="flex-1 py-2.5 text-[13px] font-semibold" style={{ ...display, background: T.alert, color: T.inverse, borderRadius: T.rPill, opacity: busy ? 0.6 : 1 }}>
              {busy ? "…" : "Make Private"}
            </button>
          </div>
        </>
      )}
      {error && <p className="text-[12px] mt-2" style={{ ...body, color: T.alert }}>{error}</p>}
    </div>
  );
}

// "Who's joining?" — opened from a team page's Join / Request to Join (or
// "Add your child") when the parent has public child profiles. One row for
// the parent (unless already on the team) and one per public child, each
// with its own action. Children follow the team's own rules: open team =
// joined now, approval team = a request officers approve as usual.
function WhosJoiningSheet({ team, profile, isMember, myJoinRequest, onJoinSelf, onRequestSelf, onCancelSelf, publicChildren, childStatus, onChildAction, onClose }) {
  const { T, display, body, mono } = useTheme();
  const approval = team.joinPolicy === "approval";
  const [busyKey, setBusyKey] = useState(null);
  const [error, setError] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(null);

  const run = async (key, fn) => {
    setBusyKey(key); setError("");
    try {
      await fn();
    } catch (err) {
      console.error("team action failed:", err);
      setError(err?.message || "Something went wrong. Try again.");
    }
    setBusyKey(null);
  };

  const pill = (label, onClick, kind, key) => (
    <button
      onClick={onClick}
      disabled={!!busyKey}
      className="px-3 py-1.5 text-[12px] font-semibold flex-shrink-0"
      style={kind === "primary"
        ? { ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, opacity: busyKey === key ? 0.6 : 1 }
        : kind === "danger"
        ? { ...display, background: T.alert, color: T.inverse, borderRadius: T.rPill, opacity: busyKey === key ? 0.6 : 1 }
        : { ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill, opacity: busyKey === key ? 0.6 : 1 }}
    >
      {busyKey === key ? "…" : label}
    </button>
  );
  const status = (text) => <span className="text-[11px]" style={{ ...mono, color: T.ashFaint }}>{text}</span>;
  const rowStyle = { borderTop: `1px solid ${T.line}` };
  const kidCanJoin = publicChildren.some((k) => (childStatus[k.publicId] || "none") === "none");

  return (
    <div className="fixed inset-0 flex items-end sm:items-center justify-center" style={{ background: "rgba(0,0,0,0.55)", zIndex: 2500 }} onClick={onClose}>
      <div className="w-full max-w-md p-5 pb-8" style={{ background: T.void, borderTopLeftRadius: 16, borderTopRightRadius: 16 }} onClick={(e) => e.stopPropagation()}>
        <div className="text-[17px] font-semibold" style={{ ...display, color: T.ash }}>Who's joining {team.name}?</div>
        {approval && <p className="text-[12px] mt-1" style={{ ...body, color: T.ashDim }}>This team approves new members. An officer reviews each request.</p>}

        <div className="mt-3">
          {!isMember && (
            <div className="py-3 flex items-center gap-3" style={rowStyle}>
              <div className="w-9 h-9 flex-shrink-0 flex items-center justify-center text-[13px] font-semibold" style={{ ...display, background: T.panelAlt, borderRadius: 999, color: T.ash }}>
                {(profile?.callsign || "Y").charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[13px] font-semibold truncate" style={{ ...display, color: T.ash }}>You</div>
                {myJoinRequest && status(myJoinRequest.approved ? "Approved, joining…" : "Request pending")}
              </div>
              {myJoinRequest
                ? (!myJoinRequest.approved && pill("Cancel", () => run("self", onCancelSelf), "secondary", "self"))
                : pill(approval ? "Request" : "Join", () => run("self", approval ? onRequestSelf : onJoinSelf), "primary", "self")}
            </div>
          )}
          {publicChildren.map((k) => {
            const st = childStatus[k.publicId] || "none";
            return (
              <div key={k.publicId} className="py-3 flex items-center gap-3" style={rowStyle}>
                <ChildAvatar id={k.avatar} url={k.avatarUrl} size={36} />
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-semibold truncate" style={{ ...display, color: T.ash }}>{k.callsign}</div>
                  {st === "member" && status("On this team")}
                  {st === "pending" && status("Request pending")}
                </div>
                {st === "none" && pill(approval ? "Request" : "Join", () => run(k.publicId, () => onChildAction(k.depId, team.id, "join")), "primary", k.publicId)}
                {st === "pending" && pill("Cancel", () => run(k.publicId, () => onChildAction(k.depId, team.id, "cancel")), "secondary", k.publicId)}
                {st === "member" && (confirmRemove === k.publicId
                  ? pill("Tap to remove", () => run(k.publicId, async () => { await onChildAction(k.depId, team.id, "leave"); setConfirmRemove(null); }), "danger", k.publicId)
                  : pill("Remove", () => setConfirmRemove(k.publicId), "secondary", k.publicId))}
              </div>
            );
          })}
        </div>

        {kidCanJoin && (
          <p className="text-[11px] mt-2" style={{ ...body, color: T.ashFaint }}>
            Adding a child puts their callsign, avatar icon and patches on {team.name}'s public roster. Their name, age and your link to them stay private.
          </p>
        )}
        {confirmRemove && (
          <p className="text-[11px] mt-2" style={{ ...body, color: T.ashFaint }}>
            Removing them drops their rank and roles on this team.
          </p>
        )}
        {error && <p className="text-[12px] mt-2" style={{ ...body, color: T.alert }}>{error}</p>}
        <button onClick={onClose} className="w-full mt-4 py-2.5 text-[13px] font-medium" style={{ ...body, border: `1px solid ${T.line}`, color: T.ash, borderRadius: T.rPill }}>Done</button>
      </div>
    </div>
  );
}

// A public child profile as other players see it: avatar icon, callsign,
// team and patches. No events, bookings or friend button.
function ChildPublicProfileScreen({ publicId, profile, onBack }) {
  // Laid out like PlayerProfileScreen's header (same avatar, callsign, team
  // line) so a public child reads as any player (Michael, 2026-10-28).
  const { T, display, body } = useTheme();
  const patches = useChildPublicPatches(publicId);
  const sorted = [...patches].sort((a, b) => (b.addedAt?.toMillis?.() || 0) - (a.addedAt?.toMillis?.() || 0));
  const callsign = profile.callsign || "Player";
  return (
    <div className="h-full overflow-y-auto pb-6" style={{ backgroundColor: T.void }}>
      <div className="desk-head px-6 pt-2 pb-4 flex items-center" style={{ borderBottom: `1px solid ${T.line}` }}>
        <button onClick={onBack} className="w-9 h-9 -ml-2 flex items-center justify-center">
          <ChevronLeft size={20} color={T.ash} />
        </button>
        <h1 className="flex-1 text-center text-[18px] font-semibold mr-9" style={{ ...display, color: T.ash }}>{callsign}</h1>
      </div>
      <div className="px-6 pt-5 flex flex-col items-center text-center">
        {profile.avatarUrl ? (
          <div className="w-20 h-20 mb-3" style={{ backgroundImage: `url("${profile.avatarUrl}")`, backgroundSize: "cover", backgroundPosition: "center", borderRadius: 999, border: `1px solid ${T.line}` }} />
        ) : (
          <div className="w-20 h-20 mb-3 flex items-center justify-center text-[24px] font-semibold" style={{ ...display, background: T.panelAlt, borderRadius: 999, color: T.ash }}>
            {callsign.charAt(0).toUpperCase()}
          </div>
        )}
        <div className="flex items-center gap-1.5 mb-1">
          <span className="text-[18px] font-semibold" style={{ ...display, color: T.ash }}>{callsign}</span>
        </div>
        {profile.teamName && <div className="text-[12px] mb-3" style={{ ...body, color: T.ashDim }}>{profile.teamName}</div>}
        {profile.avatarUrl && <div className="mb-3"><ReportPhotoButton ownerKind="child" ownerId={publicId} target="profile" /></div>}
      </div>
      <div className="px-6 pt-4">
        <Eyebrow>Patches ({sorted.length})</Eyebrow>
        {sorted.length === 0 ? (
          <p className="text-[12px]" style={{ ...body, color: T.ashFaint }}>No patches yet.</p>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {sorted.map((patch) => (
              <div key={patch.id} className="flex flex-col items-center p-2 text-center" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
                <img src={patch.imageUrl} alt={patch.name} className="w-14 h-14 mb-1" style={{ objectFit: "contain" }} />
                <div className="text-[11px] font-semibold leading-tight" style={{ ...display, color: T.ash }}>{splitPatchDisplay(patch).title}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// Loading state for a player profile (2026-11-30). Was a blank page with no
// back button; if the Firestore connection had stalled after the app sat in
// the background, players were stuck on it until they force-closed the app.
// Now it says it's loading, keeps a way back, and after a few seconds offers
// to rebuild the connection.
const PROFILE_SLOW_MS = 6000;
function ProfileLoading({ onBack }) {
  const { T, display, body } = useTheme();
  const [attempt, setAttempt] = useState(0);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    const t = setTimeout(() => setSlow(true), PROFILE_SLOW_MS);
    return () => clearTimeout(t);
  }, [attempt]);
  return (
    <div className="h-full flex flex-col" style={{ backgroundColor: T.void }}>
      <div className="px-6 pt-2 pb-4 flex items-center">
        <button onClick={onBack} className="w-9 h-9 -ml-2 flex items-center justify-center">
          <ChevronLeft size={20} color={T.ash} />
        </button>
      </div>
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <p className="text-[13px] mb-4" style={{ ...body, color: T.ashDim }}>
          {slow ? "This is taking longer than it should." : "Loading…"}
        </p>
        {slow && (
          <button
            onClick={() => { reconnectFirestore(); setAttempt((n) => n + 1); }}
            className="px-4 py-2 text-[13px] font-semibold"
            style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowSm }}
          >
            Try again
          </button>
        )}
      </div>
    </div>
  );
}

// Player ids opened from rosters and search can be an adult uid or a public
// child id; this picks the right screen.
function PlayerOrChildProfileScreen(props) {
  const { profile: childProfile, loading } = useChildPublicProfile(props.uid);
  if (loading) return <ProfileLoading onBack={props.onBack} />;
  if (childProfile) return <ChildPublicProfileScreen publicId={props.uid} profile={childProfile} onBack={props.onBack} />;
  return <PlayerProfileScreen {...props} />;
}

// Shown in the child's own account when they arrive from the hand-over email
// (?graduate=<token>, kept in localStorage so it survives sign-up and
// onboarding). Everything is checked server-side in claimChildProfile; this
// only explains what happens and handles the fixable errors (unconfirmed
// email, signed in with the wrong address).
function ClaimChildProfileModal({ token, user, onClose, onDismiss, sendVerificationEmail, syncEmailVerification, onSignOut }) {
  const { T, display, body, mono } = useTheme();
  const [phase, setPhase] = useState("intro"); // intro | working | done | error
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null); // { message, reason }
  const [note, setNote] = useState("");

  const claim = async () => {
    setPhase("working"); setNote("");
    try {
      const r = await claimChildProfile(token);
      setResult(r);
      setPhase("done");
    } catch (err) {
      console.error("claimChildProfile failed:", err);
      setError({ message: err?.message || "Couldn't claim. Try again.", reason: err?.details?.reason || null });
      setPhase("error");
    }
  };
  const resendVerify = async () => {
    try {
      await sendVerificationEmail();
      setNote(`Sent. Check ${user?.email}.`);
    } catch {
      setNote("Couldn't send. Try again in a minute.");
    }
  };
  const confirmedTryAgain = async () => {
    await syncEmailVerification().catch(() => {});
    claim();
  };
  const finalError = phase === "error" && ["used", "expired", "invalid", "own-parent", "too-young", "too-large"].includes(error?.reason);

  const primary = { ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill };
  const secondary = { ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill };
  const patchWord = (n) => `${n} ${n === 1 ? "patch" : "patches"}`;
  const gameWord = (n) => `${n} ${n === 1 ? "game" : "games"}`;

  return (
    <div className="fixed inset-0 flex items-center justify-center px-6" style={{ background: "rgba(0,0,0,0.55)", zIndex: 3100 }}>
      <div className="w-full max-w-sm p-5" style={{ background: T.void, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
        <div className="text-[11px] font-semibold mb-2" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.1em" }}>YOUR ATLAS RECORD</div>
        {phase === "intro" || phase === "working" ? (
          <>
            <div className="text-[18px] font-semibold mb-2" style={{ ...display, color: T.ash }}>Claim your patches</div>
            <p className="text-[13px] mb-4" style={{ ...body, color: T.ashDim }}>
              Your parent is moving the patches and games from your child profile to an Atlas account of your own. They'll be added to this account (<span style={{ color: T.ash }}>{user?.email}</span>). Make sure it's the one you want to keep.
            </p>
            <div className="flex gap-2">
              <button onClick={onDismiss} disabled={phase === "working"} className="flex-1 py-2.5 text-[12px] font-medium" style={secondary}>Not Now</button>
              <button onClick={claim} disabled={phase === "working"} className="flex-1 py-2.5 text-[13px] font-semibold" style={{ ...primary, opacity: phase === "working" ? 0.6 : 1 }}>
                {phase === "working" ? "Moving…" : "Claim"}
              </button>
            </div>
          </>
        ) : phase === "done" ? (
          <>
            <div className="text-[18px] font-semibold mb-2" style={{ ...display, color: T.ash }}>Welcome to your record{result?.childCallsign ? `, ${result.childCallsign}` : ""}</div>
            <p className="text-[13px] mb-4" style={{ ...body, color: T.ashDim }}>
              {result?.patchesMoved || result?.gamesMoved
                ? `${patchWord(result.patchesMoved || 0)} and ${gameWord(result.gamesMoved || 0)} moved to your account.`
                : "Everything from your child profile was already on this account."}
              {(result?.skippedPatches || result?.skippedGames) ? " Anything you already had here was kept as is." : ""}
              {result?.teamsJoined ? ` You're on ${result.teamsJoined} ${result.teamsJoined === 1 ? "team" : "teams"} now, with the same rank and roles.` : ""}
            </p>
            <button onClick={onClose} className="w-full py-2.5 text-[13px] font-semibold" style={primary}>Done</button>
          </>
        ) : (
          <>
            <div className="text-[18px] font-semibold mb-2" style={{ ...display, color: T.ash }}>
              {error?.reason === "verify" ? "Confirm your email first" : error?.reason === "wrong-email" ? "Different account needed" : "Couldn't claim"}
            </div>
            <p className="text-[13px] mb-4" style={{ ...body, color: T.ashDim }}>{error?.message}</p>
            {note && <p className="text-[12px] mb-3" style={{ ...body, color: T.ashDim }}>{note}</p>}
            {error?.reason === "verify" ? (
              <div className="flex flex-col gap-2">
                <button onClick={confirmedTryAgain} className="w-full py-2.5 text-[13px] font-semibold" style={primary}>I've Confirmed It, Try Again</button>
                <button onClick={resendVerify} className="w-full py-2.5 text-[12px] font-medium" style={secondary}>Resend Confirmation Email</button>
                <button onClick={onDismiss} className="w-full py-2 text-[12px]" style={{ ...body, color: T.ashFaint }}>Not Now</button>
              </div>
            ) : error?.reason === "wrong-email" ? (
              <div className="flex gap-2">
                <button onClick={onDismiss} className="flex-1 py-2.5 text-[12px] font-medium" style={secondary}>Not Now</button>
                <button onClick={onSignOut} className="flex-1 py-2.5 text-[13px] font-semibold" style={primary}>Sign Out</button>
              </div>
            ) : finalError ? (
              <button onClick={onClose} className="w-full py-2.5 text-[13px] font-semibold" style={primary}>Close</button>
            ) : (
              <div className="flex gap-2">
                <button onClick={onDismiss} className="flex-1 py-2.5 text-[12px] font-medium" style={secondary}>Not Now</button>
                <button onClick={claim} className="flex-1 py-2.5 text-[13px] font-semibold" style={primary}>Try Again</button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function MyAccountScreen({ profile, user, onBack, updateProfileFields, uploadAvatar, deleteAccount, deactivateAccount }) {
  const cardBeta = useCardBeta(user?.uid);
  const { T, display, body, mono } = useTheme();
  const initial = (profile?.callsign || user?.email || "?").charAt(0).toUpperCase();
  const fileInputRef = useRef(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState("");
  const [cropFile, setCropFile] = useState(null); // picked photo waiting in the crop tool

  const [callsign, setCallsign] = useState(profile?.callsign || "");
  const [firstName, setFirstName] = useState(profile?.firstName || "");
  const [lastName, setLastName] = useState(profile?.lastName || "");
  const [phone, setPhone] = useState(profile?.phone || "");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState(false);

  const [showDelete, setShowDelete] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  // Deactivate / Delete my account (legal review 2026-12-13, Privacy 5).
  const [showDeactivate, setShowDeactivate] = useState(false);
  const [deactivating, setDeactivating] = useState(false);
  const [deactivateError, setDeactivateError] = useState("");
  const usesPassword = !!user?.providerData?.some((p) => p.providerId === "password");

  const handleAvatarPick = () => fileInputRef.current?.click();
  const handleFileSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setAvatarError("Please choose an image file.");
      return;
    }
    setAvatarError("");
    // 2026-11-08: the crop tool comes first (reposition the round photo and
    // the trading-card framing), then it uploads at up to 1,200px.
    setCropFile(file);
  };
  const handleCropSave = async (result) => {
    setAvatarUploading(true);
    try {
      await uploadAvatar(result);
    } catch (err) {
      setAvatarError(err.message || "Upload failed — try again.");
    } finally {
      setCropFile(null);
      setAvatarUploading(false);
    }
  };

  const handleSave = async () => {
    if (!callsign.trim()) {
      setSaveError("Callsign can't be empty.");
      return;
    }
    // Optional, but if given it has to be a full 10-digit number with area
    // code — a field owner can't call back a 7-digit number.
    const cleanPhone = phone.trim() ? normalizeUSPhone(phone) : "";
    if (cleanPhone === null) {
      setSaveError("Enter a 10-digit phone number including the area code, like (517) 555-0123.");
      return;
    }
    setSaving(true);
    setSaveError("");
    setSaveSuccess(false);
    try {
      await updateProfileFields({
        callsign: callsign.trim(),
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: cleanPhone,
      });
      setPhone(cleanPhone);
      setSaveSuccess(true);
    } catch (err) {
      console.error("My Account save failed:", err);
      setSaveError(`Couldn't save: ${err.code || err.message || "unknown error"}`);
    } finally {
      setSaving(false);
    }
  };

  const friendlyDeleteError = (err) => {
    const code = err?.code;
    if (code === "auth/invalid-credential" || code === "auth/wrong-password") return "Password is incorrect.";
    if (code === "auth/too-many-requests") return "Too many attempts. Wait a bit and try again.";
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return "Google sign-in was closed. Try again to confirm.";
    // The server's own messages (sign in again; owner accounts) are written for players.
    if (code === "functions/failed-precondition" && err.message) return err.message;
    return "Something went wrong. Try again.";
  };

  const handleDeactivate = async () => {
    setDeactivating(true);
    setDeactivateError("");
    try {
      await deactivateAccount();
    } catch (err) {
      console.error("deactivate failed:", err);
      setDeactivateError("Something went wrong. Try again.");
      setDeactivating(false);
    }
  };

  const handleDelete = async () => {
    if (usesPassword && !deletePassword) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteAccount(deletePassword);
      // onAuthStateChanged picks up the sign-out automatically once the
      // account is actually gone — no manual navigation needed here.
    } catch (err) {
      setDeleteError(friendlyDeleteError(err));
      setDeleting(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto pb-24" style={{ backgroundColor: T.void }}>
      <div className="desk-head px-6 pt-2 pb-4 flex items-center" style={{ borderBottom: `1px solid ${T.line}` }}>
        <button onClick={onBack} className="w-9 h-9 -ml-2 flex items-center justify-center">
          <ChevronLeft size={20} color={T.ash} />
        </button>
        <h1 className="flex-1 text-center text-[18px] font-semibold mr-9" style={{ ...display, color: T.ash }}>My Account</h1>
      </div>

      <div className="px-6 pt-6 flex flex-col items-center">
        <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileSelected} className="hidden" />
        {cropFile && <PhotoCropper file={cropFile} onCancel={() => setCropFile(null)} onSave={handleCropSave} />}
        <button onClick={handleAvatarPick} className="relative w-20 h-20 mb-2" disabled={avatarUploading}>
          {profile?.avatarUrl ? (
            <div className="w-20 h-20" style={{ backgroundImage: `url("${profile.avatarUrl}")`, backgroundSize: "cover", backgroundPosition: "center", borderRadius: 40 }} />
          ) : (
            <div className="w-20 h-20 flex items-center justify-center text-[26px] font-semibold" style={{ ...display, background: T.panelAlt, borderRadius: 40, color: T.ash }}>
              {initial}
            </div>
          )}
          <div className="absolute -bottom-1 -right-1 w-7 h-7 flex items-center justify-center" style={{ background: T.cta, borderRadius: 14, border: `2px solid ${T.void}` }}>
            {avatarUploading ? (
              <span className="text-[9px]" style={{ ...mono, color: T.inverse }}>…</span>
            ) : (
              <Camera size={13} color={T.inverse} strokeWidth={2.5} />
            )}
          </div>
        </button>
        <button onClick={handleAvatarPick} className="text-[13px] font-medium mb-1" style={{ ...body, color: T.accent }}>
          Change Profile Photo
        </button>
        {avatarError && <p className="text-[11px] mb-2" style={{ ...body, color: T.alert }}>{avatarError}</p>}
      </div>

      <div className="px-6 pt-4 flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:items-start">
        {[
          { label: "Callsign / Username", value: callsign, setter: setCallsign },
          { label: "First Name", value: firstName, setter: setFirstName },
          { label: "Last Name", value: lastName, setter: setLastName },
        ].map((f) => (
          <div key={f.label}>
            <label className="text-[10px] font-semibold uppercase block mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>{f.label}</label>
            <input
              value={f.value}
              onChange={(e) => f.setter(e.target.value)}
              className="w-full px-3 py-2.5 text-[14px] bg-transparent outline-none"
              style={{ ...body, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }}
            />
          </div>
        ))}

        <div>
          <label className="text-[10px] font-semibold uppercase block mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Email</label>
          <div className="w-full px-3 py-2.5 text-[14px]" style={{ ...body, background: T.panelAlt, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ashDim }}>
            {user?.email}
          </div>
        </div>

        <div>
          <label className="text-[10px] font-semibold uppercase block mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Phone Number</label>
          <input
            value={phone}
            onChange={(e) => setPhone(formatPhoneInput(e.target.value))}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder="(555) 000-0000"
            className="w-full px-3 py-2.5 text-[14px] bg-transparent outline-none"
            style={{ ...body, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }}
          />
        </div>

        {saveError && <p className="text-[12px]" style={{ ...body, color: T.alert }}>{saveError}</p>}
        {saveSuccess && <p className="text-[12px]" style={{ ...body, color: T.good }}>Saved.</p>}

        <button
          onClick={handleSave}
          disabled={saving}
          className="w-full py-3 font-semibold text-[14px] mt-1"
          style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd, opacity: saving ? 0.6 : 1 }}
        >
          {saving ? "Saving…" : "Save Changes"}
        </button>

        <div className="mt-4 flex flex-col gap-2">
          {!showDeactivate ? (
            <button onClick={() => { setShowDeactivate(true); setShowDelete(false); }} className="w-full text-center text-[13px] font-medium py-2" style={{ ...body, color: T.ashDim }}>
              Deactivate my account
            </button>
          ) : (
            <div className="p-4" style={{ background: T.panel, border: `1px solid ${T.line}`, borderRadius: 6 }}>
              <div className="text-[13px] font-semibold mb-1" style={{ ...display, color: T.ash }}>Deactivate your account?</div>
              <p className="text-[12px] mb-3" style={{ ...body, color: T.ashDim }}>
                Your profile is hidden from other players, your child profiles are made private, and you're signed out. Your information is kept for 12 months: sign in again any time to come back. If you don't sign in within 12 months, your account is deleted permanently.
              </p>
              {deactivateError && <p className="text-[11px] mb-2" style={{ ...body, color: T.alert }}>{deactivateError}</p>}
              <div className="flex gap-2">
                <button
                  onClick={() => { setShowDeactivate(false); setDeactivateError(""); }}
                  className="flex-1 py-2.5 text-[12px] font-medium"
                  style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeactivate}
                  disabled={deactivating}
                  className="flex-1 py-2.5 text-[12px] font-semibold"
                  style={{ ...display, background: T.ash, color: T.void, borderRadius: T.rPill, boxShadow: T.shadowSm, opacity: deactivating ? 0.5 : 1 }}
                >
                  {deactivating ? "Deactivating…" : "Deactivate"}
                </button>
              </div>
            </div>
          )}
          {!showDelete ? (
            <button onClick={() => { setShowDelete(true); setShowDeactivate(false); }} className="w-full text-center text-[13px] font-medium py-2" style={{ ...body, color: T.alert }}>
              Delete my account
            </button>
          ) : (
            <div className="p-4" style={{ background: "rgba(188,51,39,0.08)", border: `1px solid ${T.alert}`, borderRadius: 6 }}>
              <div className="text-[13px] font-semibold mb-1" style={{ ...display, color: T.ash }}>Delete your account?</div>
              <p className="text-[12px] mb-3" style={{ ...body, color: T.ashDim }}>
                This permanently deletes your account, your child profiles, your friends and team memberships, your cards and your photos. Unused vouchers are lost. This can't be undone. Atlas keeps booking and payment records and signed waivers, as the Privacy Policy explains.{" "}
                {usesPassword ? "Enter your password to confirm." : "You'll be asked to confirm it's you."}
              </p>
              {usesPassword && (
                <input
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  type="password"
                  autoComplete="current-password"
                  placeholder="Current password"
                  className="w-full px-3 py-2.5 text-[14px] bg-transparent outline-none mb-3"
                  style={{ ...body, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }}
                />
              )}
              {deleteError && <p className="text-[11px] mb-2" style={{ ...body, color: T.alert }}>{deleteError}</p>}
              <div className="flex gap-2">
                <button
                  onClick={() => { setShowDelete(false); setDeletePassword(""); setDeleteError(""); }}
                  className="flex-1 py-2.5 text-[12px] font-medium"
                  style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}
                >
                  Cancel
                </button>
                <button
                  onClick={handleDelete}
                  disabled={(usesPassword && !deletePassword) || deleting}
                  className="flex-1 py-2.5 text-[12px] font-semibold"
                  style={{ ...display, background: T.alert, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowSm, opacity: (usesPassword && !deletePassword) || deleting ? 0.5 : 1 }}
                >
                  {deleting ? "Deleting…" : "Permanently Delete"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// "Send Feedback" on the Profile page (2026-10-25). Title + message go to the
// submitPlayerFeedback Cloud Function, which emails them to Michael as plain
// text (Reply-To = the player) and keeps a copy in playerFeedback.
const FEEDBACK_MAX_TITLE = 120;
const FEEDBACK_MAX_MESSAGE = 5000;
function FeedbackPanel() {
  const { T, display, body } = useTheme();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const toggle = () => {
    setOpen(!open);
    setError("");
    setSent(false);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) {
      setError("Add a title and a message.");
      return;
    }
    setSending(true);
    setError("");
    try {
      await httpsCallable(firebaseFunctions, "submitPlayerFeedback")({ title: title.trim(), message: message.trim() });
      setTitle("");
      setMessage("");
      setSent(true);
    } catch (err) {
      setError(err?.code === "functions/resource-exhausted" || err?.code === "functions/invalid-argument"
        ? err.message
        : "Couldn't send that — try again in a moment.");
    } finally {
      setSending(false);
    }
  };

  const fieldStyle = { ...body, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash };

  return (
    <>
      <button
        onClick={toggle}
        className="w-full flex items-center justify-between py-3 px-4 mb-6"
        style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}
      >
        <span className="text-[14px] font-medium" style={{ ...body, color: T.ash }}>Send Feedback</span>
        <ChevronRight size={15} color={T.ashFaint} style={{ transform: open ? "rotate(90deg)" : "none" }} />
      </button>

      {open && (
        sent ? (
          <div className="mb-6 -mt-4 p-4 text-center" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <p className="text-[13px] mb-3" style={{ ...body, color: T.good }}>Thanks — your feedback went straight to Michael.</p>
            <button onClick={() => setSent(false)} className="text-[12px] font-medium" style={{ ...body, color: T.accent }}>Send more</button>
          </div>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-2.5 mb-6 -mt-4">
            <input
              value={title}
              onChange={(e) => { setTitle(e.target.value); setError(""); }}
              maxLength={FEEDBACK_MAX_TITLE}
              placeholder="Title"
              className="px-4 py-3 text-[14px] bg-transparent outline-none"
              style={fieldStyle}
            />
            <textarea
              value={message}
              onChange={(e) => { setMessage(e.target.value); setError(""); }}
              maxLength={FEEDBACK_MAX_MESSAGE}
              placeholder="What's on your mind? Bugs, ideas, anything."
              rows={5}
              className="px-4 py-3 text-[14px] bg-transparent outline-none"
              style={{ ...fieldStyle, resize: "vertical" }}
            />
            {error && <p className="text-[12px]" style={{ ...body, color: T.alert }}>{error}</p>}
            <button
              type="submit"
              disabled={sending}
              className="w-full py-3 font-semibold text-[13px]"
              style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd, opacity: sending ? 0.6 : 1 }}
            >
              {sending ? "Sending…" : "Send Feedback"}
            </button>
          </form>
        )
      )}
    </>
  );
}

// Profile redesign (2026-11-09). The page had turned into one long menu
// mixing collectibles, tools and account settings. Profile is now the
// player's identity + collection; account, preferences and support moved to
// SettingsScreen (gear in the header), and the referral QR moved into
// InviteSheet so it no longer takes the second-biggest block on the page.
function ProfileScreen({ profile, user, onNavigate, onOpenSettings, onOpenChildProfiles, dependents = [], onOpenPatches, onOpenActiveAchievements, achievementRows = [], onOpenYearInReview, onOpenSecretPatchQR, onOpenScanRedeem, onOpenMyCard, onOpenMiniGames, uploadAvatar, favorites, events, patches, vouchers, myBookings = [], onOpenAccount, onOpenEvent, onOpenPastEvents }) {
  const { T, display, body, mono } = useTheme();
  const isDesktop = useIsDesktop();
  const initial = (profile?.callsign || user?.email || "?").charAt(0).toUpperCase();
  const fileInputRef = useRef(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState("");
  const [cropFile, setCropFile] = useState(null); // picked photo waiting in the crop tool
  // Team Bookings: an unused voucher from a ticket bought for others can be
  // given, whole, to another player.
  const [givingVoucher, setGivingVoucher] = useState(null);
  const [showInvite, setShowInvite] = useState(false);

  const referralUrl = user ? `${window.location.origin}${import.meta.env.BASE_URL}?ref=${user.uid}` : "";
  // Trading cards (beta): nudge for a sharper photo if the card would use an
  // old low-res one; rank chip + Card & Deck tile only for beta accounts.
  const cardBeta = useCardBeta(user?.uid);
  const { card: myCard } = useCardOwner("adult", cardBeta ? user?.uid : null);
  const deckCount = useDeckCount(cardBeta ? user?.uid : null);
  const rank = cardBeta && myCard && TIER_STYLE[myCard.tier] ? { ...TIER_STYLE[myCard.tier], ...(myCard.rankLabel ? { label: myCard.rankLabel } : {}) } : null;
  const isOwner = user?.uid === ATLAS_OWNER_UID;
  // Year in Review only shows in season — the same Dec 26 - Jan 31 window as
  // the Home banner. Michael's own account always sees it, to troubleshoot.
  // Only for players with a checked-in event this review year.
  const showYearInReview = (isReviewWindow() || isOwner) && hasYearInReview(myBookings);

  // "Past Events" = distinct events the player actually checked in to, per
  // Michael — not favorites, and not booked-but-missed games. Same rule as
  // the Schedule screen's Past tab.
  const pastEventsCount = new Set(
    (myBookings || []).filter((b) => b.checkedIn && isPlayedBooking(b)).map((b) => b.eventId)
  ).size;

  // Achievements tile: how many are in progress, and how close the nearest
  // one is (the bar), from the same rows the Active Achievements screen uses.
  const inProgress = achievementRows.length;
  const closestRatio = achievementRows.reduce(
    (m, r) => Math.max(m, ...(r.paths || []).map((p) => (p.target > 0 ? p.current / p.target : 0))),
    0
  );

  const patchCount = patches?.length || 0;
  const shownPatches = (patches || []).slice(0, 4);
  const extraPatches = Math.max(0, patchCount - shownPatches.length);

  const handleAvatarPick = () => fileInputRef.current?.click();

  const handleFileSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // let picking the same file again still fire onChange
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setAvatarError("Please choose an image file.");
      return;
    }
    setAvatarError("");
    // 2026-11-08: the crop tool comes first (reposition the round photo and
    // the trading-card framing), then it uploads at up to 1,200px.
    setCropFile(file);
  };
  const handleCropSave = async (result) => {
    setAvatarUploading(true);
    try {
      await uploadAvatar(result);
    } catch (err) {
      setAvatarError(err.message || "Upload failed — try again.");
    } finally {
      setCropFile(null);
      setAvatarUploading(false);
    }
  };

  const cardStyle = { background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd };
  const iconBtnStyle = { background: T.panel, borderRadius: T.rPill, boxShadow: T.shadowSm };
  const rankName = rank ? myCard?.rankName || rank.label.charAt(0) + rank.label.slice(1).toLowerCase() : null;
  const cardSubtitle = [rankName && `${rankName} rank`, deckCount != null && `${deckCount} in deck`].filter(Boolean).join(" · ") || "Your trading card";

  const pCardPrompt = (
    <>
        {cardBeta && myCard && !myCard.hiRes && <CardPhotoPrompt onUpload={handleAvatarPick} />}
    </>
  );
  const pVerify = (
    <>
        {profile && profile.verified !== true && (
          <button onClick={() => onOpenSettings(true)} className="w-full flex items-center gap-3 px-3.5 py-3 mb-4 text-left" style={{ background: T.tint, borderRadius: T.rCard }}>
            <BadgeCheck size={20} color={T.accent} className="flex-shrink-0" />
            <span className="flex-1 text-[13px] leading-snug" style={{ ...body, color: T.ash }}>Verify your email to get the badge next to your callsign.</span>
            <span className="text-[13px] font-semibold" style={{ ...display, color: T.accent }}>Verify</span>
          </button>
        )}
    </>
  );
  const pIdentity = (
    <>
        {/* Identity */}
        <div className="p-5 mb-2" style={{ background: T.heroBg, border: T.heroBorder, borderRadius: T.rHero, boxShadow: T.shadowLg }}>
          <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileSelected} className="hidden" />
          {cropFile && <PhotoCropper file={cropFile} onCancel={() => setCropFile(null)} onSave={handleCropSave} />}
          <div className="flex items-center gap-4">
            <button onClick={handleAvatarPick} aria-label="Change profile photo" className="relative flex-shrink-0" style={{ width: 76, height: 76 }} disabled={avatarUploading}>
              {profile?.avatarUrl ? (
                <div
                  style={{ width: 76, height: 76, backgroundImage: `url("${profile.avatarUrl}")`, backgroundSize: "cover", backgroundPosition: "center", borderRadius: 14 }}
                />
              ) : (
                <div
                  className="flex items-center justify-center text-[28px] font-semibold"
                  style={{ ...display, width: 76, height: 76, background: T.panelAlt, borderRadius: 14, color: T.ash }}
                >
                  {initial}
                </div>
              )}
              <div
                className="absolute -bottom-1 -right-1 w-6 h-6 flex items-center justify-center"
                style={{ background: T.cta, borderRadius: 8, border: `2px solid ${T.panel}` }}
              >
                {avatarUploading ? (
                  <span className="text-[8px]" style={{ ...mono, color: T.inverse }}>…</span>
                ) : (
                  <Camera size={11} color={T.inverse} strokeWidth={2.5} />
                )}
              </div>
            </button>
            <div className="min-w-0 flex flex-col gap-1.5">
              <span className="text-[22px] font-bold inline-flex items-center gap-1.5 min-w-0" style={{ ...display, color: T.ash, letterSpacing: "-0.01em" }}>
                <span className="truncate">{profile?.callsign || "Loading…"}</span>
                {profile?.verified && <BadgeCheck size={18} color={T.inverse} fill={T.accent} className="flex-shrink-0" />}
                {profile?.featuredPatch && (
                  <img
                    src={profile.featuredPatch.imageUrl}
                    alt={`${profile.featuredPatch.name} patch`}
                    className="w-6 h-6 flex-shrink-0"
                    style={{ objectFit: "contain" }}
                  />
                )}
              </span>
              {(rank || profile?.teamName) && (
                <div className="flex flex-wrap gap-1.5">
                  {rank && (
                    <span className="text-[10px] font-semibold px-2 py-1" style={{ ...mono, letterSpacing: "0.06em", background: `linear-gradient(135deg, ${rank.c[0]}, ${rank.c[1]})`, color: rank.ink, borderRadius: T.rPill }}>
                      {rank.label}
                    </span>
                  )}
                  {profile?.teamName && (
                    <span className="text-[10px] font-semibold px-2 py-1 truncate" style={{ ...mono, letterSpacing: "0.04em", border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill, maxWidth: 180 }}>
                      {profile.teamName}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
          <div className="grid grid-cols-3 mt-4 pt-3.5" style={{ borderTop: `1px solid ${T.line}` }}>
            <div className="text-center">
              <div className="text-[20px] font-semibold" style={{ ...display, color: T.ash }}>{pastEventsCount}</div>
              <div className="text-[11px]" style={{ ...body, color: T.ashDim }}>Past Events</div>
            </div>
            <button onClick={onOpenPatches} className="text-center" style={{ borderLeft: `1px solid ${T.line}`, borderRight: `1px solid ${T.line}` }}>
              <div className="text-[20px] font-semibold" style={{ ...display, color: T.ash }}>{patchCount}</div>
              <div className="text-[11px]" style={{ ...body, color: T.ashDim }}>Patches</div>
            </button>
            <div className="text-center">
              <div className="text-[20px] font-semibold" style={{ ...display, color: T.ash }}>
                {profile?.createdAt?.toDate ? profile.createdAt.toDate().getFullYear() : "—"}
              </div>
              <div className="text-[11px]" style={{ ...body, color: T.ashDim }}>Member Since</div>
            </div>
          </div>
        </div>
    </>
  );
  const pAvatarError = (
    <>
        {avatarError && <p className="text-[11px] mb-2" style={{ ...body, color: T.alert }}>{avatarError}</p>}
    </>
  );
  const pInvite = (
    <>
        {/* Invite: one CTA; the QR lives in the sheet */}
        <button
          onClick={() => setShowInvite(true)}
          className="w-full flex items-center gap-3 px-4 py-3.5 mb-5 text-left transition-transform duration-100 active:scale-[0.98]"
          style={{ background: T.cta, borderRadius: T.rCard, boxShadow: T.shadowMd }}
        >
          <span className="w-10 h-10 flex items-center justify-center flex-shrink-0" style={{ background: "rgba(255,255,255,0.14)", borderRadius: 12 }}>
            <UserPlus size={19} color={T.inverse} />
          </span>
          <span className="flex-1 flex flex-col">
            <span className="text-[15px] font-semibold" style={{ ...display, color: T.inverse }}>Invite friends to Atlas</span>
            <span className="text-[12px]" style={{ ...body, color: T.inverse, opacity: 0.8 }}>Show your QR or copy your link</span>
          </span>
          <ChevronRight size={17} color={T.inverse} />
        </button>
    </>
  );
  const pCollLabel = (
    <>
        {/* Collection */}
        <Eyebrow>Collection</Eyebrow>
    </>
  );
  const pCollection = (
    <>
        <div className="flex flex-col gap-2.5 mb-5">
          <button onClick={onOpenPatches} className="w-full p-4 text-left transition-transform duration-100 active:scale-[0.98]" style={cardStyle}>
            <div className="flex items-center justify-between mb-3">
              <span className="text-[16px] font-semibold" style={{ ...display, color: T.ash }}>Patches</span>
              <span className="inline-flex items-center gap-0.5 text-[12px] font-semibold" style={{ ...display, color: T.accent }}>
                {patchCount > 0 ? `All ${patchCount}` : "View"}
                <ChevronRight size={14} color={T.accent} />
              </span>
            </div>
            {shownPatches.length > 0 ? (
              <div className="flex items-center gap-2.5">
                {shownPatches.map((p, i) => (
                  <img key={p.id || i} src={p.imageUrl} alt={p.name ? `${p.name} patch` : "Patch"} style={{ width: 52, height: 52, objectFit: "contain" }} />
                ))}
                {extraPatches > 0 && (
                  <span className="flex items-center justify-center text-[12px] font-semibold" style={{ ...mono, width: 52, height: 52, background: T.panelAlt, color: T.ashDim, borderRadius: 999 }}>
                    +{extraPatches}
                  </span>
                )}
              </div>
            ) : (
              <p className="text-[12px]" style={{ ...body, color: T.ashDim }}>No patches yet. Check in at a game to earn your first.</p>
            )}
          </button>

          <div className={`grid gap-2.5 ${showYearInReview ? "grid-cols-2" : "grid-cols-1"}`}>
            <button onClick={onOpenActiveAchievements} className="p-4 text-left flex flex-col gap-2.5 transition-transform duration-100 active:scale-[0.97]" style={cardStyle}>
              <span className="w-9 h-9 flex items-center justify-center" style={{ background: T.tintGood, borderRadius: 10 }}>
                <Target size={18} color={T.good} />
              </span>
              <span className="text-[15px] font-semibold" style={{ ...display, color: T.ash }}>Achievements</span>
              <span className="text-[12px]" style={{ ...body, color: T.ashDim }}>{inProgress > 0 ? `${inProgress} in progress` : "Nothing in progress"}</span>
              {inProgress > 0 && (
                <span className="block h-1.5 w-full overflow-hidden" style={{ background: T.panelAlt, borderRadius: T.rPill }}>
                  <span className="block h-1.5" style={{ width: `${Math.round(Math.min(1, closestRatio) * 100)}%`, background: T.good, borderRadius: T.rPill }} />
                </span>
              )}
            </button>
            {showYearInReview && (
              <button onClick={onOpenYearInReview} className="p-4 text-left flex flex-col gap-2.5 transition-transform duration-100 active:scale-[0.97]" style={cardStyle}>
                <span className="w-9 h-9 flex items-center justify-center" style={{ background: T.tint, borderRadius: 10 }}>
                  <CalendarDays size={18} color={T.accent} />
                </span>
                <span className="text-[15px] font-semibold" style={{ ...display, color: T.ash }}>Year in Review</span>
                <span className="text-[12px]" style={{ ...body, color: T.ashDim }}>Your {reviewYear()} recap</span>
              </button>
            )}
          </div>

          {cardBeta && (
            <button onClick={onOpenMyCard} className="w-full flex items-center gap-3.5 px-4 py-3.5 text-left transition-transform duration-100 active:scale-[0.98]" style={cardStyle}>
              {myCard?.photoUrl ? (
                <div className="flex-shrink-0" style={{ width: 44, height: 60, backgroundImage: `url("${myCard.photoUrl}")`, backgroundSize: "cover", backgroundPosition: "center", borderRadius: 6 }} />
              ) : (
                <div className="flex-shrink-0 flex items-center justify-center text-[8px] font-semibold" style={{ ...mono, width: 44, height: 60, background: T.cta, color: T.inverse, borderRadius: 6, letterSpacing: "0.08em" }}>CARD</div>
              )}
              <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                <span className="text-[15px] font-semibold" style={{ ...display, color: T.ash }}>My Card &amp; Deck</span>
                <span className="text-[12px] truncate" style={{ ...body, color: T.ashDim }}>{cardSubtitle}</span>
              </span>
              <ChevronRight size={16} color={T.ashFaint} />
            </button>
          )}

          <MiniGamesTile best={gameProgress(user?.uid, profile).best} onOpen={onOpenMiniGames} style={cardStyle} />
        </div>
    </>
  );
  const pWallet = (
    <>
        {vouchers && vouchers.length > 0 && (
          <>
            <Eyebrow>Wallet</Eyebrow>
            <div className="mb-5 divide-y" style={cardStyle}>
              {vouchers.map((v) => {
                // No sweep job flips status to "expired" in Firestore —
                // this is purely a time comparison for display. The real
                // enforcement (rejecting an expired voucher at
                // redemption) happens server-side in bookEventWithVoucher.
                const isExpired = v.expiresAt && v.expiresAt.toDate() < new Date();
                return (
                <div key={v.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Ticket size={16} color={isExpired ? T.ashFaint : T.good} className="flex-shrink-0" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <div className="text-[13px] font-medium truncate" style={{ ...body, color: T.ash }}>{v.fieldName || "Unknown field"}</div>
                        <ClaimedBadge fieldId={v.fieldId} size={12} />
                        {isExpired && (
                          <span className="text-[9px] font-semibold px-1.5 py-0.5" style={{ ...mono, color: T.ashFaint, border: `1px solid ${T.line}`, borderRadius: T.rPill }}>
                            EXPIRED
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] truncate" style={{ ...body, color: T.ashFaint }}>
                        {v.givenByCallsign ? `Gift from ${v.givenByCallsign}` : v.source === "teamTicket" ? `Unused ticket, "${v.sourceEventTitle || "an event"}"` : v.kind === "freeEntry" && !v.sourceEventId ? "Gift from the field" : `From "${v.sourceEventTitle || "a canceled event"}"`}
                        {v.expiresAt?.toDate ? ` · ${isExpired ? "expired" : "expires"} ${v.expiresAt.toDate().toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}` : ""}
                      </div>
                    </div>
                  </div>
                  <div className="flex-shrink-0 text-right">
                    <div className="text-[14px] font-semibold" style={{ ...mono, color: isExpired ? T.ashFaint : T.good }}>
                      {v.kind === "freeEntry" ? "FREE ENTRY" : v.amountCents % 100 === 0 ? `$${v.amountCents / 100}` : `$${(v.amountCents / 100).toFixed(2)}`}
                    </div>
                    {canGiveVoucher(v) && (
                      <button onClick={() => setGivingVoucher(v)} className="text-[11px] font-semibold" style={{ ...display, color: T.accent }}>Give</button>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
            {givingVoucher && <GiveVoucherSheet voucher={givingVoucher} onClose={() => setGivingVoucher(null)} />}
          </>
        )}
    </>
  );
  const pFamilyLabel = (
    <>
        <Eyebrow>Family</Eyebrow>
    </>
  );
  const pFamily = (
    <>
        <button onClick={onOpenChildProfiles} className="w-full flex items-center gap-3 px-4 py-3.5 mb-5 text-left transition-transform duration-100 active:scale-[0.98]" style={cardStyle}>
          {dependents.length > 0 ? (
            <span className="flex flex-shrink-0">
              {dependents.slice(0, 3).map((d, i) => (
                <span
                  key={d.id || i}
                  className="w-8 h-8 flex items-center justify-center text-[13px] font-semibold"
                  style={{ ...display, marginLeft: i ? -8 : 0, background: i % 2 ? T.tint : T.panelAlt, color: T.ash, borderRadius: 999, border: `2px solid ${T.panel}` }}
                >
                  {(d.callsign || d.fullName || "?").charAt(0).toUpperCase()}
                </span>
              ))}
            </span>
          ) : (
            <span className="w-8 h-8 flex items-center justify-center flex-shrink-0" style={{ background: T.tint, borderRadius: 999 }}>
              <Users size={16} color={T.accent} />
            </span>
          )}
          <span className="flex-1 min-w-0 flex flex-col gap-0.5">
            <span className="text-[15px] font-semibold" style={{ ...display, color: T.ash }}>Child Profiles</span>
            <span className="text-[12px]" style={{ ...body, color: T.ashDim }}>
              {dependents.length > 0 ? `${dependents.length} ${dependents.length === 1 ? "profile" : "profiles"}` : "Add your kids to book and track their patches"}
            </span>
          </span>
          <ChevronRight size={16} color={T.ashFaint} />
        </button>
    </>
  );
  const pSecret = (
    <>
        {isOwner && (
          <button onClick={onOpenSecretPatchQR} className="w-full flex items-center justify-center gap-2 py-3 mb-5 text-[13px] font-medium" style={{ ...body, color: T.ashDim, border: `1px dashed ${T.line}`, borderRadius: T.rCard }}>
            <Shield size={15} color={T.ashDim} /> Secret Agent QR
          </button>
        )}
    </>
  );
  // ── Desktop only (2026-12-27): the same data as the phone tiles below,
  // opened up to fill the width. ──
  const deskPastEvents = isDesktop ? [...new Map((myBookings || [])
    .filter((b) => b.checkedIn && isPlayedBooking(b))
    .map((b) => events.find((e) => e.id === b.eventId))
    .filter((e) => e && (e.endDate || e.date) < localDateStr())
    .map((e) => [e.id, e])).values()].sort((x, y) => y.date.localeCompare(x.date)) : [];
  const deskCardHead = (title, action, onClick) => (
    <div className="flex items-center justify-between mb-3">
      <span className="text-[16px] font-semibold" style={{ ...display, color: T.ash }}>{title}</span>
      {action && <button onClick={onClick} className="inline-flex items-center gap-0.5 text-[13px] font-semibold" style={{ ...display, color: T.accent }}>{action}<ChevronRight size={14} color={T.accent} /></button>}
    </div>
  );
  const deskPatches = (
    <div className="p-5 mb-5" style={cardStyle}>
      {deskCardHead("Patches", patchCount > 0 ? `All ${patchCount}` : "View", onOpenPatches)}
      {patchCount > 0 ? (
        <button onClick={onOpenPatches} aria-label="Open your patches" className="w-full grid gap-4 text-center overflow-hidden" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(104px, 1fr))", gridTemplateRows: "auto auto", gridAutoRows: 0, rowGap: 14 }}>
          {(patches || []).slice(0, 20).map((p, i) => (
            <span key={p.id || i} className="min-w-0 flex flex-col items-center gap-1.5 overflow-hidden">
              <img src={p.imageUrl} alt="" style={{ width: 88, height: 88, objectFit: "contain" }} />
              <span className="text-[12px] w-full truncate" style={{ ...body, color: T.ashDim }}>{splitPatchDisplay(p).title}</span>
            </span>
          ))}
        </button>
      ) : (
        <p className="text-[12px]" style={{ ...body, color: T.ashDim }}>No patches yet. Check in at a game to earn your first.</p>
      )}
    </div>
  );
  const deskAchievements = (
    <div className="p-5 mb-5" style={cardStyle}>
      {deskCardHead("Achievements", inProgress > 0 ? `All ${inProgress}` : null, onOpenActiveAchievements)}
      {inProgress === 0 ? (
        <p className="text-[12px]" style={{ ...body, color: T.ashDim }}>Nothing in progress. Check in to games to start working toward new patches.</p>
      ) : (
        <div className="flex flex-col gap-4">
          {[...achievementRows]
            .map((r) => ({ patch: r.patch, best: (r.paths || []).filter((x) => x.target > 0).sort((x, y) => y.current / y.target - x.current / x.target)[0] }))
            .filter((r) => r.best)
            .sort((x, y) => y.best.current / y.best.target - x.best.current / x.best.target)
            .slice(0, 6)
            .map(({ patch, best }) => (
              <div key={patch.grantDocId || patch.id || patch.name}>
                <div className="flex justify-between gap-3 mb-1.5">
                  <span className="text-[13px] font-medium truncate" style={{ ...body, color: T.ash }}>{patch.name}</span>
                  <span className="text-[12px] flex-shrink-0" style={{ ...mono, color: T.ashDim }}>{best.current} / {best.target}</span>
                </div>
                <span className="block h-1.5 w-full overflow-hidden" style={{ background: T.panelAlt, borderRadius: T.rPill }}>
                  <span className="block h-1.5" style={{ width: `${Math.round(Math.min(1, best.current / best.target) * 100)}%`, background: T.good, borderRadius: T.rPill }} />
                </span>
              </div>
            ))}
        </div>
      )}
    </div>
  );
  const deskTiles = (
    <>
      {showYearInReview && (
        <button onClick={onOpenYearInReview} className="w-full p-5 mb-5 text-left" style={{ background: "linear-gradient(135deg, #1554B8, #0B2E5C)", borderRadius: T.rCard, boxShadow: T.shadowMd }}>
          <span className="block text-[18px] font-semibold" style={{ ...display, color: "#FFFFFF" }}>Your {reviewYear()} Year in Review</span>
          <span className="flex items-center gap-1 mt-1 text-[13px]" style={{ ...body, color: "rgba(255,255,255,0.85)" }}>See what you got into <ChevronRight size={14} color="#FFFFFF" /></span>
        </button>
      )}
      {cardBeta && (
        <button onClick={onOpenMyCard} className="w-full flex items-center gap-4 p-5 mb-5 text-left" style={cardStyle}>
          {myCard?.photoUrl ? (
            <div className="flex-shrink-0" style={{ width: 84, height: 116, backgroundImage: `url("${myCard.photoUrl}")`, backgroundSize: "cover", backgroundPosition: "center", borderRadius: 10, boxShadow: T.shadowMd }} />
          ) : (
            <div className="flex-shrink-0 flex items-center justify-center text-[12px] font-semibold" style={{ ...mono, width: 84, height: 116, background: T.cta, color: T.inverse, borderRadius: 10 }}>ATLAS</div>
          )}
          <span className="flex-1 min-w-0 flex flex-col gap-1">
            <span className="text-[16px] font-semibold" style={{ ...display, color: T.ash }}>My Card &amp; Deck</span>
            <span className="text-[13px]" style={{ ...body, color: T.ashDim }}>{cardSubtitle}</span>
          </span>
          <ChevronRight size={16} color={T.ashFaint} />
        </button>
      )}
      <div className="mb-5"><MiniGamesTile best={gameProgress(user?.uid, profile).best} onOpen={onOpenMiniGames} style={cardStyle} /></div>
    </>
  );
  const deskPast = (
    <div className="p-5 mb-5" style={cardStyle}>
      {deskCardHead("Past Events", deskPastEvents.length > 0 ? `All ${pastEventsCount}` : null, onOpenPastEvents)}
      {deskPastEvents.length === 0 ? (
        <p className="text-[12px]" style={{ ...body, color: T.ashDim }}>Games you check in to will show up here once they're over.</p>
      ) : deskPastEvents.slice(0, 6).map((ev, i) => (
        <button key={ev.id} onClick={() => onOpenEvent(ev)} className="w-full flex items-center gap-3 py-2.5 text-left" style={{ borderTop: i ? `1px solid ${T.line}` : "none" }}>
          <div className="w-11 h-11 flex-shrink-0" style={{ ...heroStyle(ev.imageUrl, ev.id), borderRadius: 8 }} />
          <span className="flex-1 min-w-0">
            <span className="block text-[13px] font-medium truncate" style={{ ...body, color: T.ash }}>{ev.title}</span>
            <span className="block text-[12px] truncate" style={{ ...mono, color: T.ashDim }}>{formatDate(ev.date, ev.endDate)}</span>
          </span>
          <Check size={15} color={T.good} strokeWidth={2.6} />
        </button>
      ))}
    </div>
  );
  if (isDesktop) {
    return (
      <div className="h-full overflow-y-auto" style={{ backgroundColor: T.void }}>
        <div className="flex items-center justify-between gap-3 px-7 pt-6 pb-4">
          <h1 className="text-[28px] font-semibold" style={{ ...display, color: T.ash, letterSpacing: "-0.02em" }}>Profile</h1>
          <div className="flex gap-2">
            <DeskButton icon={ScanLine} onClick={onOpenScanRedeem}>Scan a code</DeskButton>
            <DeskButton icon={User} onClick={onOpenAccount}>Edit account</DeskButton>
          </div>
        </div>
        <div className="flex items-start gap-5 px-7 pb-8">
          <div className="flex-shrink-0" style={{ width: "clamp(300px, 28%, 400px)" }}>
            {pCardPrompt}
            {pVerify}
            {pIdentity}
            {pAvatarError}
            <div className="mb-3" />
            {pInvite}
            {pFamilyLabel}
            {pFamily}
            {pSecret}
          </div>
          <div className="flex-1 min-w-0">
            {deskPatches}
            <div className="grid gap-5 items-start" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))" }}>
              <div className="min-w-0">{deskAchievements}{deskPast}</div>
              <div className="min-w-0">{deskTiles}{pWallet}</div>
            </div>
          </div>
        </div>
        {showInvite && <InviteSheet referralUrl={referralUrl} onClose={() => setShowInvite(false)} />}
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto pb-24" style={{ backgroundColor: T.void }}>
      <div className="px-4 pt-2 pb-3 flex items-center justify-between border-b" style={{ borderColor: T.line }}>
        <button onClick={onOpenScanRedeem} aria-label="Scan a code" className="w-10 h-10 flex items-center justify-center transition-transform duration-100 active:scale-90" style={iconBtnStyle}>
          <ScanLine size={18} color={T.ash} />
        </button>
        <h1 className="text-[18px] font-semibold" style={{ ...display, color: T.ash, letterSpacing: "-0.01em" }}>Profile</h1>
        <button onClick={() => onOpenSettings()} aria-label="Settings" className="w-10 h-10 flex items-center justify-center transition-transform duration-100 active:scale-90" style={iconBtnStyle}>
          <Settings size={18} color={T.ash} />
        </button>
      </div>
      <div className="px-6 pt-4">
        {pCardPrompt}
        {pVerify}
        {pIdentity}
        {pAvatarError}
        <div className="mb-3" />
        {pInvite}
        {pCollLabel}
        {pCollection}
        {pWallet}
        {pFamilyLabel}
        {pFamily}
        {pSecret}
      </div>
      {showInvite && <InviteSheet referralUrl={referralUrl} onClose={() => setShowInvite(false)} />}
      <BottomNav active="profile" onNavigate={onNavigate} />
    </div>
  );
}

// Referral QR + link, opened from Profile's "Invite friends" button.
function InviteSheet({ referralUrl, onClose }) {
  const { T, display, body } = useTheme();
  const [qr, setQr] = useState(null);
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  useEffect(() => {
    if (!referralUrl) return;
    QRCode.toDataURL(referralUrl, { width: 400, margin: 4, color: { dark: "#002C48", light: "#FFFFFF" } /* fixed — always scannable regardless of theme */ }).then(setQr);
  }, [referralUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(referralUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can be blocked in some contexts — the QR (and
      // Share, where supported) still work.
    }
  };
  const handleShare = async () => {
    try {
      await navigator.share({ title: "Join me on Atlas", text: "Find and book airsoft games on Atlas.", url: referralUrl });
    } catch {
      // Player closed the share sheet — nothing to do.
    }
  };

  return (
    <div onClick={onClose} className="fixed inset-0 flex items-end" style={{ background: "rgba(0,0,0,0.5)", zIndex: 1600 }}>
      <div
        role="dialog"
        aria-label="Invite friends"
        onClick={(e) => e.stopPropagation()}
        className="w-full px-6 pt-3 flex flex-col items-center"
        style={{ background: T.void, borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingBottom: "calc(28px + env(safe-area-inset-bottom))" }}
      >
        <div className="w-full flex items-center justify-between mb-3">
          <h2 className="text-[18px] font-semibold" style={{ ...display, color: T.ash }}>Invite friends</h2>
          <button onClick={onClose} aria-label="Close" className="w-9 h-9 -mr-2 flex items-center justify-center">
            <X size={18} color={T.ashDim} />
          </button>
        </div>
        <div className="p-2 mb-3" style={{ background: "#FFFFFF", borderRadius: T.rCard, boxShadow: T.shadowMd }}>
          {qr ? <img src={qr} alt="Invite QR code" style={{ width: 200, height: 200, display: "block" }} /> : <div style={{ width: 200, height: 200 }} />}
        </div>
        <p className="text-[13px] text-center mb-1" style={{ ...body, color: T.ashDim, maxWidth: 290 }}>
          Your friend scans this with their phone's camera — they don't need Atlas yet. Or send them your link.
        </p>
        <p className="text-[11px] font-semibold mb-4" style={{ ...body, color: T.ashFaint }}>Share with a friend — not for check-in.</p>
        <div className={`w-full grid gap-2.5 ${canShare ? "grid-cols-2" : "grid-cols-1"}`}>
          <button
            onClick={handleCopy}
            className="py-3 text-[13px] font-semibold flex items-center justify-center gap-2"
            style={{ ...display, background: copied ? T.good : T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowSm }}
          >
            <Copy size={15} color={T.inverse} /> {copied ? "Copied!" : "Copy link"}
          </button>
          {canShare && (
            <button
              onClick={handleShare}
              className="py-3 text-[13px] font-semibold flex items-center justify-center gap-2"
              style={{ ...display, background: T.panel, color: T.ash, border: `1px solid ${T.line}`, borderRadius: T.rPill }}
            >
              <Share2 size={15} color={T.ash} /> Share…
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function SettingsRow({ icon: Icon, iconColor, label, value, valueColor, onClick, href, expanded, first }) {
  const { T, body, mono } = useTheme();
  const cls = "w-full flex items-center gap-3 text-left" + (first ? "" : " border-t");
  const style = { minHeight: 52, borderColor: T.line };
  const inner = (
    <>
      {Icon && <Icon size={18} color={iconColor || T.ashDim} className="flex-shrink-0" />}
      <span className="flex-1 text-[14px] font-medium" style={{ ...body, color: T.ash }}>{label}</span>
      {value && <span className="text-[12px] truncate" style={{ ...mono, color: valueColor || T.ashDim, maxWidth: 170 }}>{value}</span>}
      {href ? (
        <ExternalLink size={14} color={T.ashFaint} className="flex-shrink-0" />
      ) : onClick ? (
        <ChevronRight size={15} color={T.ashFaint} className="flex-shrink-0" style={{ transform: expanded ? "rotate(90deg)" : "none" }} />
      ) : null}
    </>
  );
  if (href) return <a href={href} target="_blank" rel="noreferrer" className={cls} style={style}>{inner}</a>;
  if (onClick) return <button onClick={onClick} className={cls} style={style}>{inner}</button>;
  return <div className={cls} style={style}>{inner}</div>;
}

// Account, preferences and support — moved off the Profile page
// (2026-11-09). Reached from the gear in Profile's header; Profile's
// "Verify" banner opens this with the verify panel already expanded.
function SettingsScreen({ profile, user, onBack, onOpenAccount, onOpenAppearance, onLogout, changePassword, updateLanguage, sendVerificationEmail, syncEmailVerification, initialVerifyOpen = false }) {
  const { T, display, body, mono, savedTheme } = useTheme();
  const cardStyle = { background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd };
  const LANGUAGES = ["English", "Spanish", "French"]; // covers major US + Canadian languages relevant here
  const currentLanguage = profile?.language || "English";

  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState(false);

  // "Verify Email" row — only shown while profile.verified isn't true.
  // The welcome email is the only other place a player gets a link, so this
  // is the way back in if they lost it or it expired.
  const [showVerifyPanel, setShowVerifyPanel] = useState(initialVerifyOpen);
  const [verifyBusy, setVerifyBusy] = useState(""); // "", "send", "check"
  const [verifyMsg, setVerifyMsg] = useState(null); // { tone: "good" | "alert" | "dim", text }

  const handleSendVerification = async () => {
    setVerifyBusy("send");
    setVerifyMsg(null);
    try {
      const res = await sendVerificationEmail();
      if (res.alreadyVerified) {
        await syncEmailVerification();
        setVerifyMsg({ tone: "good", text: "You're already verified — badge unlocked." });
      } else if (res.throttled) {
        setVerifyMsg({ tone: "dim", text: `A link just went to ${res.sentTo || "your email"}. Give it a minute before asking for another.` });
      } else {
        setVerifyMsg({ tone: "good", text: `Link sent to ${res.sentTo || user?.email}. Check spam if it's not there in a few minutes.` });
      }
    } catch {
      setVerifyMsg({ tone: "alert", text: "Couldn't send the link — try again in a moment." });
    } finally {
      setVerifyBusy("");
    }
  };

  const handleCheckVerification = async () => {
    setVerifyBusy("check");
    setVerifyMsg(null);
    try {
      const ok = await syncEmailVerification();
      setVerifyMsg(ok
        ? { tone: "good", text: "Verified — badge unlocked." }
        : { tone: "dim", text: "Not verified yet. Tap the link in the email, then check again." });
    } catch {
      setVerifyMsg({ tone: "alert", text: "Couldn't check right now — try again in a moment." });
    } finally {
      setVerifyBusy("");
    }
  };

  const friendlyPasswordError = (code) => {
    if (code === "auth/invalid-credential" || code === "auth/wrong-password") return "Current password is incorrect.";
    if (code === "auth/weak-password") return "New password needs to be at least 6 characters.";
    if (code === "auth/too-many-requests") return "Too many attempts — wait a bit and try again.";
    return "Something went wrong — try again.";
  };

  const submitPasswordChange = async (e) => {
    e.preventDefault();
    setPasswordError("");
    setPasswordSuccess(false);
    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords don't match.");
      return;
    }
    setPasswordSaving(true);
    try {
      await changePassword(currentPassword, newPassword);
      setPasswordSuccess(true);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setPasswordError(friendlyPasswordError(err.code));
    } finally {
      setPasswordSaving(false);
    }
  };

  const inputStyle = { ...body, background: T.void, border: `1px solid ${T.line}`, borderRadius: T.rTight, color: T.ash };

  return (
    <div className="h-full overflow-y-auto pb-24" style={{ backgroundColor: T.void }}>
      <div className="desk-head px-6 pt-2 pb-4 flex items-center" style={{ borderBottom: `1px solid ${T.line}` }}>
        <button onClick={onBack} aria-label="Back" className="w-9 h-9 -ml-2 flex items-center justify-center">
          <ChevronLeft size={20} color={T.ash} />
        </button>
        <h1 className="flex-1 text-center text-[18px] font-semibold mr-9" style={{ ...display, color: T.ash }}>Settings</h1>
      </div>
      <div className="px-6 pt-4 lg:grid lg:grid-cols-2 lg:gap-x-6 lg:items-start">
        <div>
        <Eyebrow>Account</Eyebrow>
        <div className="px-4 mb-5" style={cardStyle}>
          <SettingsRow first icon={User} label="My Account" value={profile?.callsign} onClick={onOpenAccount} />
          <SettingsRow icon={Mail} label="Email" value={user?.email} />
          {profile && profile.verified !== true && (
            <>
              <SettingsRow
                icon={BadgeCheck}
                iconColor={T.accent}
                label="Verify Email"
                value="Not verified"
                valueColor={T.alert}
                expanded={showVerifyPanel}
                onClick={() => { setShowVerifyPanel(!showVerifyPanel); setVerifyMsg(null); }}
              />
              {showVerifyPanel && (
                <div className="pb-4 flex flex-col gap-2.5">
                  <p className="text-[12.5px] leading-relaxed" style={{ ...body, color: T.ashDim }}>
                    Confirm {user?.email} is really yours to get the verified badge next to your callsign.
                  </p>
                  <button
                    onClick={handleSendVerification}
                    disabled={!!verifyBusy}
                    className="w-full py-2.5 text-[13px] font-semibold"
                    style={{ ...body, background: T.cta, color: T.inverse, borderRadius: 999, opacity: verifyBusy ? 0.6 : 1 }}
                  >
                    {verifyBusy === "send" ? "Sending…" : "Send Verification Link"}
                  </button>
                  <button
                    onClick={handleCheckVerification}
                    disabled={!!verifyBusy}
                    className="w-full py-2.5 text-[13px] font-semibold"
                    style={{ ...body, background: "transparent", color: T.ash, border: `1px solid ${T.line}`, borderRadius: 999, opacity: verifyBusy ? 0.6 : 1 }}
                  >
                    {verifyBusy === "check" ? "Checking…" : "I've Verified — Check Again"}
                  </button>
                  {verifyMsg && (
                    <p className="text-[12px]" style={{ ...body, color: verifyMsg.tone === "good" ? T.good : verifyMsg.tone === "alert" ? T.alert : T.ashDim }}>
                      {verifyMsg.text}
                    </p>
                  )}
                </div>
              )}
            </>
          )}
          <SettingsRow
            icon={Lock}
            label="Change Password"
            expanded={showPasswordForm}
            onClick={() => { setShowPasswordForm(!showPasswordForm); setPasswordError(""); setPasswordSuccess(false); }}
          />
          {showPasswordForm && (
            <form onSubmit={submitPasswordChange} className="flex flex-col gap-2.5 pb-4">
              <input
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                type="password"
                autoComplete="current-password"
                placeholder="Current password"
                className="px-4 py-3 text-[14px] outline-none"
                style={inputStyle}
              />
              <input
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                type="password"
                autoComplete="new-password"
                placeholder="New password"
                className="px-4 py-3 text-[14px] outline-none"
                style={inputStyle}
              />
              <input
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                type="password"
                autoComplete="new-password"
                placeholder="Confirm new password"
                className="px-4 py-3 text-[14px] outline-none"
                style={inputStyle}
              />
              {passwordError && <p className="text-[12px]" style={{ ...body, color: T.alert }}>{passwordError}</p>}
              {passwordSuccess && <p className="text-[12px]" style={{ ...body, color: T.good }}>Password updated.</p>}
              <button
                type="submit"
                disabled={passwordSaving}
                className="w-full py-3 font-semibold text-[13px]"
                style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowSm, opacity: passwordSaving ? 0.6 : 1 }}
              >
                {passwordSaving ? "Updating…" : "Update Password"}
              </button>
            </form>
          )}
        </div>

        </div>
        <div>
        <Eyebrow>Preferences</Eyebrow>
        <div className="px-4 mb-5" style={cardStyle}>
          <SettingsRow first icon={Palette} label="Appearance" value={lookName(savedTheme)} onClick={onOpenAppearance} />
          <div className="py-3.5 border-t flex flex-col gap-2.5" style={{ borderColor: T.line }}>
            <div className="flex items-center gap-3">
              <Globe size={18} color={T.ashDim} className="flex-shrink-0" />
              <span className="flex-1 text-[14px] font-medium" style={{ ...body, color: T.ash }}>Language</span>
            </div>
            <div role="radiogroup" aria-label="Language" className="grid grid-cols-3 gap-1 p-1" style={{ background: T.void, borderRadius: T.rPill }}>
              {LANGUAGES.map((lang) => {
                const on = currentLanguage === lang;
                return (
                  <button
                    key={lang}
                    role="radio"
                    aria-checked={on}
                    onClick={() => updateLanguage(lang)}
                    className="py-2 text-[12px] font-semibold"
                    style={{ ...body, background: on ? T.cta : "transparent", color: on ? T.inverse : T.ashDim, borderRadius: T.rPill }}
                  >
                    {lang}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px]" style={{ ...body, color: T.ashFaint }}>
              This saves your preference for later — the app doesn't translate its text yet, that's coming.
            </p>
          </div>
        </div>

        </div>
        <div className="lg:col-start-2">
        <Eyebrow>Support</Eyebrow>
        <div className="px-4 mb-2.5" style={cardStyle}>
          <SettingsRow first icon={AlertTriangle} label="Report a concern" value="Discord" href="https://discord.gg/P2TMvXkznr" />
        </div>
        <FeedbackPanel />
        </div>
        <div className="lg:col-start-1 lg:row-start-2">

        <button
          onClick={onLogout}
          className="w-full py-3 font-medium text-[14px] flex items-center justify-center gap-2"
          style={{ ...body, border: `1px solid ${T.line}`, color: T.alert, borderRadius: T.rPill }}
        >
          <LogOut size={15} /> Log out
        </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- app shell ---------- */
// iOS browsers other than Safari put their own token in the user agent
// (Chrome = CriOS, Firefox = FxiOS, Edge = EdgiOS, Opera = OPiOS), and
// their Share button lives in a different place than Safari's. In-app
// browsers (Facebook, Instagram, etc.) can't add to Home Screen at all.
// Returns the ordered install steps to show for the current browser.
function getIOSInstallSteps(ua) {
  if (/FBAN|FBAV|FB_IAB|Instagram|Snapchat|TikTok|musical_ly|Line\/|MicroMessenger|Twitter/i.test(ua)) {
    return [
      "This in-app browser can't install apps. Tap the \u2022\u2022\u2022 or Share icon and choose \"Open in Safari\"",
      "Then tap Share in Safari and choose \"Add to Home Screen\"",
    ];
  }
  if (/CriOS/i.test(ua)) {
    return [
      "Tap the Share icon at the top, on the right end of the address bar next to the URL",
      "In the menu that opens, tap \"Add to Home Screen\". If you don't see it, tap \"View More\" to find it",
    ];
  }
  if (/FxiOS|EdgiOS|OPiOS/i.test(ua)) {
    return [
      "Tap the Share icon (or open the browser's menu and choose Share)",
      "Tap \"Add to Home Screen\" (tap \"View More\" if you don't see it). Not there? Open this page in Safari instead",
    ];
  }
  // Safari only from here. Since iOS 26 the OS version in the user agent is
  // frozen (reports 18_6), but the Version/ token still tracks the Safari
  // major, which matches the iOS major. Share moved in 26 and again in 27.
  const vm = ua.match(/Version\/(\d+)/);
  const major = vm ? parseInt(vm[1], 10) : 0;
  if (major >= 27) {
    return [
      "Tap the menu icon (\u2630) on the left side of the address bar, then tap \"Share\" at the top of the menu",
      "Tap \"View More\", then scroll down and tap \"Add to Home Screen\"",
    ];
  }
  if (major === 26) {
    return [
      "Tap the \u2022\u2022\u2022 button on the right side of the address bar, then tap \"Share\"",
      "Scroll down and tap \"Add to Home Screen\" (tap \"View More\" first if you don't see it)",
    ];
  }
  return [
    "Tap the Share button in Safari's toolbar",
    "Scroll down and tap \"Add to Home Screen\"",
  ];
}

// iOS Safari has no programmatic install prompt — Add to Home Screen is a
// manual, user-driven action reachable only through the Share sheet.
// Android/Chrome does support triggering it programmatically via
// beforeinstallprompt, so that path is used when available; otherwise the
// instructions fall back to the same manual style.
function InstallGateScreen({ platform, deferredPrompt }) {
  const { T, display, body, mono } = useTheme();
  const [installing, setInstalling] = useState(false);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    setInstalling(true);
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setInstalling(false);
  };

  return (
    <div className="h-screen flex flex-col items-center justify-center px-8 text-center" style={{ backgroundColor: T.void }}>
      <style>{FONTS}</style>
      <div className="w-16 h-16 flex items-center justify-center mb-4 overflow-hidden" style={{ borderRadius: 12 }}>
        <img src={`${import.meta.env.BASE_URL}logo.jpg`} alt="Atlas" className="w-full h-full" style={{ objectFit: "cover" }} />
      </div>
      <h1 className="text-[20px] font-semibold mb-2" style={{ ...display, color: T.ash }}>Add Atlas to your Home Screen</h1>
      <p className="text-[14px] mb-6" style={{ ...body, color: T.ashDim, maxWidth: 320 }}>
        Atlas works best installed as an app — full screen, faster, and built for outdoor use. Install it to continue.
      </p>

      {platform === "ios" ? (
        <div className="w-full text-left" style={{ maxWidth: 320 }}>
          {getIOSInstallSteps(navigator.userAgent).map((step, i, arr) => (
            <div key={i} className={"flex items-center gap-3 p-3" + (i < arr.length - 1 ? " mb-3" : "")} style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
              <span className="text-[16px] font-semibold" style={{ ...display, color: T.accent }}>{i + 1}</span>
              <span className="text-[13px]" style={{ ...body, color: T.ash }}>{step}</span>
            </div>
          ))}
        </div>
      ) : deferredPrompt ? (
        <button
          onClick={handleInstallClick}
          disabled={installing}
          className="w-full py-3.5 font-semibold text-[14px]"
          style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd, maxWidth: 320, opacity: installing ? 0.6 : 1 }}
        >
          {installing ? "Opening…" : "Install Atlas"}
        </button>
      ) : (
        <div className="w-full text-left" style={{ maxWidth: 320 }}>
          <div className="flex items-center gap-3 p-3" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowMd }}>
            <span className="text-[16px] font-semibold" style={{ ...display, color: T.accent }}>1</span>
            <span className="text-[13px]" style={{ ...body, color: T.ash }}>Open your browser's menu and tap "Add to Home Screen" or "Install App"</span>
          </div>
        </div>
      )}

      <p className="text-[11px] mt-6" style={{ ...body, color: T.ashFaint }}>Already installed? Open Atlas from your Home Screen instead of this browser tab.</p>
    </div>
  );
}

const ONBOARDING_EVENT_TYPES = [
  { key: "OUTDOOR", label: "Open Play", icon: TreePine },
  { key: "MILSIM", label: "MilSim", icon: ChevronsUp },
  { key: "INDOOR", label: "Indoor", icon: Home },
  { key: "SPEEDSOFT", label: "Speedsoft", icon: Zap },
  { key: "TOURNAMENT", label: "Tournament", icon: Trophy },
];

const ONBOARDING_FREQUENCIES = ["This is my first time", "A few times a year", "Monthly", "Weekly"];

// Shown once, right after a brand-new signup, gated on completedOnboarding
// being explicitly false — see the note on that field in useAuth.js for
// why an existing, already-established account can never accidentally
// see this. Real name and callsign save immediately as each step is
// confirmed, so nothing is lost if someone closes the app partway through;
// only the final "finish" call needs to succeed for the gate to lift.
function OnboardingWizardScreen({ profile, user, updateProfileFields, uploadAvatar, completeOnboarding }) {
  const cardBeta = useCardBeta(user?.uid);
  const { T, display, body, mono } = useTheme();
  const STEPS = ["name", "callsign", "photo", "eventTypes", "frequency"];
  const [step, setStep] = useState(0);
  const [firstName, setFirstName] = useState(profile?.firstName || "");
  const [lastName, setLastName] = useState(profile?.lastName || "");
  // Start blank when the profile still has the auto default (email prefix,
  // set by createPlayerDocs) so nobody publishes part of their email by just
  // tapping Continue. A callsign already chosen here (wizard reopened after a
  // partial run) still prefills.
  const autoCallsign = (user?.email || profile?.email || "").split("@")[0];
  const [callsign, setCallsign] = useState(
    profile?.callsign && profile.callsign !== autoCallsign ? profile.callsign : ""
  );
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatarUrl || null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState("");
  const [cropFile, setCropFile] = useState(null); // picked photo waiting in the crop tool
  const [eventTypes, setEventTypes] = useState([]);
  const [frequency, setFrequency] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef(null);

  const current = STEPS[step];

  const toggleEventType = (key) => {
    setEventTypes((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const handleFileSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setAvatarError("Please choose an image file.");
      return;
    }
    setAvatarError("");
    setCropFile(file); // crop tool first (2026-11-08)
  };
  const handleCropSave = async (result) => {
    setAvatarUploading(true);
    try {
      const url = await uploadAvatar(result);
      setAvatarUrl(url);
    } catch (err) {
      console.error("onboarding avatar upload failed:", err);
      setAvatarError("Upload failed — try again, or skip for now.");
    } finally {
      setCropFile(null);
      setAvatarUploading(false);
    }
  };

  const canContinue =
    current === "name" ? firstName.trim() && lastName.trim() :
    current === "callsign" ? callsign.trim() :
    true; // photo, event types, and frequency are all optional

  const handleNext = async () => {
    setError("");
    if (current === "callsign") {
      setSaving(true);
      try {
        await updateProfileFields({ callsign: callsign.trim(), firstName: firstName.trim(), lastName: lastName.trim(), phone: profile?.phone || "" });
      } catch (err) {
        console.error("onboarding name/callsign save failed:", err);
        setError("Couldn't save — try again.");
        setSaving(false);
        return;
      }
      setSaving(false);
    }
    if (step < STEPS.length - 1) {
      setStep(step + 1);
    } else {
      handleFinish();
    }
  };

  const handleFinish = async () => {
    setSaving(true);
    setError("");
    try {
      await completeOnboarding({ preferredEventTypes: eventTypes, playFrequency: frequency });
    } catch (err) {
      console.error("completeOnboarding failed:", err);
      setError("Couldn't finish setup — try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full flex flex-col" style={{ backgroundColor: T.void }}>
      <style>{FONTS}</style>
      <div className="px-6 pt-8 pb-4">
        <div className="flex gap-1 mb-5">
          {STEPS.map((s, i) => (
            <div key={s} className="flex-1" style={{ height: 3, borderRadius: 999, background: i <= step ? T.ash : T.line }} />
          ))}
        </div>

        {current === "name" && (
          <>
            <h1 className="text-[18px] font-semibold mb-1" style={{ ...display, color: T.ash }}>What's your real name?</h1>
            <p className="text-[12px] mb-5" style={{ ...body, color: T.ashDim }}>
              Used for waiver signatures and bookings only — other players only ever see your callsign, never this.
            </p>
            <div className="mb-3">
              <label className="text-[10px] font-semibold uppercase block mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>First Name</label>
              <input
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full px-3 py-2.5 text-[14px] bg-transparent outline-none"
                style={{ ...body, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }}
              />
            </div>
            <div className="mb-3">
              <label className="text-[10px] font-semibold uppercase block mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Last Name</label>
              <input
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full px-3 py-2.5 text-[14px] bg-transparent outline-none"
                style={{ ...body, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }}
              />
            </div>
          </>
        )}

        {current === "callsign" && (
          <>
            <h1 className="text-[18px] font-semibold mb-1" style={{ ...display, color: T.ash }}>Pick your callsign</h1>
            <p className="text-[12px] mb-5" style={{ ...body, color: T.ashDim }}>
              This is what other players see — on rosters, teams, and anywhere your name shows up in the app.
            </p>
            <div className="mb-3">
              <label className="text-[10px] font-semibold uppercase block mb-1" style={{ ...mono, color: T.ashFaint, letterSpacing: "0.04em" }}>Callsign</label>
              <input
                value={callsign}
                onChange={(e) => setCallsign(e.target.value)}
                className="w-full px-3 py-2.5 text-[14px] bg-transparent outline-none"
                style={{ ...body, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 4, color: T.ash }}
              />
            </div>
          </>
        )}

        {current === "photo" && (
          <>
            <h1 className="text-[18px] font-semibold mb-1" style={{ ...display, color: T.ash }}>Add a profile photo</h1>
            <p className="text-[12px] mb-5" style={{ ...body, color: T.ashDim }}>Optional — you can always add one later from your profile.</p>
            <div className="flex flex-col items-center py-4">
              <button onClick={() => fileInputRef.current?.click()} className="relative mb-3">
                {avatarUrl ? (
                  <div className="w-24 h-24" style={{ backgroundImage: `url("${avatarUrl}")`, backgroundSize: "cover", backgroundPosition: "center", borderRadius: 999, border: `1px solid ${T.line}` }} />
                ) : (
                  <div className="w-24 h-24 flex items-center justify-center" style={{ background: T.panelAlt, borderRadius: 999, border: `1px solid ${T.line}` }}>
                    <Camera size={26} color={T.ashFaint} />
                  </div>
                )}
                {avatarUploading && (
                  <div className="absolute inset-0 flex items-center justify-center" style={{ background: T.scrim, borderRadius: 999 }}>
                    <span className="text-[10px]" style={{ ...body, color: T.ashDim }}>Uploading…</span>
                  </div>
                )}
              </button>
              <button onClick={() => fileInputRef.current?.click()} className="text-[12px] font-semibold" style={{ ...body, color: T.accent }}>
                {avatarUrl ? "Change Photo" : "Choose Photo"}
              </button>
              {avatarError && <p className="text-[11px] mt-2" style={{ ...body, color: T.alert }}>{avatarError}</p>}
              <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileSelected} className="hidden" />
              {cropFile && <PhotoCropper file={cropFile} onCancel={() => setCropFile(null)} onSave={handleCropSave} />}
            </div>
          </>
        )}

        {current === "eventTypes" && (
          <>
            <h1 className="text-[18px] font-semibold mb-1" style={{ ...display, color: T.ash }}>What do you usually play?</h1>
            <p className="text-[12px] mb-5" style={{ ...body, color: T.ashDim }}>Pick as many as apply — optional, helps us understand what our players are into.</p>
            <div className="grid grid-cols-2 gap-2">
              {ONBOARDING_EVENT_TYPES.map(({ key, label, icon: Icon }) => {
                const selected = eventTypes.includes(key);
                return (
                  <button
                    key={key}
                    onClick={() => toggleEventType(key)}
                    className="p-4 flex flex-col items-center gap-2 transition-transform duration-100 active:scale-[0.97]"
                    style={{ background: selected ? T.cta : T.panel, borderRadius: 8, border: `1px solid ${selected ? T.cta : T.line}` }}
                  >
                    <Icon size={20} color={selected ? T.inverse : T.ashDim} />
                    <span className="text-[12px] font-semibold" style={{ ...body, color: selected ? T.inverse : T.ash }}>{label}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {current === "frequency" && (
          <>
            <h1 className="text-[18px] font-semibold mb-1" style={{ ...display, color: T.ash }}>How often do you play?</h1>
            <p className="text-[12px] mb-5" style={{ ...body, color: T.ashDim }}>Optional — just helps us get a sense of our community.</p>
            <div className="flex flex-col gap-2">
              {ONBOARDING_FREQUENCIES.map((f) => (
                <button
                  key={f}
                  onClick={() => setFrequency(f)}
                  className="p-3.5 text-left text-[13px] font-medium transition-transform duration-100 active:scale-[0.98]"
                  style={{ ...body, background: frequency === f ? T.cta : T.panel, color: frequency === f ? T.inverse : T.ash, borderRadius: T.rPill, border: `1px solid ${frequency === f ? T.cta : T.line}` }}
                >
                  {f}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="flex-1" />

      <div className="px-6" style={{ paddingBottom: "calc(32px + env(safe-area-inset-bottom, 0px))" }}>
        {error && <p className="text-[12px] mb-2 text-center" style={{ ...body, color: T.alert }}>{error}</p>}
        <button
          onClick={handleNext}
          disabled={!canContinue || saving}
          className="w-full py-3.5 font-semibold text-[14px]"
          style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd, opacity: !canContinue || saving ? 0.5 : 1 }}
        >
          {saving ? "Saving…" : step < STEPS.length - 1 ? "Continue" : "Finish"}
        </button>
      </div>
    </div>
  );
}

// Two modes. A new account reads the three documents and ticks the box. A
// player who accepted an earlier version (updated) sees a short "what changed"
// list, can open any full document, and agrees with one tap: the button's
// own words say that tapping it agrees, so there's no separate box.
function LegalAgreementScreen({ onAccept, updated = false }) {
  const { T, display, body, mono } = useTheme();
  const [tab, setTab] = useState(updated ? null : "terms");
  const [checked, setChecked] = useState(updated);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const TABS = [
    { key: "terms", label: "Terms of Use", text: TERMS_OF_USE },
    { key: "privacy", label: "Privacy Policy", text: PRIVACY_POLICY },
    { key: "eula", label: "EULA", text: EULA },
  ];
  const activeText = TABS.find((t) => t.key === tab)?.text || "";

  // Real report, 2026-10-05: a player checked the box and got bounced
  // straight back here. Firestore applies the terms write locally first, so
  // the app advanced, then the server rejected it and the local change rolled
  // back. With no try/catch the rejection was swallowed and the player (and
  // we) never saw why. Now a failure resets the button and says so.
  const handleAccept = async () => {
    setSaving(true);
    setError("");
    try {
      await onAccept();
    } catch (err) {
      console.error("accept terms failed:", err);
      setError("We couldn't save your agreement. Check your connection and try again. If it keeps happening, contact support.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full flex flex-col" style={{ backgroundColor: T.void }}>
      <style>{FONTS}</style>
      <div className="px-6 pt-8 pb-3">
        <h1 className="text-[18px] font-semibold mb-1" style={{ ...display, color: T.ash }}>{updated ? "Terms updated for 2027" : "Before you continue"}</h1>
        <p className="text-[12px]" style={{ ...body, color: T.ashDim }}>{updated ? "Here's what changed. Your account, bookings and vouchers stay as they are." : "Please read and agree to the following."}</p>
      </div>
      {(() => {
        const tabRow = (
          <div className="flex gap-1" style={{ borderBottom: `1px solid ${T.line}` }}>
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(updated && tab === t.key ? null : t.key)}
                className="px-2 py-2 text-[12px] font-semibold"
                style={{ ...body, color: tab === t.key ? T.ash : T.ashFaint, borderBottom: tab === t.key ? `2px solid ${T.ash}` : "2px solid transparent" }}
              >
                {t.label}
              </button>
            ))}
          </div>
        );
        const docText = <p className="text-[12px] whitespace-pre-wrap" style={{ ...body, color: T.ashDim, lineHeight: 1.6 }}>{activeText}</p>;
        if (!updated) {
          return (
            <>
              <div className="px-6">{tabRow}</div>
              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4">{docText}</div>
            </>
          );
        }
        // Updated: everything scrolls together, so a small phone still
        // reaches the full text under the summary.
        return (
          <div className="flex-1 min-h-0 overflow-y-auto px-6 pb-4">
            <ul className="flex flex-col gap-2">
              {TERMS_CHANGES_2027.map((line) => (
                <li key={line} className="flex gap-2 text-[13px]" style={{ ...body, color: T.ash, lineHeight: 1.45 }}>
                  <span style={{ color: T.cta }}>•</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
            <p className="text-[12px] mt-4 mb-1" style={{ ...body, color: T.ashFaint }}>Read the full text:</p>
            {tabRow}
            {tab && <div className="pt-3">{docText}</div>}
          </div>
        );
      })()}
      <div className="px-6 pt-3" style={{ borderTop: `1px solid ${T.line}`, background: T.void, paddingBottom: "calc(24px + env(safe-area-inset-bottom, 0px))" }}>
        {updated ? (
          <p className="text-[12px] mb-3 text-center" style={{ ...body, color: T.ashDim }}>By tapping Agree &amp; Continue, you agree to the updated Terms of Use, Privacy Policy and EULA.</p>
        ) : (
        <button onClick={() => setChecked(!checked)} className="w-full flex items-center gap-2 mb-3 text-left">
          <div className="w-5 h-5 flex-shrink-0 flex items-center justify-center" style={{ border: `1.5px solid ${checked ? T.cta : T.line}`, background: checked ? T.cta : "transparent", borderRadius: 4 }}>
            {checked && <Check size={13} color={T.inverse} strokeWidth={3} />}
          </div>
          <span className="text-[12px]" style={{ ...body, color: T.ashDim }}>I've read and agree to the Terms of Use, Privacy Policy, and EULA.</span>
        </button>
        )}
        {error && <p className="text-[12px] mb-2 text-center" style={{ ...body, color: T.alert }}>{error}</p>}
        <button
          onClick={handleAccept}
          disabled={!checked || saving}
          className="w-full py-3.5 font-semibold text-[14px]"
          style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowMd, opacity: !checked || saving ? 0.5 : 1 }}
        >
          {saving ? "Continuing…" : "Agree & Continue"}
        </button>
      </div>
    </div>
  );
}

const LOADING_KEYFRAMES = `
@keyframes atlasLoaderLegs {
  0% { stroke-dashoffset: 66; animation-timing-function: cubic-bezier(.55,0,1,1); }
  36% { stroke-dashoffset: 0; }
  74% { stroke-dashoffset: 0; animation-timing-function: cubic-bezier(.55,0,1,1); }
  90%, 100% { stroke-dashoffset: -66; }
}
@keyframes atlasLoaderSwoop {
  0%, 36% { stroke-dashoffset: 34; animation-timing-function: cubic-bezier(0,0,.45,1); }
  55%, 90% { stroke-dashoffset: 0; animation-timing-function: cubic-bezier(0,0,.45,1); }
  100% { stroke-dashoffset: -34; }
}
.atlasLoaderLegs { stroke-dasharray: 66 200; animation: atlasLoaderLegs 2.2s infinite; }
.atlasLoaderSwoop { stroke-dasharray: 34 200; animation: atlasLoaderSwoop 2.2s infinite; }
@media (prefers-reduced-motion: reduce) {
  .atlasLoaderLegs, .atlasLoaderSwoop { animation: none; stroke-dashoffset: 0; }
}
`;

// Loader mark: the Atlas "A" traced in stroke order -- up the right leg,
// over the apex, down the left leg, then out along the swoop -- then erased
// in the same direction, over a faint ghost of the full mark. A_MARK_D is
// the white-fill letterform traced from public/logo.jpg (1024px space).
// The swoop crosses the right leg, so it gets its own mask: the legs pass
// blacks out a band around the swoop, and the swoop pass is confined to
// that band, so the swoop never lights up early during the legs pass.
// pathLength 66/34 are proportional to the real lengths of the two strokes
// so the draw speed stays even across the hand-off.
const A_MARK_D = "M783.3 782.6C813.5 782.4 813.9 782.4 814.0 778.1C814.0 776.0 801.6 750.0 796.9 742.3C794.7 738.7 791.1 731.9 789.0 727.3C786.8 722.6 782.8 714.9 780.1 710.1C777.3 705.4 773.5 697.2 771.5 692.0C769.5 686.8 765.9 679.3 763.5 675.4C761.1 671.5 757.8 665.4 756.2 661.9C754.6 658.4 751.0 651.7 748.2 647.1C745.4 642.6 741.5 634.6 739.5 629.6C737.5 624.5 732.8 615.0 729.0 608.5C725.2 601.9 720.2 592.3 717.9 587.0C704.2 555.7 697.8 550.5 683.4 559.2C679.6 561.5 670.9 565.9 664.0 569.0C657.1 572.1 647.7 577.0 643.1 579.9C638.5 582.8 629.7 587.6 623.6 590.5C607.3 598.3 606.1 600.6 611.8 613.6C613.4 617.4 616.3 624.1 618.1 628.5C619.9 632.9 623.5 640.2 626.2 644.6C628.8 649.1 634.2 659.7 638.1 668.1C642.1 676.6 647.5 687.3 650.1 692.0C652.7 696.7 656.5 705.0 658.4 710.5C660.4 715.9 663.5 722.9 665.3 726.0C667.2 729.0 672.4 739.1 676.9 748.5C694.7 785.4 693.0 784.4 736.5 783.3C746.4 783.0 767.5 782.7 783.3 782.6Z M227.5 781.8C279.4 781.7 278.9 781.7 283.6 775.4C285.2 773.2 290.4 767.5 295.2 762.7C300.1 757.9 305.8 751.5 308.0 748.5C310.2 745.6 314.6 741.1 317.9 738.6C321.2 736.1 327.2 730.1 331.2 725.3C335.2 720.5 342.0 713.9 346.3 710.6C350.5 707.2 358.8 700.7 364.6 696.0C379.0 684.5 390.0 676.7 405.4 666.8C412.6 662.3 421.6 656.0 425.5 652.9C429.4 649.8 437.3 644.9 443.2 642.0C449.0 639.2 456.8 634.4 460.4 631.4C464.0 628.4 470.9 624.0 475.7 621.7C483.7 617.8 498.8 609.6 524.0 595.5C529.2 592.5 544.1 585.1 557.0 579.0C569.9 572.8 581.0 567.4 581.7 566.8C583.7 565.2 607.1 553.9 613.4 551.6C616.8 550.3 626.9 545.6 636.0 541.0C645.0 536.5 656.3 531.3 661.0 529.5C665.7 527.7 674.5 523.8 680.5 520.7C686.6 517.7 694.6 514.1 698.5 512.7C702.4 511.3 707.7 509.2 710.3 508.1C713.0 507.0 718.7 505.1 723.2 504.0C736.5 500.7 752.6 491.4 750.6 488.2C748.8 485.3 723.4 489.0 712.5 493.8C708.6 495.5 702.6 497.4 699.0 498.0C695.4 498.6 688.4 500.5 683.5 502.1C678.5 503.7 669.7 505.9 664.0 507.0C658.3 508.2 649.7 510.7 644.8 512.6C640.0 514.5 635.5 516.0 634.9 516.0C633.1 516.0 579.0 534.1 546.5 545.5C537.7 548.6 526.0 552.6 520.5 554.4C505.3 559.4 489.2 566.6 451.0 585.3C436.4 592.4 421.7 599.2 418.3 600.5C414.9 601.7 407.8 605.5 402.6 608.9C373.7 627.6 357.1 620.5 373.6 596.5C379.1 588.4 382.3 582.1 386.6 570.7C388.5 565.7 397.0 547.6 405.4 530.5C413.9 513.5 424.4 491.2 428.9 481.0C433.4 470.8 439.6 457.4 442.7 451.2C445.7 444.9 451.1 433.9 454.6 426.7C458.1 419.4 462.8 410.4 465.0 406.5C467.2 402.6 470.2 396.4 471.6 392.5C473.1 388.6 476.5 380.5 479.1 374.3C481.8 368.2 484.0 362.5 484.0 361.8C484.0 347.2 499.4 350.6 504.6 366.3C506.0 370.8 509.2 377.7 511.6 381.6C514.0 385.4 516.3 389.8 516.9 391.2C519.5 398.2 544.6 452.4 555.5 474.5C566.5 497.0 569.0 498.4 587.0 491.9C601.5 486.7 617.0 482.1 628.5 479.4C656.8 472.8 660.8 467.8 651.4 451.5C642.4 435.9 640.1 431.4 637.5 424.6C636.1 420.7 631.8 412.4 628.0 406.1C624.2 399.7 618.1 388.0 614.4 380.0C610.7 372.0 605.8 362.6 603.5 359.0C598.2 350.8 597.2 349.0 595.0 342.6C594.1 339.8 591.5 334.6 589.3 331.0C587.1 327.4 583.6 320.4 581.4 315.5C579.2 310.5 575.5 303.7 573.1 300.2C570.8 296.7 566.7 289.1 564.1 283.2C561.5 277.3 556.9 268.8 553.9 264.3C550.9 259.8 547.3 253.9 545.8 251.1C539.8 240.1 528.3 238.2 472.5 239.5C432.7 240.4 431.2 240.8 425.3 252.5C423.9 255.2 419.8 262.4 416.2 268.3C412.7 274.2 407.6 284.1 405.0 290.3C402.4 296.5 396.3 308.9 391.5 318.0C386.8 327.1 381.5 337.6 379.9 341.5C378.2 345.4 375.2 351.4 373.1 355.0C371.0 358.6 366.9 366.7 364.1 373.0C361.3 379.3 355.6 390.7 351.5 398.2C347.4 405.8 344.0 412.2 344.0 412.5C344.0 414.3 334.2 435.3 330.4 441.5C327.9 445.7 323.6 454.1 321.0 460.1C318.3 466.1 314.3 474.5 311.9 478.7C306.7 488.2 305.2 491.3 295.6 511.0C291.4 519.5 286.1 530.1 283.7 534.5C281.4 538.9 277.5 547.0 275.1 552.5C272.6 558.0 268.0 567.1 264.8 572.7C261.6 578.2 257.8 586.2 256.4 590.3C255.0 594.4 252.3 600.4 250.3 603.7C248.3 606.9 244.5 614.4 241.9 620.4C239.2 626.4 235.3 634.0 233.1 637.4C230.9 640.7 227.7 647.1 226.0 651.5C221.9 662.1 209.0 688.7 190.6 724.5C185.5 734.4 177.9 749.2 173.7 757.4C163.1 777.9 164.3 784.7 178.0 782.4C179.4 782.1 201.7 781.9 227.5 781.8Z";
const A_LEGS_D = "M753 800 L514 250 L468 250 L216 800";
const A_SWOOP_D = "M240 800 C370 640 560 540 806 474";

function AtlasALoader({ color, size = 56 }) {
  const m = { maskUnits: "userSpaceOnUse", x: 0, y: 0, width: 1024, height: 1024 };
  return (
    <svg width={size} height={size} viewBox="140 215 700 600" role="img" aria-label="Loading">
      <defs>
        <mask id="atlasLoaderLegsMask" {...m}>
          <path d={A_LEGS_D} pathLength="66" className="atlasLoaderLegs" fill="none" stroke="#fff" strokeWidth="178" strokeLinecap="round" strokeLinejoin="round" />
          <path d={A_SWOOP_D} fill="none" stroke="#000" strokeWidth="86" strokeLinecap="round" />
        </mask>
        <mask id="atlasLoaderSwoopZone" {...m}>
          <path d={A_SWOOP_D} fill="none" stroke="#fff" strokeWidth="96" strokeLinecap="round" />
        </mask>
        <mask id="atlasLoaderSwoopMask" {...m}>
          <path d={A_SWOOP_D} pathLength="34" className="atlasLoaderSwoop" fill="none" stroke="#fff" strokeWidth="120" strokeLinecap="round" />
        </mask>
      </defs>
      <path d={A_MARK_D} fill={color} fillRule="evenodd" opacity="0.14" />
      <g fill={color}>
        <g mask="url(#atlasLoaderLegsMask)"><path d={A_MARK_D} fillRule="evenodd" /></g>
        <g mask="url(#atlasLoaderSwoopZone)"><g mask="url(#atlasLoaderSwoopMask)"><path d={A_MARK_D} fillRule="evenodd" /></g></g>
      </g>
    </svg>
  );
}

// Shared across every "waiting on auth/profile to resolve" gate in the App
// shell — same spots that used to just say "Loading…" as plain text.
//
// Real report, 2026-09-20: a brand-new player (Android) installed the app,
// opened it, and it sat on these dots forever — no crash, no error, just an
// async subscription (Firebase Auth's onAuthStateChanged, or the profile
// doc's onSnapshot) that apparently never fired on that device. Whatever
// the underlying cause turns out to be, a silent infinite wait with zero
// recovery path is the real bug here — this adds a timeout so a stuck
// loader turns into something a player can actually get themselves out of,
// regardless of what caused the hang.
function LoadingScreen() {
  const { T, display, body, mono } = useTheme();
  const [showRetry, setShowRetry] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setShowRetry(true), 8000);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="h-full flex flex-col items-center justify-center gap-5 px-8" style={{ backgroundColor: T.void }}>
      <style>{LOADING_KEYFRAMES}</style>
      <AtlasALoader color={T.accent} />
      {showRetry && (
        <div className="flex flex-col items-center gap-3 text-center">
          <p className="text-[13px] leading-relaxed" style={{ ...body, color: T.ashDim }}>
            This is taking longer than expected.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="px-5 py-2.5 text-[13px] font-semibold"
            style={{ ...display, background: T.panel, color: T.ash, borderRadius: T.rPill, border: `1px solid ${T.line}` }}
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}

const PATCH_UNLOCK_KEYFRAMES = `
@keyframes patchPop {
  0% { transform: scale(0.3); opacity: 0; }
  60% { transform: scale(1.12); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
}
@keyframes patchGlow {
  0%, 100% { filter: drop-shadow(0 0 24px rgba(255,255,255,0.35)); }
  50% { filter: drop-shadow(0 0 48px rgba(255,255,255,0.65)); }
}
@keyframes patchOverlayIn {
  0% { opacity: 0; }
  100% { opacity: 1; }
}
`;

// Shown once, right after a brand-new account accepts the legal agreement
// and before the onboarding wizard's name/callsign/photo steps — the same
// full-bleed blue treatment as the patch-unlock moment above (reuses its
// keyframes) so a first-time player's very first screen in the app feels
// like an event, not a form. Purely local UI state, not persisted: it
// naturally never reappears because completedOnboarding flips true once
// the wizard finishes, and this only ever renders while that's still
// false.
function WelcomeSplashScreen({ onContinue }) {
  const { T, display, body, mono } = useTheme();
  return (
    <div
      className="fixed inset-0 flex flex-col items-center justify-center px-8"
      style={{ background: T.overlayFill, zIndex: 3000, animation: "patchOverlayIn 0.3s ease-out" }}
    >
      <style>{PATCH_UNLOCK_KEYFRAMES}</style>

      <div className="relative mb-7" style={{ animation: "patchGlow 2.4s ease-in-out infinite" }}>
        <div style={{ position: "absolute", inset: -40, background: "radial-gradient(circle, rgba(255,255,255,0.22) 0%, transparent 70%)", borderRadius: "50%" }} />
        <div
          className="overflow-hidden"
          style={{ width: 120, height: 120, borderRadius: 16, position: "relative", animation: "patchPop 0.55s cubic-bezier(0.34,1.56,0.64,1)" }}
        >
          <img src={`${import.meta.env.BASE_URL}logo.jpg`} alt="Atlas" className="w-full h-full" style={{ objectFit: "cover" }} />
        </div>
      </div>

      <div className="text-[24px] font-bold text-center px-2 mb-2" style={{ ...display, color: "#FFFFFF", lineHeight: 1.3 }}>Welcome to Atlas!</div>
      <div className="text-[14px] text-center mb-9 px-6" style={{ ...body, color: "rgba(255,255,255,0.75)" }}>
        Real events, real players, right in your pocket. Let's get your profile set up.
      </div>

      <button
        onClick={onContinue}
        className="px-9 py-3.5 font-semibold text-[14px] transition-transform duration-100 active:scale-95"
        style={{ ...display, background: T.overlayBtnFill, color: T.overlayBtnText, borderRadius: 999 }}
      >
        Let's get started
      </button>
    </div>
  );
}

// Grandiose, scalable — handles one unlocked patch or a whole stack of
// them the same way, revealing one at a time so a big multi-patch login
// never feels like a wall of clutter. Advances through the stack and
// marks each patch seen as it's dismissed; naturally disappears once
// there's nothing left unseen.
// Deliberately a small dismissable-by-ignoring floating bar, not a modal
// like CancellationNoticeModal below or a full takeover like
// PatchUnlockedOverlay — a new build being ready is never urgent enough
// to block whatever the player is doing (booking, checking in, mid a
// live Stripe redirect), so this never force-reloads on its own. It only
// reloads when the player themselves taps Refresh. Sits above BottomNav's
// own floating pill (zIndex 1000) on screens that have one, below the
// two full-screen overlays (zIndex 2500) so a cancellation notice or a
// patch unlock still takes priority if both happen to be showing.
function UpdateAvailableToast({ onRefresh }) {
  const { T, display, body } = useTheme();
  return (
    <div
      className="fixed left-4 right-4 flex items-center justify-between gap-3 px-4 py-3"
      style={{
        bottom: 84,
        background: T.glassFill,
        backdropFilter: T.glassBlur,
        WebkitBackdropFilter: T.glassBlur,
        border: T.glassBorder,
        borderRadius: T.rFloat,
        boxShadow: T.shadowFloat,
        zIndex: 1800,
      }}
    >
      <p className="text-[13px] font-medium" style={{ ...body, color: T.ash }}>
        A new version of Atlas is ready.
      </p>
      <button
        onClick={onRefresh}
        className="flex items-center gap-1.5 px-3.5 py-2 text-[12px] font-semibold flex-shrink-0"
        style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill }}
      >
        <RefreshCw size={13} />
        Refresh
      </button>
    </div>
  );
}

// One-at-a-time popup for "an event you reserved was canceled" —
// useCancellationNotices already narrows this down to the single oldest
// unacknowledged notice, so this component just has to render it and
// clear it on dismiss. Deliberately a modal card (Ticket dialogs
// elsewhere in this app use the same dim-background + centered-panel
// idiom), not a full-screen takeover like PatchUnlockedOverlay below —
// this is a heads-up, not a celebration.
function CancellationNoticeModal({ notice, onDismiss }) {
  const { T, display, body } = useTheme();
  const [dismissing, setDismissing] = useState(false);

  const handleDismiss = async () => {
    setDismissing(true);
    try {
      await onDismiss();
    } catch (err) {
      console.error("acknowledgeNotice failed:", err);
      setDismissing(false);
    }
  };

  const amount = typeof notice.voucherAmountCents === "number" ? notice.voucherAmountCents / 100 : null;
  // A manually-granted voucher (owner gave it directly, event never got
  // canceled) reuses this exact same notice pipeline with a different
  // type, so it needs its own copy — no cancellation language at all,
  // and deliberately nothing about why it can't be redeemed on the same
  // event it came from.
  const isGrant = notice.type === "voucher_granted";
  // Team Bookings (2026-11-05) notices are written with their own copy.
  const isTeamCopy = !!notice.title && !!notice.message;
  // Owner gave a free entry to someone not booked at all (2026-10-24).
  const isGift = notice.type === "voucher_gifted";
  const isFreeEntryBack = notice.voucherKind === "freeEntry" && !isGift;
  const expiresLabel = notice.expiresAt?.toDate
    ? notice.expiresAt.toDate().toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
    : null;

  return (
    <div className="fixed inset-0 flex items-center justify-center px-6" style={{ background: "rgba(0,0,0,0.55)", zIndex: 2500 }}>
      <div className="w-full p-5" style={{ background: T.panel, borderRadius: T.rCard, maxWidth: 340, boxShadow: T.shadowLg }}>
        <div className="w-10 h-10 mb-3 flex items-center justify-center" style={{ background: T.tint, borderRadius: T.rPill }}>
          <Ticket size={18} color={T.accent} />
        </div>
        {isTeamCopy ? (
          <>
            <div className="text-[15px] font-semibold mb-1" style={{ ...display, color: T.ash }}>{notice.title}</div>
            <p className="text-[13px] mb-4" style={{ ...body, color: T.ashDim }}>{notice.message}</p>
          </>
        ) : isGift ? (
          <>
            <div className="text-[15px] font-semibold mb-1" style={{ ...display, color: T.ash }}>You've got a free entry!</div>
            <p className="text-[13px] mb-3 px-3 py-2.5" style={{ ...body, color: T.ash, background: T.tintGood, borderRadius: T.rTight }}>
              <strong>{notice.fieldName || "A field"}</strong> gave you one free entry, good for any one event there{expiresLabel ? <> until <strong>{expiresLabel}</strong></> : ""}. It'll show up as an option when you book.
            </p>
            {notice.note && (
              <p className="text-[13px] mb-4 italic" style={{ ...body, color: T.ashDim }}>"{notice.note}"</p>
            )}
            {!notice.note && <div className="mb-1" />}
          </>
        ) : isGrant ? (
          <>
            <div className="text-[15px] font-semibold mb-1" style={{ ...display, color: T.ash }}>You've received a voucher</div>
            <p className="text-[13px] mb-4 px-3 py-2.5" style={{ ...body, color: T.ash, background: T.tintGood, borderRadius: T.rTight }}>
              You've received a <strong>${amount % 1 === 0 ? amount : amount.toFixed(2)} voucher</strong> for {notice.fieldName || "this field"} — good for a future event there.
            </p>
          </>
        ) : (
          <>
            <div className="text-[15px] font-semibold mb-1" style={{ ...display, color: T.ash }}>Event canceled</div>
            <p className="text-[13px] mb-3" style={{ ...body, color: T.ashDim }}>
              "{notice.eventTitle || "An event"}" at {notice.fieldName || "the field"} was canceled by the field owner.
            </p>
            {isFreeEntryBack ? (
              <p className="text-[13px] mb-4 px-3 py-2.5" style={{ ...body, color: T.ash, background: T.tintGood, borderRadius: T.rTight }}>
                Your <strong>free entry</strong> is back — use it for a future event at {notice.fieldName || "this field"}.
              </p>
            ) : amount != null ? (
              <p className="text-[13px] mb-4 px-3 py-2.5" style={{ ...body, color: T.ash, background: T.tintGood, borderRadius: T.rTight }}>
                You've received a <strong>${amount % 1 === 0 ? amount : amount.toFixed(2)} voucher</strong>, good for a future event at {notice.fieldName || "this field"}.
              </p>
            ) : notice.teamTicket ? (
              <p className="text-[12px] mb-4" style={{ ...body, color: T.ashFaint }}>
                {notice.purchasedByCallsign || "The player"} bought this ticket for you, so the voucher went to them.
              </p>
            ) : (
              <p className="text-[12px] mb-4" style={{ ...body, color: T.ashFaint }}>
                This was a free reservation, so there's nothing further to settle.
              </p>
            )}
          </>
        )}
        <button
          onClick={handleDismiss}
          disabled={dismissing}
          className="w-full py-2.5 text-[13px] font-semibold"
          style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill, boxShadow: T.shadowSm, opacity: dismissing ? 0.6 : 1 }}
        >
          {dismissing ? "…" : "Got it"}
        </button>
      </div>
    </div>
  );
}

function PatchUnlockedOverlay({ unseenPatches, user, markPatchSeen }) {
  const { T, display, body, mono } = useTheme();
  const [index, setIndex] = useState(0);
  const [advancing, setAdvancing] = useState(false);

  if (unseenPatches.length === 0) return null;
  const safeIndex = Math.min(index, unseenPatches.length - 1);
  const current = unseenPatches[safeIndex];
  const isLast = safeIndex === unseenPatches.length - 1;

  const handleNext = async () => {
    setAdvancing(true);
    try {
      // Child Patches: a child's unlock is marked seen in their childPatches.
      await markPatchSeen(user.uid, current.id, current);
      setIndex((i) => i + 1);
    } catch (err) {
      console.error("markPatchSeen failed:", err);
    } finally {
      setAdvancing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 flex flex-col items-center justify-center px-8"
      style={{ background: T.overlayFill, zIndex: 3000, animation: "patchOverlayIn 0.3s ease-out" }}
    >
      <style>{PATCH_UNLOCK_KEYFRAMES}</style>

      {unseenPatches.length > 1 && (
        <div className="text-[12px] font-semibold mb-4" style={{ ...mono, color: "rgba(255,255,255,0.55)", letterSpacing: "0.1em" }}>
          {safeIndex + 1} OF {unseenPatches.length}
        </div>
      )}

      <div className="relative mb-7" style={{ animation: "patchGlow 2.4s ease-in-out infinite" }}>
        <div style={{ position: "absolute", inset: -40, background: "radial-gradient(circle, rgba(255,255,255,0.22) 0%, transparent 70%)", borderRadius: "50%" }} />
        <img
          key={`${current._depId || ""}:${current.id}`}
          src={current.imageUrl}
          alt={current.name}
          style={{ width: 180, height: 180, objectFit: "contain", position: "relative", animation: "patchPop 0.55s cubic-bezier(0.34,1.56,0.64,1)" }}
        />
      </div>

      <div className="text-[13px] font-bold mb-2 text-center" style={{ ...mono, color: "#F2C94C", letterSpacing: "0.14em" }}>{current._childCallsign ? `✦ ${current._childCallsign.toUpperCase()} UNLOCKED A PATCH ✦` : "✦ PATCH UNLOCKED ✦"}</div>
      <div className="text-[24px] font-bold text-center px-2" style={{ ...display, color: "#FFFFFF", lineHeight: 1.3 }}>{splitPatchDisplay(current).title}</div>
      {splitPatchDisplay(current).subtitle && (
        <div className="text-[14px] text-center mb-9 px-6 mt-2" style={{ ...body, color: "rgba(255,255,255,0.75)" }}>{splitPatchDisplay(current).subtitle}</div>
      )}
      {!splitPatchDisplay(current).subtitle && <div className="mb-9" />}

      <button
        onClick={handleNext}
        disabled={advancing}
        className="px-9 py-3.5 font-semibold text-[14px] transition-transform duration-100 active:scale-95"
        style={{ ...display, background: T.overlayBtnFill, color: T.overlayBtnText, borderRadius: 999, opacity: advancing ? 0.7 : 1 }}
      >
        {advancing ? "…" : isLast ? "Awesome!" : "Next →"}
      </button>
    </div>
  );
}

// "RealSim has new questions for Operation Black Mire" (Phase B3). Shown
// once per app open; Later hides it until the next open. The booking's
// "Your answers" card keeps showing what's left either way.
function NewQuestionsPrompt({ ev, count, onAnswer, onLater }) {
  const { T, display, body } = useTheme();
  return (
    <div className="fixed inset-0 flex items-center justify-center px-6" style={{ background: "rgba(0,0,0,0.5)", zIndex: 1600 }}>
      <div className="w-full max-w-sm p-5" style={{ background: T.panel, borderRadius: T.rCard, boxShadow: T.shadowFloat }}>
        <div className="text-[16px] font-semibold mb-2" style={{ ...display, color: T.ash }}>
          {ev.hostName || "The organizer"} has new questions for {ev.title}
        </div>
        <p className="text-[13px] mb-4" style={{ ...body, color: T.ashDim }}>
          {count} {count === 1 ? "answer is" : "answers are"} still needed on your booking. It only takes a minute.
        </p>
        <div className="flex gap-2">
          <button onClick={onLater} className="flex-1 py-3 text-[13px] font-medium" style={{ ...body, border: `1px solid ${T.line}`, color: T.ashDim, borderRadius: T.rPill }}>Later</button>
          <button onClick={onAnswer} className="flex-1 py-3 text-[13px] font-semibold" style={{ ...display, background: T.cta, color: T.inverse, borderRadius: T.rPill }}>Answer now</button>
        </div>
      </div>
    </div>
  );
}

// Keep your place across a reload (2026-12-18, Michael): the update toast,
// pull-to-refresh or iOS reloading the PWA used to drop players back on
// Explore. Navigation is React state, so the current screen stack, the open
// event/field/team/player and the tab choices are saved to sessionStorage
// (survives a reload of this tab, cleared when the app is fully closed) and
// read back on load. A link in the URL (?event=, ?field=, ...) always wins.
// Screens that need something a reload can't bring back (camera scanners,
// another player's deck) are dropped, along with anything after them.
const NAV_KEY = "atlas-nav-v1";
const NAV_MAX_AGE_MS = 12 * 60 * 60 * 1000;
const NAV_RESTORABLE = new Set(["home", "favorites", "schedule", "inbox", "profile", "event", "field", "organizer", "team", "player", "settings", "account", "appearance", "childProfiles", "patches", "myCard", "activeAchievements", "yearInReview", "miniGames", "notifications"]);
function readSavedNav() {
  try {
    const raw = sessionStorage.getItem(NAV_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || typeof s !== "object" || !Array.isArray(s.stack) || !(Date.now() - (s.at || 0) < NAV_MAX_AGE_MS)) return null;
    const needs = { event: s.activeEventId, field: s.activeFieldId, organizer: s.activeHostId, team: s.activeTeamId, player: s.activePlayerId };
    const stack = [];
    for (const name of s.stack) {
      if (typeof name !== "string" || !NAV_RESTORABLE.has(name)) break;
      if (name in needs && !(typeof needs[name] === "string" && needs[name])) break;
      stack.push(name);
    }
    if (!stack.length) return null;
    const str = (v) => (typeof v === "string" && v ? v : null);
    return {
      stack,
      activeEventId: str(s.activeEventId), activeFieldId: str(s.activeFieldId), activeHostId: str(s.activeHostId), activeTeamId: str(s.activeTeamId), activePlayerId: str(s.activePlayerId),
      scheduleTab: str(s.scheduleTab), socialTab: str(s.socialTab),
      homeActiveCat: str(s.homeActiveCat), homeViewMode: str(s.homeViewMode), homeSearch: typeof s.homeSearch === "string" ? s.homeSearch.slice(0, 100) : "",
    };
  } catch {
    return null;
  }
}

function AppShell() {
  const { T, display, body, mono } = useTheme();
  const { needRefresh, refreshNow } = useSWUpdate();
  // The same proven fix from the owner app, ported over rather than
  // rediscovered — a real WebKit bug can corrupt this PWA's own
  // window.innerHeight/visualViewport.height after visiting an external
  // site (Stripe) and returning, even when this app's own tab never
  // navigates away itself (opening a sibling tab can still be enough to
  // trigger a milder version of the same corruption). This remembers the
  // largest height ever genuinely observed this session — from before any
  // redirect could corrupt anything — since the bug only ever shrinks the
  // reported value, never grows it.
  useEffect(() => {
    // Real report, 2026-10-06: on desktop (Opera GX) the bottom nav vanished.
    // The never-shrink cache below is only right for the phone WebKit bug it
    // was built for. On a desktop browser the viewport legitimately gets
    // smaller (window resize, zoom, fullscreen/F11 off, devtools or a browser
    // sidebar opening), and html/body/#root are position:fixed with
    // overflow:hidden at this height, so a stale larger value pushes the
    // bottom of the app, nav included, below the visible window with no way
    // to scroll to it. sessionStorage survives a reload, so even refreshing
    // didn't clear it. Desktop now always uses the live height.
    const isPhone = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
    const setRealHeight = () => {
      const current = window.visualViewport ? window.visualViewport.height : window.innerHeight;
      let real = current;
      try {
        if (isPhone) {
          const cached = parseInt(sessionStorage.getItem("atlas-known-good-height") || "0", 10);
          real = Math.max(current, cached);
          sessionStorage.setItem("atlas-known-good-height", String(real));
        } else {
          sessionStorage.removeItem("atlas-known-good-height");
        }
      } catch {
        // Storage blocked — fall back to the live height.
      }
      document.documentElement.style.setProperty("--real-screen-height", `${real}px`);
    };
    setRealHeight();
    window.visualViewport?.addEventListener("resize", setRealHeight);
    window.addEventListener("resize", setRealHeight);
    return () => {
      window.visualViewport?.removeEventListener("resize", setRealHeight);
      window.removeEventListener("resize", setRealHeight);
    };
  }, []);

  // Only gates on phones — desktop/tablet browsers don't have the same
  // "installed app vs. browser tab" distinction that matters here, and a
  // hard gate there would just block legitimate desktop access for no
  // reason. iOS/Android detection is a simple, standard user-agent check;
  // display-mode:standalone (and iOS's older navigator.standalone) is the
  // real signal for "already installed."
  const [installGate, setInstallGate] = useState(null); // null = checking, false = not needed, "ios" | "android" = needs install
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(null);

  useEffect(() => {
    const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
    const ua = navigator.userAgent;
    const isIOS = /iPhone|iPad|iPod/i.test(ua);
    const isAndroid = /Android/i.test(ua);

    if (isStandalone || (!isIOS && !isAndroid)) {
      setInstallGate(false);
      return;
    }
    setInstallGate(isIOS ? "ios" : "android");

    const handler = (e) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const { fields, loading: fieldsLoading } = useFields();
  const claimedFieldIds = useMemo(() => new Set(fields.filter((f) => f.ownerId).map((f) => f.id)), [fields]);
  // App-load reads (code review item 4, 2026-12-06): upcoming events are
  // live; anything older comes from the event store, read once by id for
  // whatever this player actually needs (requested further down).
  const { events: upcomingEvents, loading: eventsLoading } = useUpcomingEvents();
  const storedEvents = useStoredEvents();
  const upcomingEventIds = useMemo(() => new Set(upcomingEvents.map((e) => e.id)), [upcomingEvents]);
  const allEvents = useMemo(
    () => [...upcomingEvents, ...storedEvents.filter((e) => !upcomingEventIds.has(e.id))],
    [upcomingEvents, storedEvents, upcomingEventIds]
  );
  // Delisted fields (status "delisted", 2026-11-16): their events stay in
  // Firestore but are dropped here so they never surface anywhere in the app.
  // No price at unclaimed fields (2026-12-29, _unclaimedNoPrice) is flagged
  // the same way, through isPriceHidden.
  // Price TBA at claimed fields without payouts (2026-12-29): flagged here,
  // once, so every card, list, map and detail view picks it up through
  // isPriceTBA. Client-only key; nothing writes events back from this list.
  const listedEvents = useMemo(() => {
    const delisted = new Set(fields.filter((f) => f.status === "delisted").map((f) => f.id));
    const byId = new Map(fields.map((f) => [f.id, f]));
    const shown = delisted.size ? allEvents.filter((e) => !delisted.has(e.fieldId)) : allEvents;
    return shown.map((e) => {
      const f = byId.get(e.fieldId);
      if (unclaimedFieldNoPrice(e, f, fieldsLoading)) return { ...e, _unclaimedNoPrice: true };
      return noPayoutsPriceTBA(e, f) ? { ...e, _noPayoutsTBA: true } : e;
    });
  }, [allEvents, fields, fieldsLoading]);
  const { user, profile, authLoading, signUp, signIn, signInWithGoogle, sendPasswordReset, signOut, updateProfileFields, changePassword, uploadAvatar, setCardCrop, updateLanguage, deleteAccount, deactivateAccount, acceptTerms, completeOnboarding, sendVerificationEmail, syncEmailVerification } = useAuth();
  // Test organizer events (2026-11-23) only exist for TEST_VIEWER_UIDS. Every
  // list, search, map and detail view reads this one list, so they vanish
  // everywhere for everyone else.
  const events = useMemo(
    () => (isTestViewer(user?.uid) ? listedEvents : listedEvents.filter((e) => e.testEvent !== true)),
    [listedEvents, user?.uid]
  );
  const { favorites, favoritesLoading, isFavorited, toggleFavorite } = useFavorites(user?.uid, profile);
  const { dependents, graduatedDependents, dependentsLoading, addDependent, updateDependent, deleteDependent } = useDependents(user?.uid);
  const childGraduations = useChildGraduations(user?.uid);
  // Public Child Profiles: { depId: publicId } for this parent's public kids.
  const childPublicIds = useChildPublicPointers(user?.uid);
  const publicChildren = useMemo(
    () => dependents.filter((d) => childPublicIds[d.id]).map((d) => ({ depId: d.id, publicId: childPublicIds[d.id], callsign: d.callsign, avatar: d.avatar, avatarUrl: d.avatarUrl || null })),
    [dependents, childPublicIds]
  );
  const activeDependentIds = useMemo(() => dependents.map((d) => d.id), [dependents]);
  const { patches, patchesLoading, grantPatch, markPatchSeen, setFeaturedPatch } = usePatches(user?.uid);
  const {
    createTeam,
    joinTeam,
    leaveTeam,
    setDisplayedTeam,
    updateTeamInfo,
    setHomeField,
    updateTeamPatch,
    setMemberRole,
    removeMember,
    reconcileMembership,
    requestOfficer,
    deleteOfficerRequest,
    approveOfficerRequest,
    requestToJoin,
    deleteJoinRequest,
    approveJoinRequest,
    finishApprovedJoin,
  } = useTeamActions();
  const { friends, friendsLoading } = useFriends(user?.uid);
  const { requests: incomingRequests } = useIncomingRequests(user?.uid);
  const outgoingRequestUids = useOutgoingRequestUids(user?.uid);
  const { sendRequest, acceptRequest, declineRequest, cancelOrUnfriend } = useFriendActions();
  // Social Feed (2026-11-22): here, not in the Feed tab, so the Social badge
  // can count unseen friend activity on every screen.
  const feed = useFeed(user?.uid, profile?.feedSeenAt);
  // Follow alerts (2027-01-01).
  const { follows, followsLoading, followOf, setFollowing, setFollowEmail } = useFollows(user?.uid);
  const { notifications, notificationsLoading, unreadCount: unreadAlerts, markAllRead: markAllAlertsRead, dismiss: dismissAlert } = useNotifications(user?.uid);

  // Referral capture — a real deployed app, not a sandboxed artifact, so
  // localStorage is appropriate here: it lets the ?ref= code survive a
  // page reload or a detour through the OAuth-less sign-up form before the
  // account actually gets created.
  const [referralCode] = useState(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("ref");
    if (fromUrl) {
      localStorage.setItem("atlas_referral", fromUrl);
      return fromUrl;
    }
    return localStorage.getItem("atlas_referral") || null;
  });

  // Field deep link — a shared field URL (?field=<slug>) should open
  // straight to that field's detail screen. Read once on load, same as
  // referralCode above, and seed the nav stack with it directly so the
  // field screen is already queued up before auth/onboarding gates clear
  // (those gates render ahead of any screen check, so this just waits
  // quietly behind them rather than needing a separate redirect effect).
  const [fieldDeepLinkId] = useState(() => new URLSearchParams(window.location.search).get("field"));
  // ?organizer=<hostOwnerId> (2027-01-01): an Atlas Major organizer's page,
  // from its Share button. Same wait-behind-the-gates behavior as ?field=.
  const [organizerDeepLinkRaw] = useState(() => new URLSearchParams(window.location.search).get("organizer"));

  // Child-profile hand-over link (?graduate=<token>, Child Patches +
  // Graduation 2026-10-27). Kept like the referral code so it survives
  // sign-up and onboarding; the claim prompt shows once the child is in.
  const [graduateToken, setGraduateToken] = useState(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("graduate");
    try {
      if (fromUrl) {
        localStorage.setItem("atlas_graduate", fromUrl);
        return fromUrl;
      }
      return localStorage.getItem("atlas_graduate") || null;
    } catch {
      return fromUrl || null;
    }
  });
  const [graduatePromptHidden, setGraduatePromptHidden] = useState(false);

  // Trading cards (2026-11-08). A card QR is this app's URL with ?card=<token>,
  // so a phone camera opens the app straight to collecting. Kept briefly in
  // localStorage so it survives signing in (the code itself expires fast).
  const [cardLinkToken, setCardLinkToken] = useState(() => {
    const fromUrl = parseCardToken(window.location.search);
    try {
      if (fromUrl) {
        localStorage.setItem("atlas_card", JSON.stringify({ t: fromUrl, at: Date.now() }));
        const u = new URL(window.location.href);
        u.searchParams.delete("card");
        window.history.replaceState(null, "", u.toString());
        return fromUrl;
      }
      const saved = JSON.parse(localStorage.getItem("atlas_card") || "null");
      return saved && Date.now() - saved.at < 10 * 60 * 1000 ? saved.t : null;
    } catch {
      return fromUrl || null;
    }
  });
  const [collectedCard, setCollectedCard] = useState(null); // collectCard result
  const [cardLinkError, setCardLinkError] = useState("");
  const [deckOwnerId, setDeckOwnerId] = useState(null); // whose deck the "deck" screen shows (null = mine)
  const [deckHighlight, setDeckHighlight] = useState(null);
  const [adjustingCardPhoto, setAdjustingCardPhoto] = useState(false);
  const clearGraduateToken = () => {
    try { localStorage.removeItem("atlas_graduate"); } catch { /* storage blocked */ }
    setGraduateToken(null);
  };

  // Team event invite link (?team=<teamId>&event=<eventId>) — opens that
  // team's page on the shared event. Same wait-behind-the-gates behavior as
  // the field link, so a signed-out visitor signs in first and then lands
  // on the team.
  const [teamDeepLinkId] = useState(() => new URLSearchParams(window.location.search).get("team"));
  const [eventDeepLinkId] = useState(() => new URLSearchParams(window.location.search).get("event"));
  // ?screen=yearInReview — the Year in Review email's button (2026-12-16).
  const [reviewDeepLink] = useState(() => new URLSearchParams(window.location.search).get("screen") === "yearInReview");
  useEffect(() => {
    if (!reviewDeepLink) return;
    const u = new URL(window.location.href);
    u.searchParams.delete("screen");
    window.history.replaceState(window.history.state, "", u.toString());
  }, [reviewDeepLink]);

  // A plain ?event=<id> (no team) opens that event's page — used by the
  // Team Bookings "a ticket is waiting for you" email (2026-11-05).
  const soloEventDeepLinkId = !fieldDeepLinkId && !teamDeepLinkId ? eventDeepLinkId : null;
  const organizerDeepLinkId = !fieldDeepLinkId && !teamDeepLinkId && !eventDeepLinkId && typeof organizerDeepLinkRaw === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(organizerDeepLinkRaw) ? organizerDeepLinkRaw : null;
  // Where the player was before a reload; ignored when the URL is a link.
  const [savedNav] = useState(() => (fieldDeepLinkId || teamDeepLinkId || eventDeepLinkId || organizerDeepLinkId || reviewDeepLink ? null : readSavedNav()));
  const [stack, setStack] = useState(() => (fieldDeepLinkId ? ["home", "field"] : teamDeepLinkId ? ["home", "team"] : soloEventDeepLinkId ? ["home", "event"] : organizerDeepLinkId ? ["home", "organizer"] : reviewDeepLink ? ["home", "yearInReview"] : savedNav ? savedNav.stack : ["home"]));
  const previewFrom = useRef(null); // where a perk preview started
  const eventDraft = useRef(null); // a half-filled ticket to hand back to the event page
  const [activeEventId, setActiveEventId] = useState(() => soloEventDeepLinkId || savedNav?.activeEventId || null);
  const [activeFieldId, setActiveFieldId] = useState(() => fieldDeepLinkId || savedNav?.activeFieldId || null);
  // The Atlas Major organizer page's organizer: an owner uid (hostOwnerId).
  const [activeHostId, setActiveHostId] = useState(() => organizerDeepLinkId || savedNav?.activeHostId || null);
  const [activeTeamId, setActiveTeamId] = useState(() => (!fieldDeepLinkId && teamDeepLinkId) || savedNav?.activeTeamId || null);
  const [activePlayerId, setActivePlayerId] = useState(() => savedNav?.activePlayerId || null);
  const screen = stack[stack.length - 1];

  // Explore (Home) screen filter/view state — owned here rather than
  // inside HomeScreen, because HomeScreen unmounts whenever the player
  // drills into a field or event (screen leaves "home") and remounts
  // fresh on the way back. Living here means category, view mode
  // (list/fields/map), state selector, nearby toggle, search text, and
  // the advanced filters all survive drill-down navigation exactly like
  // activeFieldId etc. already do above, instead of silently resetting.
  const [homeSearch, setHomeSearch] = useState(() => savedNav?.homeSearch || "");
  const [homeActiveCat, setHomeActiveCat] = useState(() => savedNav?.homeActiveCat || "Featured");
  const [homeViewMode, setHomeViewMode] = useState(() => savedNav?.homeViewMode || "list");
  const [homeActiveTodayOnly, setHomeActiveTodayOnly] = useState(false);
  const [homeNearbyOnly, setHomeNearbyOnly] = useState(false);
  const [homeUserLocation, setHomeUserLocation] = useState(null);
  const [homeLocationStatus, setHomeLocationStatus] = useState("idle");
  const [homeSelectedState, setHomeSelectedState] = useState(null);
  const [homeStateDetectAttempted, setHomeStateDetectAttempted] = useState(false);
  const [homeDateFrom, setHomeDateFrom] = useState("");
  const [homeDateTo, setHomeDateTo] = useState("");
  const [homeMaxPrice, setHomeMaxPrice] = useState(null);
  const [homeRadiusMiles, setHomeRadiusMiles] = useState(NEARBY_RADIUS_MILES);
  const [homeSortBy, setHomeSortBy] = useState("date");
  const [scheduleTab, setScheduleTab] = useState(() => savedNav?.scheduleTab || "interested"); // booked | interested | past — see ScheduleScreen
  const [socialTab, setSocialTab] = useState(() => savedNav?.socialTab || "feed"); // feed | friends | teams — see SocialScreen (Feed is the landing tab, 2026-11-22)

  const openPlayer = (uid) => {
    setActivePlayerId(uid);
    push("player");
  };

  const push = (s) => setStack((prev) => [...prev, s]);
  const pop = () => setStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  const goTab = (tab) => setStack([tab]);
  useEffect(() => {
    try {
      sessionStorage.setItem(NAV_KEY, JSON.stringify({
        at: Date.now(), stack, activeEventId, activeFieldId, activeHostId, activeTeamId, activePlayerId,
        scheduleTab, socialTab, homeActiveCat, homeViewMode, homeSearch,
      }));
    } catch { /* storage off (private mode): a reload just starts on Explore */ }
  }, [stack, activeEventId, activeFieldId, activeHostId, activeTeamId, activePlayerId, scheduleTab, socialTab, homeActiveCat, homeViewMode, homeSearch]);

  // Android hardware/gesture back button support. Navigation here is pure
  // React state (the `stack` above), so the browser had no history entries
  // of its own — pressing Android's back button found nothing to go back to
  // and closed the installed PWA outright. Fix: whenever the player is
  // anywhere other than the Home tab root, keep exactly ONE "guard" history
  // entry on top of the browser history. Back consumes that guard (firing
  // popstate) and we translate it into an in-app back: pop the stack, or
  // from the root of another tab, return to Home. Only from Home root does
  // back fall through to the OS and leave the app, as Android users expect.
  // The guard is re-added after each pop while still off-root, and quietly
  // removed (ignored popstate) when the in-app back arrow / goTab("home")
  // returns to root, so no extra dead back-presses build up.
  const historyGuardRef = useRef(false);
  const ignoreNextPopRef = useRef(false);
  useEffect(() => {
    const atRoot = stack.length === 1 && stack[0] === "home";
    if (!atRoot && !historyGuardRef.current) {
      window.history.pushState({ atlasGuard: true }, "");
      historyGuardRef.current = true;
    } else if (atRoot && historyGuardRef.current) {
      historyGuardRef.current = false;
      ignoreNextPopRef.current = true;
      window.history.back();
    }
  }, [stack]);
  useEffect(() => {
    const onPop = () => {
      if (ignoreNextPopRef.current) {
        ignoreNextPopRef.current = false;
        return;
      }
      historyGuardRef.current = false; // the guard entry was just consumed
      setStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev[0] !== "home" ? ["home"] : prev));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const activeEvent = events.find((e) => e.id === activeEventId) || null;
  const { signature, signedDependentIds, signedAbsentDependentIds, venueSignature, signedVenueDependentIds, signWaiver, signAbsentAck } = useWaiverSignature(user?.uid, activeEvent?.id);
  const { booking: myBooking, bookingLoading: myBookingLoading } = useMyBooking(user?.uid, activeEvent?.id);
  // Team Bookings (2026-11-05): tickets waiting for / held by this player,
  // and the ones they bought for the open event.
  const { holdings: ticketHoldings } = useMyTicketHoldings(user?.uid);
  const myEventTeamTickets = useMyEventTeamTickets(user?.uid, activeEvent?.id);
  const { bookings: whosGoing, bookingsLoading: whosGoingLoading } = useEventBookings(activeEvent?.id);
  const { interested: whosInterested, interestedLoading: whosInterestedLoading } = useEventInterested(activeEvent?.id);
  const { bookings: myBookings, bookingsLoading: myBookingsLoading } = useMyBookings(user?.uid);
  // Older events this player needs (item 4, 2026-12-06): their bookings,
  // saved events and the open/deep-linked event. Patch and achievement
  // grants below wait for myHistoryEventsReady so they never run on a
  // partial history.
  const myNeededEventIds = useMemo(
    () => [
      ...myBookings.map((b) => b.eventId),
      ...favorites.filter((f) => f.type === "event").map((f) => f.refId),
      activeEventId,
      eventDeepLinkId,
    ].filter((id) => id && !upcomingEventIds.has(id)),
    [myBookings, favorites, activeEventId, eventDeepLinkId, upcomingEventIds]
  );
  const myHistoryEventsReady = useRequestEvents(myNeededEventIds) && !eventsLoading;
  // Phase B3 (2026-12-09): once per app open, if an upcoming Major you're
  // booked on has required questions you haven't answered (the organizer
  // added some, or a draft went missing), ask: Answer now / Later.
  const [answersPrompt, setAnswersPrompt] = useState(null); // { ev, count }
  const answersPromptChecked = useRef(false);
  useEffect(() => {
    if (answersPromptChecked.current || !user || myBookingsLoading || !myHistoryEventsReady) return;
    answersPromptChecked.current = true;
    const today = localDateStr();
    // isTest: internal bookings (hosts, Atlas admins, rehearsals) are never
    // asked for registration answers (2026-12-29).
    const candidates = myBookings
      .filter((b) => !b.isTest)
      .map((b) => events.find((e) => e.id === b.eventId))
      .filter((e) => e && e.isMajor && !e.canceled && (e.endDate || e.date) >= today && registrationHasRequired(e.registration));
    if (candidates.length === 0) return;
    (async () => {
      for (const ev of candidates) {
        const { booking, regs, detailIds } = await fetchMyAnswers(ev.id, user.uid);
        if (!booking) continue;
        const groups = (Array.isArray(ev.selectionGroups) ? ev.selectionGroups : []).filter((g) => g && g.id && Array.isArray(g.choices));
        const count = bookingTicketKeys(booking, detailIds)
          .reduce((s, k) => s + missingForTicket(ev.registration, ticketCtxFromBooking(booking, k, groups), regs[k]?.answers).length, 0);
        if (count > 0) { setAnswersPrompt({ ev, count }); return; }
      }
    })().catch((err) => console.error("answers prompt check failed:", err.code || err.message || err));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, myBookingsLoading, myHistoryEventsReady]);
  const { bookEvent, cancelBooking, createBookingCheckout } = useBookingActions();
  const { vouchers: myVouchers } = useMyVouchers(user?.uid);

  // ── Paid skins (2026-11-09) ──────────────────────────────────────────
  const { savedTheme, previewTheme, setTheme: applyLook, setPreviewTheme, syncFromAccount } = useTheme();
  const { owned: ownedSkins, loaded: ownedSkinsLoaded } = useOwnedSkins(user?.uid);
  const [skinSheetReq, setSkinSheetReq] = useState(null); // { skinIds } | { bundle: collection id }
  const [equipBusy, setEquipBusy] = useState(false);
  const [equipError, setEquipError] = useState("");
  // The account's saved look wins over this device's copy. An account
  // with none yet (everyone before skins) keeps the device look and gets
  // it copied up — unless it's a paid skin this account doesn't own.
  useEffect(() => {
    if (!user || !profile) return;
    const acct = profile.appearance;
    if (acct === "light" || acct === "dark" || isPaidSkin(acct)) {
      syncFromAccount(acct);
      return;
    }
    if (!ownedSkinsLoaded) return;
    if (isPaidSkin(savedTheme) && !ownedSkins.includes(savedTheme)) {
      applyLook("light");
      return;
    }
    if (savedTheme !== "light") {
      saveAppearance(user.uid, savedTheme).catch((err) => console.warn("appearance backfill:", err?.message || err));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, profile?.appearance, !!profile, ownedSkinsLoaded]);
  useEffect(() => {
    if (!user) { setPreviewTheme(null); setSkinSheetReq(null); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);
  const equipLook = async (id) => {
    if (!user) return;
    const prev = savedTheme;
    setEquipError("");
    setEquipBusy(true);
    applyLook(id);
    setPreviewTheme(null);
    try {
      await saveAppearance(user.uid, id);
    } catch (err) {
      console.error("equip look failed:", err);
      applyLook(prev);
      setEquipError("Couldn't switch looks — try again.");
    }
    setEquipBusy(false);
  };
  // "New: Skins" launch pop-up — once per account, on the Explore screen,
  // a beat after landing (see the render below for what it waits behind).
  const [skinsIntroHidden, setSkinsIntroHidden] = useState(false);
  const [skinsIntroReady, setSkinsIntroReady] = useState(false);
  const skinsIntroSeen = !!profile?.seenAnnouncements?.skinsLaunch;
  useEffect(() => {
    if (screen !== "home" || !profile || skinsIntroSeen) { setSkinsIntroReady(false); return undefined; }
    const t = setTimeout(() => setSkinsIntroReady(true), 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, !!profile, skinsIntroSeen]);
  const closeSkinsIntro = (openSkins) => {
    setSkinsIntroHidden(true);
    if (user) markAnnouncementSeen(user.uid, "skinsLaunch").catch((err) => console.warn("markAnnouncementSeen:", err?.message || err));
    if (openSkins) push("appearance");
  };
  // Mini game video splash (2026-12-29): when the app opens on Explore, once
  // per account. Same rules as the skins pop-up above, and it waits its turn:
  // a player who still has that one to see gets this the next time they open
  // the app.
  const [gameSplashReady, setGameSplashReady] = useState(false);
  const [gameSplashHidden, setGameSplashHidden] = useState(false);
  const gameSplashDue = !!profile && !profile.seenAnnouncements?.callYourHits && skinsIntroSeen && !skinsIntroHidden;
  useEffect(() => {
    if (screen !== "home" || !gameSplashDue) { setGameSplashReady(false); return undefined; }
    const t = setTimeout(() => setGameSplashReady(true), 900);
    return () => clearTimeout(t);
  }, [screen, gameSplashDue]);
  const closeGameSplash = (play) => {
    setGameSplashHidden(true);
    if (user) markAnnouncementSeen(user.uid, "callYourHits").catch((err) => console.warn("markAnnouncementSeen:", err?.message || err));
    if (play) setStack(["profile", "miniGames", "callYourHits"]);
  };
  const toggleSkinDropAlerts = (on) => {
    if (!user) return;
    setSkinDropAlerts(user.uid, on).catch((err) => console.error("skinDropAlerts:", err));
  };
  const { noticeToShow, acknowledgeNotice } = useCancellationNotices(user?.uid);
  const { redeemVoucher } = useVoucherRedemption();

  // Closes the check-in patch loop: whenever a checked-in booking's event
  // has a reward patch attached, and this player doesn't already have a
  // patch with that exact name, grant it automatically. This has to run
  // from the PLAYER's own session, not the owner's — a player's patches
  // subcollection can only ever be written by that player themselves, so
  // the owner's scan can't push a patch in directly. Same self-healing
  // idiom used for the public-profile backfill: the grant just happens
  // quietly the next time this player's own data loads.
  //
  // The same "no single moment can push a patch into someone else's
  // collection" principle also applies to the "Squad Catalyst" achievement
  // (5+ registered teammates checking into the same event) — see the
  // achievement-catalog effect below, which uses the identical self-check
  // pattern for exactly that reason.
  const grantingPatchRef = useRef(new Set());
  useEffect(() => {
    if (!user || myBookingsLoading || patchesLoading || !myHistoryEventsReady) return;
    const ownedPatchNames = new Set(patches.map((p) => p.name));

    const tryGrant = async (name, imageUrl) => {
      if (ownedPatchNames.has(name) || grantingPatchRef.current.has(name)) return;
      grantingPatchRef.current.add(name);
      try {
        await grantPatch(user.uid, name, imageUrl);
      } catch (err) {
        console.error("patch grant failed:", err);
      } finally {
        grantingPatchRef.current.delete(name);
      }
    };

    myBookings.forEach((booking) => {
      if (!booking.checkedIn) return;
      if (!isPlayedBooking(booking)) return; // child-only booking — the parent didn't play
      const event = events.find((e) => e.id === booking.eventId);
      if (!event) return;

      if (event.checkInPatch?.imageUrl) {
        tryGrant(event.checkInPatch.name, event.checkInPatch.imageUrl);
      }
    });
  }, [user, myBookings, myBookingsLoading, events, patches, patchesLoading, myHistoryEventsReady]);

  // The admin-defined achievement catalog — same self-healing grant idiom
  // as above, just evaluated against a much broader rule set (referral
  // counts, lifetime totals, distinct fields/states, weekend streaks,
  // etc.) instead of a single event's attached reward. Shares the same
  // grantingPatchRef so a patch never gets double-submitted regardless of
  // which of the two effects found it first.
  const { catalog: achievementCatalog, catalogLoading: achievementCatalogLoading } = useAchievementCatalog();

  // Owner-built field patches (2026-10-27): loaded for every field this
  // player has checked in at (unlocks + Active Achievements) and for the
  // field page that's open (its "Unlockable patches here" strip).
  const playedFieldIds = useMemo(() => {
    const ids = new Set();
    myBookings.forEach((b) => {
      if (!b.checkedIn) return;
      const ev = events.find((e) => e.id === b.eventId);
      if (ev?.fieldId) ids.add(ev.fieldId);
    });
    return [...ids];
  }, [myBookings, events]);
  const fieldPatchFieldIds = useMemo(
    () => (activeFieldId ? [...playedFieldIds, activeFieldId] : playedFieldIds),
    [playedFieldIds, activeFieldId]
  );
  const { byField: fieldPatchesByField, fieldPatchesLoading } = useFieldPatches(fieldPatchFieldIds);
  // Catalog + field patches in one list, field ones in catalog shape. Only
  // fields the player has played at feed unlocks/progress; the open field
  // page reads fieldPatchesByField directly.
  const playedFieldEnginePatches = useMemo(
    () => playedFieldIds.flatMap((fid) => (fieldPatchesByField[fid] || []).map((fp) => fieldPatchToEnginePatch(fid, fp))),
    [playedFieldIds, fieldPatchesByField]
  );
  // Catalog patches dedupe by name (legacy, matches grantPatch's name-slug
  // ids); field patches by their own grantDocId, since owner-chosen names
  // can collide across fields.
  const ownsPatch = useCallback(
    (patch) => (patch.grantDocId ? patches.some((p) => p.id === patch.grantDocId) : patches.some((p) => p.name === patch.name)),
    [patches]
  );
  // The open field page's own patches (active only) for its strip: every
  // one is listed, with progress for un-earned ones (manual-only patches
  // have no progress paths).
  const activeFieldPatchRows = useMemo(() => {
    if (!activeFieldId) return [];
    const list = (fieldPatchesByField[activeFieldId] || [])
      .filter((fp) => fp.active !== false)
      .map((fp) => fieldPatchToEnginePatch(activeFieldId, fp));
    const progress = achievementProgress({
      patches: list,
      isOwned: () => false,
      myBookings: myBookings.filter(isPlayedBooking),
      events,
      fields,
      profile,
      US_STATES,
    });
    return list.map((patch) => ({
      patch,
      owned: ownsPatch(patch),
      paths: progress.find((r) => r.patch.grantDocId === patch.grantDocId)?.paths || [],
    }));
  }, [activeFieldId, fieldPatchesByField, myBookings, events, fields, profile, ownsPatch]);
  const activeAchievementRows = useMemo(
    () => achievementProgress({
      patches: [...achievementCatalog, ...playedFieldEnginePatches],
      isOwned: ownsPatch,
      myBookings: myBookings.filter(isPlayedBooking),
      events,
      fields,
      profile,
      US_STATES,
    }),
    [achievementCatalog, playedFieldEnginePatches, ownsPatch, myBookings, events, fields, profile]
  );

  // Call Your Hits patches (2026-12-30) for the Mini Games screen, easiest
  // first, earned ones included.
  const miniGamePatchRows = useMemo(() => {
    const list = achievementCatalog.filter((p) => p.trigger?.game === "callYourHits");
    const rows = achievementProgress({ patches: list, isOwned: () => false, myBookings: [], events: [], fields: [], profile, US_STATES });
    return rows
      .map((r) => ({ patch: r.patch, owned: ownsPatch(r.patch), path: r.paths[0] }))
      .sort((a, b) => a.path.target - b.path.target);
  }, [achievementCatalog, profile, ownsPatch]);

  useEffect(() => {
    if (!user || myBookingsLoading || patchesLoading || achievementCatalogLoading || fieldPatchesLoading || !myHistoryEventsReady) return;
    evaluateAchievements({
      catalog: [...achievementCatalog, ...playedFieldEnginePatches],
      // Child-only bookings (parent didn't play) earn the parent nothing.
      myBookings: myBookings.filter(isPlayedBooking),
      events,
      fields,
      profile,
      US_STATES,
    }).then((earned) => {
      earned.forEach((patch) => {
        const key = patch.grantDocId || patch.name;
        if (ownsPatch(patch) || grantingPatchRef.current.has(key)) return;
        grantingPatchRef.current.add(key);
        const opts = patch.grantDocId
          ? { docId: patch.grantDocId, extra: { fieldId: patch.fieldId, fieldPatchId: patch.fieldPatchId } }
          : {};
        grantPatch(user.uid, patch.name, patch.imageUrl, patch.details || null, opts)
          .catch((err) => console.error("achievement grant failed:", err))
          .finally(() => grantingPatchRef.current.delete(key));
      });
    }).catch((err) => console.error("achievement evaluation failed:", err));
  }, [user, myBookings, myBookingsLoading, events, fields, patches, patchesLoading, profile, achievementCatalog, achievementCatalogLoading, playedFieldEnginePatches, fieldPatchesLoading, ownsPatch, myHistoryEventsReady]);

  // ── Child Patches (2026-10-27) ──────────────────────────────────────────
  // Each active child profile earns patches from the games it was checked in
  // to, granted from the parent's session with the same self-heal idiom as
  // the two effects above (a child can't sign in to grant their own). Their
  // games come from the parent's family bookings + each booking's private
  // attendeeDetails, so kids who've played since Child Profiles launched
  // earn retroactively. Account-only triggers are dropped (childEligiblePatch).
  // Field patches: the parent's playedFieldIds already includes every field
  // a child played at (it reads all checked-in bookings, child-only ones too).
  const { childPatchesByDep, childPatchesLoading } = useChildPatches(user?.uid, activeDependentIds);
  const { childHistoryByDep, childHistoryLoading } = useChildHistory(user?.uid, myBookings, activeDependentIds, myBookingsLoading);
  const childNeededEventIds = useMemo(
    () => Object.values(childHistoryByDep || {}).flat().map((b) => b.eventId).filter((id) => id && !upcomingEventIds.has(id)),
    [childHistoryByDep, upcomingEventIds]
  );
  const childHistoryEventsReady = useRequestEvents(childNeededEventIds) && !eventsLoading;
  const childCatalog = useMemo(
    () => [...achievementCatalog, ...playedFieldEnginePatches].map(childEligiblePatch).filter((p) => p.rules.length > 0),
    [achievementCatalog, playedFieldEnginePatches]
  );
  const grantingChildRef = useRef(new Set());
  useEffect(() => {
    if (!user || activeDependentIds.length === 0) return;
    if (childPatchesLoading || childHistoryLoading || achievementCatalogLoading || fieldPatchesLoading || !childHistoryEventsReady) return;
    activeDependentIds.forEach((depId) => {
      const owned = childPatchesByDep[depId] || [];
      const history = childHistoryByDep[depId] || [];
      if (history.length === 0) return;
      const ownsChild = (patch) => (patch.grantDocId ? owned.some((p) => p.id === patch.grantDocId) : owned.some((p) => p.name === patch.name));
      const tryGrant = (patch) => {
        const key = `${depId}:${patch.grantDocId || patch.name}`;
        if (ownsChild(patch) || grantingChildRef.current.has(key)) return;
        grantingChildRef.current.add(key);
        const opts = patch.grantDocId
          ? { docId: patch.grantDocId, extra: { fieldId: patch.fieldId, fieldPatchId: patch.fieldPatchId } }
          : {};
        grantChildPatch(user.uid, depId, patch.name, patch.imageUrl, patch.details || null, opts)
          .catch((err) => console.error("child patch grant failed:", err))
          .finally(() => grantingChildRef.current.delete(key));
      };
      history.forEach((b) => {
        if (!b.checkedIn) return;
        const event = events.find((e) => e.id === b.eventId);
        if (event?.checkInPatch?.imageUrl) tryGrant({ name: event.checkInPatch.name, imageUrl: event.checkInPatch.imageUrl });
      });
      evaluateAchievements({ catalog: childCatalog, myBookings: history, events, fields, profile: {}, US_STATES })
        .then((earned) => earned.forEach(tryGrant))
        .catch((err) => console.error("child achievement evaluation failed:", err));
    });
  }, [user, activeDependentIds, childPatchesByDep, childPatchesLoading, childHistoryByDep, childHistoryLoading, achievementCatalogLoading, fieldPatchesLoading, childCatalog, events, fields, childHistoryEventsReady]);

  // A child's new unlocks share the parent's unlock overlay, labeled with
  // the child's callsign.
  const unseenForOverlay = useMemo(() => [
    ...patches.filter((p) => p.seen === false),
    ...dependents.flatMap((d) => (childPatchesByDep[d.id] || [])
      .filter((p) => p.seen === false)
      .map((p) => ({ ...p, _depId: d.id, _childCallsign: d.callsign || "Your child" }))),
  ], [patches, dependents, childPatchesByDep]);
  const markOverlaySeen = useCallback(
    (uid, patchId, item) => (item?._depId ? markChildPatchSeen(uid, item._depId, patchId) : markPatchSeen(uid, patchId)),
    [markPatchSeen]
  );

  // featuredPatch is denormalized onto users/{uid} and publicProfiles/{uid},
  // which only the player can write. If an admin removes the patch it points
  // at, clear it here on the player's next load so their callsign stops
  // showing a patch they no longer own.
  useEffect(() => {
    if (!user || patchesLoading || !profile?.featuredPatch) return;
    const stillOwned = patches.some((p) => p.name === profile.featuredPatch.name);
    if (!stillOwned) {
      setFeaturedPatch(user.uid, null).catch((err) => console.error("clearing stale featured patch failed:", err));
    }
  }, [user, patches, patchesLoading, profile?.featuredPatch]);

  const activeField =
    fields.find((f) => f.id === activeFieldId) ||
    (activeEvent ? fields.find((f) => f.id === activeEvent.fieldId) : null);
  // A field's page lists its own events plus Atlas Majors run there by an
  // organizer, once the link is legitimate (venueLinked: the field approved
  // it, or nobody runs the field on Atlas yet) — 2026-11-28.
  const atActiveField = (e) => e.fieldId === activeField.id || (e.isMajor === true && e.venueLinked === true && e.venueFieldId === activeField.id);
  const activeFieldEvents = activeField
    ? events
        .filter((e) => atActiveField(e) && !e.canceled && (e.endDate || e.date) >= localDateStr())
        .sort((a, b) => a.date.localeCompare(b.date))
    : [];
  // Past events load on demand, 25 at a time (item 4, 2026-12-06). Same
  // visibility rules as the app-wide list: delisted fields and test events
  // never show. Multi-day events still running are in the upcoming list.
  const fieldPast = useFieldPastEvents(activeField?.id || null);
  const activeFieldPastEvents = activeField
    ? fieldPast.events
        .filter((e) => !e.canceled && (e.endDate || e.date) < localDateStr())
        .filter((e) => isTestViewer(user?.uid) || e.testEvent !== true)
    : [];

  // Atlas Major organizer page (2027-01-01). Upcoming from the live list
  // (already filtered for test events and price flags); past read on demand.
  const onOrganizerScreen = screen === "organizer";
  // Read once per organizer; kept while the player opens one of its events
  // and comes back.
  const hostPast = useHostEvents(activeHostId);
  const organizerData = useMemo(() => {
    if (!onOrganizerScreen || !activeHostId) return null;
    const today = localDateStr();
    const mine = (e) => e.isMajor === true && e.hostOwnerId === activeHostId && !e.canceled;
    const upcoming = events.filter((e) => mine(e) && (e.endDate || e.date) >= today).sort((a, b) => a.date.localeCompare(b.date));
    const past = hostPast.events
      .filter((e) => mine(e) && (e.endDate || e.date) < today)
      .filter((e) => isTestViewer(user?.uid) || e.testEvent !== true);
    // Newest copy of the organizer's name/logo/links wins: the next upcoming
    // event, else the most recent past one (the Major app updates links on
    // upcoming events only).
    const ordered = [...upcoming, ...past];
    const fav = favorites.find((f) => f.type === "major" && f.refId === activeHostId);
    const withName = ordered.find((e) => e.hostName);
    const withLogo = ordered.find((e) => e.hostLogoUrl);
    const linkSource = ordered.find((e) => e.hostLinks) || null;
    const venueMap = new Map();
    for (const e of ordered) {
      const vname = e.venueName || e.fieldName;
      if (!vname) continue;
      const key = e.venueFieldId || `${vname}|${e.venueCity || ""}|${e.venueState || ""}`;
      if (venueMap.has(key)) continue;
      const linkedField = e.venueLinked === true && e.venueFieldId ? fields.find((f) => f.id === e.venueFieldId && f.status !== "delisted") : null;
      venueMap.set(key, { key, name: vname, place: [e.venueCity, e.venueState].filter(Boolean).join(", "), fieldId: linkedField ? linkedField.id : null });
    }
    return {
      upcoming,
      past,
      venues: [...venueMap.values()].slice(0, 8),
      info: {
        name: withName?.hostName || fav?.name || null,
        logoUrl: withLogo?.hostLogoUrl || fav?.logoUrl || null,
        links: linkSource ? orderedLinks(linkSource.hostLinks).map((l) => ({ label: l.label, url: l.url })) : [],
      },
      isTest: ordered.length > 0 && ordered.every((e) => e.testEvent === true),
    };
  }, [onOrganizerScreen, activeHostId, events, hostPast.events, favorites, fields, user?.uid]);
  // Favorites' Saved Organizers: name/logo from their live events when there
  // are any, else what was stored on the favorite when it was saved.
  const savedOrganizers = useMemo(() => {
    if (screen !== "favorites") return [];
    const today = localDateStr();
    return favorites
      .filter((f) => f.type === "major" && f.refId)
      .map((f) => {
        const theirs = events.filter((e) => e.isMajor === true && e.hostOwnerId === f.refId && !e.canceled && (e.endDate || e.date) >= today);
        const latest = theirs.find((e) => e.hostName);
        return {
          id: f.refId,
          name: latest?.hostName || f.name || null,
          logoUrl: theirs.find((e) => e.hostLogoUrl)?.hostLogoUrl || f.logoUrl || null,
          upcomingCount: theirs.length,
        };
      })
      .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
  }, [screen, favorites, events]);

  const openEvent = (ev) => {
    eventDraft.current = null;
    setActiveEventId(ev.id);
    setActiveFieldId(null); // clear any leftover field selection from a prior visit
    push("event");
  };
  const openField = (fieldOrId) => {
    setActiveFieldId(typeof fieldOrId === "string" ? fieldOrId : fieldOrId?.id || activeEvent?.fieldId);
    push("field");
  };
  const openOrganizer = (hostOwnerId) => {
    if (!hostOwnerId) return;
    setActiveHostId(hostOwnerId);
    push("organizer");
  };
  const openAccount = () => push("account");
  const openChildProfiles = () => push("childProfiles");
  const openPatches = () => push("patches");
  const openActiveAchievements = () => push("activeAchievements");
  const openYearInReview = () => push("yearInReview");
  const openSecretPatchQR = () => push("secretPatchQR");
  const [scanMode, setScanMode] = useState("any");
  const openScan = (mode = "any") => { setScanMode(mode); push("scanRedeem"); };
  const openScanRedeem = () => openScan("any");
  const openMyCard = () => push("myCard");
  const openAppearance = () => push("appearance");
  const openMiniGames = () => push("miniGames");
  const openNotifications = () => push("notifications");
  // Settings (2026-11-09): Profile's "Verify" banner opens it with the
  // verify panel already expanded; the gear opens it plain.
  const [settingsVerifyOpen, setSettingsVerifyOpen] = useState(false);
  const openSettings = (verify = false) => { setSettingsVerifyOpen(verify === true); push("settings"); };
  // Trying a skin on: the whole app switches to it and lands on Explore so
  // the player can tap around. Exit restores their saved look.
  const startSkinPreview = (id) => { previewFrom.current = null; setPreviewTheme(id); setStack(["home"]); };
  // Same, for an event's own skin (2026-12-28): Exit goes back to that event
  // with the ticket as the player left it.
  const startPerkPreview = (id, draft) => {
    previewFrom.current = { stack, eventId: activeEventId, fieldId: activeFieldId, draft };
    setPreviewTheme(id);
    setStack(["home"]);
  };
  const exitSkinPreview = () => {
    const from = previewFrom.current;
    previewFrom.current = null;
    setPreviewTheme(null);
    if (!from) { setStack(["profile", "settings", "appearance"]); return; }
    eventDraft.current = from.draft;
    setActiveEventId(from.eventId);
    setActiveFieldId(from.fieldId);
    setStack(from.stack);
  };
  const cardBetaMe = useCardBeta(user?.uid);
  const openDeck = (ownerUid = null) => { setDeckOwnerId(ownerUid); setDeckHighlight(null); push("deck"); };
  const { card: myCardForCrop } = useCardOwner("adult", adjustingCardPhoto ? user?.uid : null);
  useEffect(() => {
    if (!cardLinkToken || !user || !profile || !cardBetaMe) return;
    const t = cardLinkToken;
    setCardLinkToken(null);
    try { localStorage.removeItem("atlas_card"); } catch { /* storage blocked */ }
    collectCardCode(t).then((r) => {
      if (r.ok) setCollectedCard(r);
      else setCardLinkError(r.message);
    });
  }, [cardLinkToken, user, profile, cardBetaMe]);
  const openTeam = (teamId) => {
    setActiveTeamId(teamId);
    push("team");
  };
  const { team: activeTeam, members: activeTeamMembers, teamLoading: activeTeamLoading } = useTeam(activeTeamId);
  const { myOfficerRequest: activeTeamMyOfficerRequest } = useMyOfficerRequest(activeTeamId, user?.uid);
  const { officerRequests: activeTeamOfficerRequests } = useOfficerRequests(activeTeamId);
  const { myJoinRequest: activeTeamMyJoinRequest } = useMyJoinRequest(activeTeamId, user?.uid);
  const { joinRequests: activeTeamJoinRequests } = useJoinRequests(activeTeamId);
  const { myJoinRequests } = useMyJoinRequests(user?.uid);
  const { myTeamInvites } = useMyTeamInvites(user?.uid);

  // Team join approval: an officer's approval creates the member doc and
  // flags the request approved, but can't touch this player's own profile
  // docs. Whenever this player's app sees an approved request, it finishes
  // the join itself (teamId/teamName on their profile, then clears the
  // request). The ref stops a snapshot re-fire from starting it twice.
  const finishingJoinRef = useRef(new Set());
  useEffect(() => {
    if (!user || !profile) return;
    myJoinRequests
      .filter((r) => r.approved === true)
      .forEach((r) => {
        const key = `${r.teamId}_${r.uid}`;
        if (finishingJoinRef.current.has(key)) return;
        finishingJoinRef.current.add(key);
        finishApprovedJoin(user.uid, profile, r.teamId)
          .catch((err) => console.error("finish approved join failed:", err))
          .finally(() => finishingJoinRef.current.delete(key));
      });
  }, [myJoinRequests, user?.uid, profile?.teamId]);

  // If an officer removed this player since their last visit, their own
  // profile still points at that team — correct it once, quietly, whenever
  // they land on Social. See reconcileMembership's own comment for why this
  // is the one place that can fix it.
  useEffect(() => {
    if (screen === "inbox" && profile?.teamId) {
      reconcileMembership(user?.uid, profile.teamId);
    }
  }, [screen, profile?.teamId, user?.uid]);

  const handleLogout = async () => {
    await signOut();
    setStack(["home"]); // reset navigation so the next sign-in starts clean
  };

  // ── Desktop (2026-12-27) ─────────────────────────────────────────────
  // Schedule and Favorites show the picked item beside the list. The pick
  // is just activeEventId / activeFieldId, so everything the event and field
  // pages already load (booking, waivers, who's going, past events) follows
  // it. Nothing here runs below 1024px.
  const isDesktop = useIsDesktop();
  const scheduleReady = !myBookingsLoading && !favoritesLoading && !eventsLoading && myHistoryEventsReady;
  const deskScheduleList = useMemo(
    () => (isDesktop && screen === "schedule" ? scheduleLists({ favorites, events, myBookings })[scheduleTab] || [] : []),
    [isDesktop, screen, favorites, events, myBookings, scheduleTab]
  );
  const deskFavFields = useMemo(() => {
    if (!isDesktop || screen !== "favorites") return [];
    const ids = new Set(favorites.filter((f) => f.type === "field").map((f) => f.refId));
    return fields.filter((f) => ids.has(f.id));
  }, [isDesktop, screen, favorites, fields]);
  useEffect(() => {
    if (!isDesktop || screen !== "schedule" || !scheduleReady) return;
    if (activeFieldId) setActiveFieldId(null); // the pane's field comes from its event
    if (!deskScheduleList.some((e) => e.id === activeEventId)) setActiveEventId(deskScheduleList[0]?.id || null);
  }, [isDesktop, screen, scheduleReady, deskScheduleList, activeEventId, activeFieldId]);
  useEffect(() => {
    if (!isDesktop || screen !== "favorites" || favoritesLoading || fieldsLoading) return;
    if (!deskFavFields.some((f) => f.id === activeFieldId)) setActiveFieldId(deskFavFields[0]?.id || null);
  }, [isDesktop, screen, favoritesLoading, fieldsLoading, deskFavFields, activeFieldId]);
  const [railNow, setRailNow] = useState(() => Date.now());
  useEffect(() => {
    if (!isDesktop) return undefined;
    const id = setInterval(() => setRailNow(Date.now()), 60000);
    return () => clearInterval(id);
  }, [isDesktop]);
  const railNextGame = useMemo(
    () => (isDesktop ? findNextGame(events, myBookings, fields, railNow) : null),
    [isDesktop, events, myBookings, fields, railNow]
  );
  const railNavigate = (key) => {
    if (key === "settings") { setSettingsVerifyOpen(false); setStack(["profile", "settings"]); } else goTab(key);
  };
  const splitScreen = isDesktop && (screen === "schedule" || screen === "favorites");

  // Local only, not persisted — see WelcomeSplashScreen's own comment for
  // why that's the right call here.
  const [welcomeDismissed, setWelcomeDismissed] = useState(false);

  const eventEl = (embedded) => (
      <EventDetailScreen
        embedded={embedded}
        onEquipLook={equipLook}
        onPreviewPerk={user && profile ? startPerkPreview : null}
        restoreDraft={eventDraft.current?.eventId === activeEvent.id ? eventDraft.current : null}
        ev={activeEvent}
        field={activeField}
        venueField={activeEvent.isMajor && activeEvent.venueLinked === true && activeEvent.venueFieldId ? fields.find((f) => f.id === activeEvent.venueFieldId) || null : null}
        fieldsLoading={fieldsLoading}
        onBack={pop}
        onOpenField={() => openField(activeField)}
        favorited={isFavorited("event", activeEvent.id)}
        onToggleFavorite={() => toggleFavorite("event", activeEvent.id)}
        followingHost={activeEvent.isMajor && activeEvent.hostOwnerId ? !!followOf("major", activeEvent.hostOwnerId) : false}
        onToggleFollowHost={user && activeEvent.isMajor && activeEvent.hostOwnerId && activeEvent.testEvent !== true ? (on) => setFollowing("major", activeEvent.hostOwnerId, on, activeEvent.hostName) : null}
        onOpenOrganizer={activeEvent.isMajor && activeEvent.hostOwnerId ? () => openOrganizer(activeEvent.hostOwnerId) : null}
        user={user}
        profile={profile}
        signature={signature}
        signWaiver={signWaiver}
        dependents={dependents}
        signedDependentIds={signedDependentIds}
        signedAbsentDependentIds={signedAbsentDependentIds}
        venueSignature={venueSignature}
        signedVenueDependentIds={signedVenueDependentIds}
        signAbsentAck={signAbsentAck}
        myBooking={myBooking}
        myBookingLoading={myBookingLoading}
        whosGoing={whosGoing}
        whosGoingLoading={whosGoingLoading}
        whosInterested={whosInterested}
        friendUids={friends.map((f) => f.uid)}
        whosInterestedLoading={whosInterestedLoading}
        bookEvent={bookEvent}
        cancelBooking={cancelBooking}
        createBookingCheckout={createBookingCheckout}
        fieldVouchers={activeEvent ? myVouchers.filter((v) =>
          // Host-scoped for Atlas Major events (voucher carries hostOwnerId,
          // fieldId null); field-scoped otherwise. The !!v.fieldId guard stops
          // null === null from matching a Major voucher to every fieldless event.
          (activeEvent.hostOwnerId
            ? v.hostOwnerId === activeEvent.hostOwnerId
            : (!v.hostOwnerId && !!v.fieldId && v.fieldId === activeEvent.fieldId)) &&
          !(v.expiresAt && v.expiresAt.toDate() < new Date()) &&
          v.excludedEventId !== activeEvent.id
        ) : []}
        redeemVoucher={redeemVoucher}
        teamTicketsSlot={
          <EventTeamTickets
            ev={activeEvent}
            field={activeField}
            user={user}
            profile={profile}
            myBooking={myBooking}
            holdings={ticketHoldings}
            myTickets={myEventTeamTickets}
            dependents={dependents}
            signature={signature}
            signedDependentIds={signedDependentIds}
            signedAbsentDependentIds={signedAbsentDependentIds}
            venueSignature={venueSignature}
            signedVenueDependentIds={signedVenueDependentIds}
            signAbsentAck={signAbsentAck}
            signWaiver={signWaiver}
            guardianNoticeText={GUARDIAN_NOTICE_TEXT}
            guardianAbsentNoticeText={guardianAbsentNoticeText}
          />
        }
      />
  );
  const fieldEl = (embedded) => {
    const relocatedField = activeField?.relocatedTo ? fields.find((f) => f.id === activeField.relocatedTo) : null;
    return (
      <FieldDetailScreen
        embedded={embedded}
        field={activeField}
        fieldsLoading={fieldsLoading}
        fieldEvents={activeFieldEvents}
        pastFieldEvents={activeFieldPastEvents}
        pastHasMore={fieldPast.hasMore}
        pastLoading={fieldPast.loading}
        onShowMorePast={fieldPast.showMore}
        relocatedField={relocatedField}
        onBack={pop}
        onNavigate={goTab}
        onOpenEvent={openEvent}
        onOpenField={openField}
        favorited={activeField ? isFavorited("field", activeField.id) : false}
        onToggleFavorite={() => activeField && toggleFavorite("field", activeField.id)}
        fieldPatchRows={activeFieldPatchRows}
        signedIn={!!user}
        following={activeField ? !!followOf("field", activeField.id) : false}
        onToggleFollow={user && activeField ? (on) => setFollowing("field", activeField.id, on, activeField.name) : null}
      />
    );
  };

  let content;
  if (installGate === null) {
    content = null; // brief instant while the install check resolves — nothing flashes before it
  } else if (installGate) {
    content = <InstallGateScreen platform={installGate} deferredPrompt={deferredInstallPrompt} />;
  } else if (authLoading) {
    content = <LoadingScreen />;
  } else if (!user) {
    content = <LoginScreen signIn={signIn} signUp={signUp} signInWithGoogle={signInWithGoogle} sendPasswordReset={sendPasswordReset} referralCode={referralCode} />;
  } else if (!profile) {
    content = <LoadingScreen />;
  } else if (!hasAcceptedTerms(profile)) {
    content = <LegalAgreementScreen updated={typeof profile.acceptedTermsVersion === "string"} onAccept={() => acceptTerms(CURRENT_TERMS_VERSION)} />;
  } else if (profile.completedOnboarding === false && !welcomeDismissed) {
    content = <WelcomeSplashScreen onContinue={() => setWelcomeDismissed(true)} />;
  } else if (profile.completedOnboarding === false) {
    content = (
      <OnboardingWizardScreen
        profile={profile}
        user={user}
        updateProfileFields={updateProfileFields}
        uploadAvatar={uploadAvatar}
        completeOnboarding={completeOnboarding}
      />
    );
  } else if (screen === "home") {
    content = (
      <HomeScreen
        events={events}
        eventsLoading={eventsLoading}
        fields={fields}
        profile={profile}
        favorites={favorites}
        user={user}
        myBookings={myBookings}
        onOpenEvent={openEvent}
        onOpenField={openField}
        onNavigate={goTab}
        onOpenYearInReview={openYearInReview}
        unreadAlerts={unreadAlerts}
        onOpenNotifications={user ? openNotifications : null}
        ticketOffersSlot={
          <TicketOffersCard
            holdings={ticketHoldings}
            onOpenEvent={(eventId) => {
              setActiveEventId(eventId);
              setActiveFieldId(null);
              push("event");
            }}
          />
        }
        search={homeSearch} setSearch={setHomeSearch}
        activeCat={homeActiveCat} setActiveCat={setHomeActiveCat}
        viewMode={homeViewMode} setViewMode={setHomeViewMode}
        activeTodayOnly={homeActiveTodayOnly} setActiveTodayOnly={setHomeActiveTodayOnly}
        nearbyOnly={homeNearbyOnly} setNearbyOnly={setHomeNearbyOnly}
        userLocation={homeUserLocation} setUserLocation={setHomeUserLocation}
        locationStatus={homeLocationStatus} setLocationStatus={setHomeLocationStatus}
        selectedState={homeSelectedState} setSelectedState={setHomeSelectedState}
        stateDetectAttempted={homeStateDetectAttempted} setStateDetectAttempted={setHomeStateDetectAttempted}
        dateFrom={homeDateFrom} setDateFrom={setHomeDateFrom}
        dateTo={homeDateTo} setDateTo={setHomeDateTo}
        maxPrice={homeMaxPrice} setMaxPrice={setHomeMaxPrice}
        radiusMiles={homeRadiusMiles} setRadiusMiles={setHomeRadiusMiles}
        sortBy={homeSortBy} setSortBy={setHomeSortBy}
      />
    );
  } else if (screen === "event") {
    content = activeEvent ? eventEl(false
    ) : (
      <div className="h-full flex items-center justify-center" style={{ backgroundColor: T.void }}>
        <p className="text-[13px]" style={{ ...body, color: T.ashDim }}>Loading event…</p>
      </div>
    );
  } else if (screen === "field") {
    content = fieldEl(false);
  } else if (screen === "organizer") {
    const od = organizerData;
    const hostName = od?.info?.name || "this organizer";
    content = (
      <OrganizerDetailScreen
        hostId={activeHostId}
        info={od?.info || null}
        upcoming={od?.upcoming || []}
        past={od?.past || []}
        venues={od?.venues || []}
        loading={hostPast.loading || eventsLoading}
        onBack={pop}
        onNavigate={goTab}
        onOpenEvent={openEvent}
        onOpenField={openField}
        favorited={activeHostId ? isFavorited("major", activeHostId) : false}
        onToggleFavorite={() => activeHostId && toggleFavorite("major", activeHostId, { name: od?.info?.name || null, logoUrl: od?.info?.logoUrl || null })}
        signedIn={!!user}
        following={activeHostId ? !!followOf("major", activeHostId) : false}
        onToggleFollow={user && activeHostId && !od?.isTest ? (on) => setFollowing("major", activeHostId, on, hostName) : null}
      />
    );
  } else if (screen === "favorites" && isDesktop) {
    const picked = deskFavFields.find((f) => f.id === activeFieldId);
    content = (
      <DeskSplit
        list={<FavoritesScreen onNavigate={goTab} favorites={favorites} favoritesLoading={favoritesLoading} fields={fields} onOpenField={openField} onSelect={(f) => setActiveFieldId(f.id)} selectedId={activeFieldId} savedOrganizers={savedOrganizers} onOpenOrganizer={openOrganizer} />}
        detailKey={activeFieldId}
        detail={picked ? fieldEl(true) : null}
        empty={favoritesLoading ? "" : "Save a field and it opens here."}
        onEmptyAction={() => goTab("home")}
      />
    );
  } else if (screen === "schedule" && isDesktop) {
    const picked = deskScheduleList.some((e) => e.id === activeEventId) && activeEvent;
    content = (
      <DeskSplit
        list={<ScheduleScreen onNavigate={goTab} favorites={favorites} events={events} onOpenEvent={openEvent} myBookings={myBookings} myBookingsLoading={myBookingsLoading} tab={scheduleTab} setTab={setScheduleTab} fields={fields} onSelect={(ev) => { setActiveFieldId(null); setActiveEventId(ev.id); }} selectedId={activeEventId} />}
        detailKey={activeEventId}
        detail={picked ? eventEl(true) : null}
        empty={scheduleReady ? (scheduleTab === "booked" ? "Reserve a game and it opens here." : scheduleTab === "interested" ? "Save an event and it opens here." : "Games you've played open here.") : ""}
        onEmptyAction={() => goTab("home")}
      />
    );
  } else if (screen === "favorites") {
    content = (
      <FavoritesScreen
        onNavigate={goTab}
        favorites={favorites}
        favoritesLoading={favoritesLoading}
        fields={fields}
        onOpenField={openField}
        savedOrganizers={savedOrganizers}
        onOpenOrganizer={openOrganizer}
      />
    );
  } else if (screen === "schedule") {
    content = <ScheduleScreen onNavigate={goTab} favorites={favorites} events={events} onOpenEvent={openEvent} myBookings={myBookings} myBookingsLoading={myBookingsLoading} tab={scheduleTab} setTab={setScheduleTab} fields={fields} />;
  } else if (screen === "inbox") {
    content = (
      <SocialScreen
        onNavigate={goTab}
        onOpenTeam={openTeam}
        onOpenPlayer={openPlayer}
        profile={profile}
        user={user}
        createTeam={createTeam}
        friends={friends}
        friendsLoading={friendsLoading}
        incomingRequests={incomingRequests}
        outgoingRequestUids={outgoingRequestUids}
        sendRequest={sendRequest}
        acceptRequest={acceptRequest}
        declineRequest={declineRequest}
        cancelOrUnfriend={cancelOrUnfriend}
        tab={socialTab}
        setTab={setSocialTab}
        teamInvites={myTeamInvites}
        feed={feed}
        events={events}
        onOpenEvent={openEvent}
        onOpenField={openField}
      />
    );
  } else if (screen === "player" && activePlayerId) {
    content = (
      <PlayerOrChildProfileScreen
        uid={activePlayerId}
        onOpenTeam={openTeam}
        onBack={pop}
        currentUser={user}
        currentProfile={profile}
        currentUserFriendUids={new Set(friends.map((f) => f.uid))}
        outgoingRequestUids={outgoingRequestUids}
        sendRequest={sendRequest}
        cancelOrUnfriend={cancelOrUnfriend}
        events={events}
        onOpenEvent={openEvent}
        onOpenPlayerDeck={(id) => openDeck(id)}
      />
    );
  } else if (screen === "team") {
    content = (
      <TeamScreen
        team={activeTeam}
        members={activeTeamMembers}
        teamLoading={activeTeamLoading}
        myOfficerRequest={activeTeamMyOfficerRequest}
        officerRequests={activeTeamOfficerRequests}
        myJoinRequest={activeTeamMyJoinRequest}
        joinRequests={activeTeamJoinRequests}
        profile={profile}
        user={user}
        onBack={pop}
        onNavigate={goTab}
        fields={fields}
        onOpenPlayer={openPlayer}
        joinTeam={joinTeam}
        leaveTeam={leaveTeam}
        setDisplayedTeam={setDisplayedTeam}
        updateTeamInfo={updateTeamInfo}
        setHomeField={setHomeField}
        updateTeamPatch={updateTeamPatch}
        setMemberRole={setMemberRole}
        removeMember={removeMember}
        requestOfficer={requestOfficer}
        deleteOfficerRequest={deleteOfficerRequest}
        approveOfficerRequest={approveOfficerRequest}
        requestToJoin={requestToJoin}
        deleteJoinRequest={deleteJoinRequest}
        approveJoinRequest={approveJoinRequest}
        atlasEvents={events}
        onOpenEvent={openEvent}
        highlightEventId={eventDeepLinkId}
        publicChildren={publicChildren}
        onChildTeamAction={childTeamAction}
      />
    );
  } else if (screen === "profile") {
    content = (
      <ProfileScreen
        profile={profile}
        user={user}
        onNavigate={goTab}
        onOpenSettings={openSettings}
        onOpenAccount={openAccount}
        onOpenEvent={openEvent}
        onOpenPastEvents={() => { setScheduleTab("past"); goTab("schedule"); }}
        onOpenChildProfiles={openChildProfiles}
        dependents={dependents}
        onOpenPatches={openPatches}
        onOpenActiveAchievements={openActiveAchievements}
        achievementRows={activeAchievementRows}
        onOpenYearInReview={openYearInReview}
        onOpenSecretPatchQR={openSecretPatchQR}
        onOpenScanRedeem={openScanRedeem}
        onOpenMyCard={openMyCard}
        onOpenMiniGames={openMiniGames}
        uploadAvatar={uploadAvatar}
        favorites={favorites}
        events={events}
        patches={patches}
        vouchers={myVouchers}
        myBookings={myBookings}
      />
    );
  } else if (screen === "settings") {
    content = (
      <SettingsScreen
        profile={profile}
        user={user}
        onBack={pop}
        onOpenAccount={openAccount}
        onOpenAppearance={openAppearance}
        onLogout={handleLogout}
        changePassword={changePassword}
        updateLanguage={updateLanguage}
        sendVerificationEmail={sendVerificationEmail}
        syncEmailVerification={syncEmailVerification}
        initialVerifyOpen={settingsVerifyOpen}
      />
    );
  } else if (screen === "account") {
    content = (
      <MyAccountScreen
        profile={profile}
        user={user}
        onBack={pop}
        updateProfileFields={updateProfileFields}
        uploadAvatar={uploadAvatar}
        deleteAccount={deleteAccount}
        deactivateAccount={deactivateAccount}
      />
    );
  } else if (screen === "childProfiles") {
    content = (
      <ChildProfilesScreen
        profile={profile}
        dependents={dependents}
        dependentsLoading={dependentsLoading}
        addDependent={addDependent}
        updateDependent={updateDependent}
        deleteDependent={deleteDependent}
        onBack={pop}
        onOpenAccount={openAccount}
        graduatedDependents={graduatedDependents}
        childGraduations={childGraduations}
        childPatchesByDep={childPatchesByDep}
        childHistoryByDep={childHistoryByDep}
        events={events}
        publicIds={childPublicIds}
      />
    );
  } else if (screen === "notifications") {
    content = (
      <NotificationsScreen
        onBack={stack.length > 1 ? pop : () => goTab("home")}
        notifications={notifications}
        loading={notificationsLoading}
        markAllRead={markAllAlertsRead}
        dismiss={dismissAlert}
        follows={follows}
        followsLoading={followsLoading}
        setFollowing={setFollowing}
        setFollowEmail={setFollowEmail}
        onOpenEvent={openEvent}
        onOpenField={openField}
        onOpenOrganizer={openOrganizer}
        emailVerified={!!(user?.emailVerified || profile?.verified)}
        onOpenVerify={() => openSettings(true)}
      />
    );
  } else if (screen === "patches") {
    content = (
      <PatchesScreen
        profile={profile}
        user={user}
        onBack={pop}
        patches={patches}
        patchesLoading={patchesLoading}
        setFeaturedPatch={setFeaturedPatch}
        onScan={() => openScan("patch")}
      />
    );
  } else if (screen === "activeAchievements") {
    content = (
      <ActiveAchievementsScreen
        onBack={pop}
        rows={activeAchievementRows}
        loading={myBookingsLoading || patchesLoading || achievementCatalogLoading || fieldPatchesLoading}
        fields={fields}
      />
    );
  } else if (screen === "yearInReview") {
    content = (
      <YearInReviewScreen
        onBack={pop}
        year={reviewYear()}
        stats={computePlayerYearStats(myBookings, patches, reviewYear())}
        uid={user?.uid}
      />
    );
  } else if (screen === "secretPatchQR") {
    content = <SecretPatchScreen onBack={pop} />;
  } else if (screen === "scanRedeem") {
    content = <RedeemScannerScreen onBack={pop} user={user} grantPatch={grantPatch} mode={scanMode} onCardCollected={(r) => { pop(); setCollectedCard(r); }} />;
  } else if (screen === "myCard") {
    content = (
      <MyCardScreen
        user={user}
        publicChildren={publicChildren}
        onBack={pop}
        onOpenDeck={() => openDeck(null)}
        onUploadPhoto={openAccount}
        onAdjustCardPhoto={() => setAdjustingCardPhoto(true)}
        onScanCard={() => openScan("card")}
      />
    );
  } else if (screen === "miniGames" || screen === "callYourHits") {
    // The game itself is a full-screen layer over this (see the render below).
    content = <MiniGamesScreen best={gameProgress(user?.uid, profile).best} patchRows={miniGamePatchRows} onBack={pop} onPlay={() => push("callYourHits")} />;
  } else if (screen === "appearance") {
    content = (
      <AppearanceScreen
        owned={ownedSkins}
        ownedLoaded={ownedSkinsLoaded}
        onBack={pop}
        onPreview={startSkinPreview}
        onBuy={setSkinSheetReq}
        onEquip={equipLook}
        equipBusy={equipBusy}
        equipError={equipError}
        dropAlerts={!!profile?.skinDropAlerts}
        onToggleDropAlerts={toggleSkinDropAlerts}
      />
    );
  } else if (screen === "deck") {
    content = (
      <DeckScreen
        collectorUid={deckOwnerId || user?.uid}
        title={deckOwnerId && deckOwnerId !== user?.uid ? "Their deck" : "My Deck"}
        onBack={pop}
        highlightOwnerId={deckHighlight}
        onScan={!deckOwnerId || deckOwnerId === user?.uid ? () => openScan("card") : undefined}
      />
    );
  }

  return (
    <ClaimedFieldsContext.Provider value={claimedFieldIds}>
    <SocialBadgeContext.Provider value={myTeamInvites.length + incomingRequests.length + feed.unseenCount}>
    <AlertsBadgeContext.Provider value={unreadAlerts}>
    <div className="w-full flex flex-col lg:flex-row app-shell-height" style={{ background: T.void, paddingTop: "env(safe-area-inset-top, 0px)" }}>
      <style>{FONTS}</style>
      {isDesktop && !installGate && !authLoading && user && profile && hasAcceptedTerms(profile) && profile.completedOnboarding !== false && (
        <SideRail
          key="rail"
          active={stack.includes("settings") ? "settings" : stack[0]}
          onNavigate={railNavigate}
          nextGame={railNextGame}
          nextGameImage={railNextGame ? railNextGame.imageUrl || fields.find((f) => f.id === railNextGame.fieldId)?.imageUrl || null : null}
          onOpenNextGame={() => { setActiveFieldId(null); setActiveEventId(railNextGame.id); setScheduleTab("booked"); goTab("schedule"); }}
        />
      )}
      <div key={splitScreen ? screen : `${screen}:${activeEventId}:${activeFieldId}:${activeHostId}:${activeTeamId}:${activePlayerId}`} className="flex-1 min-h-0 min-w-0 relative screen-transition desk-content">
        {content}
      </div>
      {user && profile && !installGate && (
        <PatchUnlockedOverlay unseenPatches={unseenForOverlay} user={user} markPatchSeen={markOverlaySeen} />
      )}
      {user && profile && !installGate && graduateToken && !graduatePromptHidden && (
        <ClaimChildProfileModal
          token={graduateToken}
          user={user}
          onClose={clearGraduateToken}
          onDismiss={() => setGraduatePromptHidden(true)}
          sendVerificationEmail={sendVerificationEmail}
          syncEmailVerification={syncEmailVerification}
          onSignOut={async () => { setGraduatePromptHidden(false); await signOut(); }}
        />
      )}
      {user && profile && !installGate && noticeToShow && (
        <CancellationNoticeModal notice={noticeToShow} onDismiss={() => acknowledgeNotice(noticeToShow.id)} />
      )}
      {user && profile && !installGate && cardBetaMe && <RankUpWatcher uid={user.uid} />}
      {user && profile && !installGate && cardBetaMe && <CardConsentGate uid={user.uid} />}
      {user && profile && !installGate && <CardPhotoChooser uid={user.uid} />}
      {user && profile && !installGate && collectedCard && (
        <CardCollectedOverlay
          result={collectedCard}
          onClose={() => setCollectedCard(null)}
          onOpenDeck={() => { const id = collectedCard.ownerId; setCollectedCard(null); setDeckOwnerId(null); setDeckHighlight(id); push("deck"); }}
        />
      )}
      {user && profile && !installGate && cardLinkError && (
        <div className="fixed left-1/2 z-[70] px-4 py-3 text-[13px] flex items-center gap-3" style={{ top: 70, transform: "translateX(-50%)", background: T.panel, color: T.ash, border: `1px solid ${T.line}`, borderRadius: 12, boxShadow: T.shadowMd, maxWidth: "90vw" }}>
          <span>{cardLinkError}</span>
          <button onClick={() => setCardLinkError("")} className="text-[12px] underline" style={{ color: T.accent }}>OK</button>
        </div>
      )}
      {adjustingCardPhoto && myCardForCrop?.photoUrl && (
        <PhotoCropper
          mode="card"
          imageUrl={myCardForCrop.photoUrl}
          imageAspect={myCardForCrop.aspect}
          initialCardCrop={myCardForCrop.crop}
          onCancel={() => setAdjustingCardPhoto(false)}
          onSave={async ({ cardCrop }) => { await setCardCrop(cardCrop); setAdjustingCardPhoto(false); }}
        />
      )}
      {needRefresh && screen !== "callYourHits" && <UpdateAvailableToast onRefresh={refreshNow} />}
      {user && profile && !installGate && answersPrompt && screen !== "event" && (
        <NewQuestionsPrompt
          ev={answersPrompt.ev}
          count={answersPrompt.count}
          onAnswer={() => { const ev = answersPrompt.ev; setAnswersPrompt(null); openEvent(ev); }}
          onLater={() => setAnswersPrompt(null)}
        />
      )}
      {user && profile && !installGate && skinsIntroReady && !skinsIntroHidden && !skinsIntroSeen && screen === "home"
        && hasAcceptedTerms(profile) && profile.completedOnboarding !== false
        && unseenForOverlay.length === 0 && !noticeToShow && !(graduateToken && !graduatePromptHidden)
        && !previewTheme && !skinSheetReq && !collectedCard && (
        <SkinsLaunchAnnouncement onOpen={() => closeSkinsIntro(true)} onDismiss={() => closeSkinsIntro(false)} />
      )}
      {user && profile && !installGate && gameSplashReady && !gameSplashHidden && gameSplashDue && screen === "home"
        && hasAcceptedTerms(profile) && profile.completedOnboarding !== false
        && unseenForOverlay.length === 0 && !noticeToShow && !(graduateToken && !graduatePromptHidden)
        && !previewTheme && !skinSheetReq && !collectedCard && !answersPrompt && (
        <GameSplash onPlay={() => closeGameSplash(true)} onClose={() => closeGameSplash(false)} />
      )}
      {user && profile && !installGate && screen === "callYourHits" && (
        <CallYourHitsScreen
          uid={user.uid}
          profile={profile}
          owned={ownedSkins}
          // Anything on top of the game (purchase sheet, a patch unlock) pauses it.
          sheetOpen={!!skinSheetReq || unseenForOverlay.length > 0}
          onBuy={(id) => setSkinSheetReq({ skinIds: [id] })}
          onBuySet={(collection) => { if (collection) setSkinSheetReq({ bundle: collection }); }}
          onClose={pop}
          onReload={() => { if (needRefresh) refreshNow(); else window.location.reload(); }}
        />
      )}
      {user && profile && !installGate && previewTheme && !skinSheetReq && (
        <SkinPreviewChrome owned={ownedSkins} onExit={exitSkinPreview} onBuy={setSkinSheetReq} onEquip={equipLook} />
      )}
      {user && profile && !installGate && skinSheetReq && (
        <SkinPurchaseSheet key={JSON.stringify(skinSheetReq)} inGame={screen === "callYourHits"} req={skinSheetReq} owned={ownedSkins} onClose={() => setSkinSheetReq(null)} onEquip={equipLook} />
      )}
    </div>
    </AlertsBadgeContext.Provider>
    </SocialBadgeContext.Provider>
    </ClaimedFieldsContext.Provider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppShell />
    </ThemeProvider>
  );
}
