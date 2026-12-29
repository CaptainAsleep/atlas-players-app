// Price TBA at claimed fields without payouts (2026-12-29, per Michael).
// A field event with no price, at a claimed field whose owner hasn't
// finished payouts, reads "Price TBA" in the player app (noPayoutsPriceTBA
// in src/App.jsx), not "Free", and isn't bookable yet. bookFreeEvent uses
// this to refuse the same case. Pure logic only, so it can be unit-tested
// with `node --test functions/priceTba.test.mjs`.
//
// fieldData.bookingsLive is the server-owned public mirror of the owner's
// payout status (see syncFieldBookingsLiveOn* in index.js). Majors are
// hosted by an organizer, not the field, and already need payouts to
// publish, so they're never caught here. Events with the stored priceTBD
// flag are already refused by assertSalesOpen.

// Same rule as the player app's isBlankPriceText: unset, whitespace, or a
// leftover "$" with nothing after it.
export function isBlankPriceText(price) {
  if (price == null) return true;
  return !/[^\s$]/.test(String(price));
}

export function noPayoutsPriceTBA(eventData, fieldData, isMajor) {
  if (!eventData || isMajor || eventData.priceTBD === true) return false;
  if (!fieldData?.ownerId || fieldData.bookingsLive) return false;
  return isBlankPriceText(eventData.price);
}
