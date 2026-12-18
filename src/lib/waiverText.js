// Waiver notice wording shared by the app's waiver sheets and the guest
// checkout page (moved out of App.jsx 2026-12-18).
// DRAFT wording, shown when a guardian signs for a child. Final text needs
// Michael's sign-off (and attorney review) — bump GUARDIAN_NOTICE_VERSION in
// hooks/useWaiverSignature.js whenever this changes.
export const GUARDIAN_NOTICE_TEXT = "By signing, I am signing this waiver on behalf of each child selected above, as their parent or legal guardian. I understand that Atlas is a booking platform and is not responsible for any liability arising from their participation.";
// DRAFT wording (Michael, 2026-10-21; needs attorney review), shown when the
// parent books only their child profile(s) and isn't playing. Since
// 2026-11-28 it's its own "I'm not playing" tick on the booking screen
// (RealSim decision 13), separate from any waiver and shown on events with
// no waiver too — so it no longer says "this waiver". Bump
// GUARDIAN_ABSENT_NOTICE_VERSION in hooks/useWaiverSignature.js whenever
// this changes.
export const guardianAbsentNoticeText = (fieldName) =>
  `You are not playing in this event. By booking, you confirm that you are the parent or legal guardian of each child listed, and you authorize them to take part whether or not you remain on site. You accept all risks and responsibilities of their participation on their behalf, as if you were playing alongside them. You confirm the phone number on your account is correct and that you can be reached during the event, and you authorize ${fieldName || "the field"} to seek emergency medical treatment for your child if you cannot be reached.`;
