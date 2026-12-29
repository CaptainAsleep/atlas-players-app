// Hide attendance (2026-12-28, scope: claude/atlas-hide-attendance-scope.md).
// The host can stop players seeing how many people are going. Missing = shown,
// so events saved before the switch existed don't change.
//
// Display only: bookedCount and the bookings list are still publicly readable
// in Firestore. Buyers still see "Full" / "Sold out" and the capacity notice.
export const attendanceHidden = (ev) => ev?.hideAttendance === true;

// The bookings a player may see on a hidden event: their own friends, never a
// total. A child-only booking is left out, since the friend isn't playing and
// showing it would tie the child to them.
export function friendBookings(bookings, friendUids) {
  const uids = new Set(friendUids || []);
  return (bookings || []).filter((b) => b?.uid && uids.has(b.uid) && b.guardianPlaying !== false);
}
