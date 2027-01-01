// Player legal text for the "Terms updated for 2027" re-accept (branch
// legal-text-2027, from the Dec 11 2026 Atlas legal draft and its AI review).
// NOT REVIEWED BY AN ATTORNEY: Michael's lawyer friend may look it over before
// it goes live.
//
// Bump CURRENT_TERMS_VERSION whenever the text changes meaningfully: that
// forces every existing user to re-accept before they can keep using the app,
// the same way a first-time signup does. The re-accept screen is how players
// agree to new terms; a "continued use counts as agreement" notice is not
// enough on its own. 2026-12-02 was live briefly, so App.jsx treats any
// accepted version >= this one as accepted, and every bump must be later than
// 2026-12-02 (any 2027 date is).
//
// Contact is email and Discord only, and disputes go to "courts located in
// Michigan" with no county (Michael, Dec 29). Add the mailing address once
// Atlas has its PO box or virtual mailbox (never a home address); that alone
// needs no version bump.
// Code that matches the text (branch legal-gaps-2027, 2026-12-13):
//   - Privacy 5: Deactivate / Delete my account (functions/accountClosure.js,
//     deactivateMyAccount, deleteMyAccount, purgeDeactivatedAccounts).
//   - Privacy 6: parent consent before a child goes public or gets a card
//     photo (src/ChildConsent.jsx, setChildConsent).
//   - Terms 7: guest checkout buyers agree to these Terms (no refunds).
// Still to do outside the code: support@airsoftatlas.app must exist and
// forward to Michael (a Forward Email alias or catch-all).
// Lawyer questions kept out of the user-facing text:
//   - Terms 7: voucher-only when the host cancels (or the organizer refunds,
//     for organizers with noCancelVouchers). Card networks usually side
//     with the player when an event never happened, and Atlas is the merchant
//     of record, so Atlas pays the amount plus a Stripe dispute fee.
//   - Terms 15: the liability cap and its enforceability in Michigan.
//   - Privacy 5: the 30-day timing follows GDPR and California's CCPA.
export const CURRENT_TERMS_VERSION = "2027-01-01";

// Short "what changed" list for players who accepted an earlier version. The
// re-accept screen shows it first, with the full documents one tap away.
// Keep it to plain summaries of the text below; it is not a substitute for it.
export const TERMS_CHANGES_2027 = [
  "Tickets and cancellations are spelled out: all sales are final. If a host cancels, you get a voucher, or the organizer handles any refund.",
  "The Atlas Fee is explained, and you always see your total before you pay.",
  "Parents and guardians: what you agree to when you add a child or book for one.",
  "Privacy: what we collect and share, how long we keep it, and your choice to deactivate or delete your account.",
  "Michigan law applies, and we'll always ask you here before new terms take effect.",
];

export const TERMS_OF_USE = `Last updated: January 1, 2027

1. Acceptance of Terms
These Terms of Use are an agreement between you and Airsoft Atlas, LLC, a Michigan limited liability company ("Atlas", "we"). By creating an account, buying tickets (including on the Atlas guest checkout page) or using the Atlas app (the "App"), you agree to these Terms, the Privacy Policy and the EULA. If you don't agree, don't use the App.

2. Eligibility and Children
You must be at least 18 to create an Atlas account or buy tickets. Players under 18 can't have their own account. A parent or legal guardian can add them as a child profile, or as a child ticket on a guest order, instead. By adding a child, you confirm that you are that child's parent or legal guardian, that the details you enter are accurate, and that you are responsible for the child's use of Atlas and for every booking, waiver and acknowledgement you complete for them. Each field or organizer sets its own minimum age and rules for minors, such as requiring a guardian on site or full-face protection. Atlas checks the ages they set when you book, but you are responsible for following their rules on the day.

3. What Atlas Is, and Isn't
Atlas is a platform that helps players find airsoft and paintball fields and events, and helps field owners and organizers list and manage their events. Each event is listed and run by a field owner or organizer (the "host"). Atlas does not operate any field, and does not run, staff or supervise any event listed in the App. Atlas is not responsible for the safety, conduct, accuracy or outcome of any event, field, or interaction between users.

4. Assumption of Risk and Waivers
Airsoft, paintball and related activities carry an inherent risk of injury, including serious injury. Hosts write their own liability waivers. Atlas presents them in the App and records your signature, but does not write, review or guarantee them. The waiver you sign for an event, not this document, governs your participation in that event. When you book for a child, you confirm that the child may take part, that you understand the risks, and that you agree to the host's safety rules on the child's behalf.

5. Accounts
You're responsible for keeping your login secure, for all activity under your account, and for giving accurate information.

6. Tickets, Fees and Payment
Atlas collects ticket payments through our payment processor, Stripe, and pays the host its share. Atlas charges the Atlas Fee on paid tickets, rentals and add-ons; it covers ticketing and card payment processing. Depending on the host's choice, the Atlas Fee is added to your price, partly added, or paid by the host. The total you will pay, including any Atlas Fee, is shown before you pay. Atlas does not store your full card number.

7. Cancellations, Vouchers and No Refunds
All sales are final: Atlas does not give refunds. This is shown to you before you pay.
If you cancel: you can cancel a free booking in the App. A paid booking can't be canceled in the App; contact us and we'll pass your request to the host, who may choose to give you a voucher.
If the host cancels: for most events, every paid ticket becomes an Atlas voucher worth the ticket price you paid, usable for the same host's future events. The voucher shows its expiry date, which the host sets and which is at least 12 months. Some organizers handle cancellations themselves. For their events, the organizer contacts you, and any refund comes from the organizer, not Atlas.
In every case, the Atlas Fee is not refunded. Vouchers have no cash value except where the law requires it.

8. Digital Items
Skins, card photo changes and other digital items you buy in the App are a license to use them in Atlas, not property. They are non-refundable except where the law requires, and they stay on your account if a booking they came with is canceled.

9. Public Profile and Trading Cards
Your callsign, avatar, featured patch and team are public to other players. Your trading card is shown to other players only if you agree to the separate card consent, which you can withdraw at any time from Profile → My Card.

10. User Content
You keep ownership of what you upload (photos, patches, answers, etc.), but you give Atlas a license to store, display and share it within the App as needed to provide the service.

11. Field Owner and Organizer Accounts
If you create a field-owner or organizer account, you represent that you are authorized to act for the field or events you claim or manage, and the separate field-owner or organizer terms also apply to you.

12. Prohibited Conduct
You agree not to impersonate others, harass or threaten other users, upload unlawful or infringing content, access another user's account without permission, or interfere with the App's security or infrastructure.

13. Termination
Atlas may suspend or end accounts that break these Terms. You can deactivate or delete your account at any time in the App, as the Privacy Policy describes.

14. Disclaimers
The App is provided "as is," without warranties of any kind. Atlas does not guarantee the accuracy of field or event information.

15. Limitation of Liability
To the maximum extent permitted by law, Atlas is not liable for indirect, incidental or consequential damages arising from your use of the App, and Atlas's total liability to you for any claim about the App is limited to the greater of the fees you paid Atlas in the 12 months before the claim, or $100.

16. Changes to These Terms
When we change these Terms in a way that matters, we'll show you the new version in the App and ask you to accept it before you keep using Atlas. Until you accept, the version you last accepted still applies to you.

17. Governing Law
These Terms are governed by the laws of the State of Michigan, without regard to its conflict-of-law rules. Any dispute that we can't resolve by talking it through will be heard in the state or federal courts located in Michigan, and you and Atlas agree to those courts' jurisdiction. Either of us may bring a qualifying claim in small claims court instead.

18. Contact
Airsoft Atlas, LLC. Email support@airsoftatlas.app, or reach us on the Atlas Discord.`;

export const PRIVACY_POLICY = `Last updated: January 1, 2027

1. What This Covers
This policy describes how Airsoft Atlas, LLC ("Atlas", "we") collects, uses and shares information when you use the Atlas app or buy tickets on the Atlas guest checkout page.

2. Information We Collect
Account info (email, password, callsign, and optionally first/last name and phone), profile content (avatar, patches), field-owner info (business/field details), and content you create (waiver signatures, team memberships, friend connections, feedback you leave on events, photos you report).
Child profiles that a parent creates: the child's full name, date of birth, callsign, and a preset icon or a card photo the parent adds. For bookings with children: the parent's name and phone number.
Tickets and registration: the tickets, rentals and add-ons you choose, answers to any questions the host asks when you register (which can include an emergency contact), and team tickets you buy or receive. If you buy on the guest checkout page, the name, email, phone and date of birth you enter for each person on the order.
Payments: Stripe collects and keeps your card details. Atlas receives your email address, the amount paid and a payment reference.
Location, only with your permission, to show nearby fields. If you allow it, Atlas saves your approximate area (rounded to about 7 miles, plus your state), not your exact position and not a history of where you've been.
Event page activity: when you're signed in and open an event's page or start checking out for it, Atlas notes that it happened (at most once per event per day), so hosts can see how their events are doing.

What we deliberately do NOT make public: your email, phone number and real first/last name are never shown to other players. Only your callsign, avatar, featured patch and team are part of your public profile.

3. How We Use Information
To run the App's features and your bookings, check ages against each host's rules, show your public profile to other players if you choose to connect with them, let hosts see who is attending and has signed their waiver, send you emails about your bookings, and let a child's patches and history move to their own account when they turn 18.

4. How Information Is Shared
Hosts see, for their own events, who is attending, the real name you sign your waiver with, answers to their registration questions and, for children, the child's name and date of birth and the guardian's name and phone number. Staff a host adds can see that event's roster on event days and must agree not to copy or share it. Hosts may use this information only to run their events, not to market to you, sell it, or add it to other mailing lists.
Other players can see your public profile if you're findable in search or connect as friends.
Hosts see page views, checkout counts and where their players come from (by state and rough distance) for their own events as totals only, never which players viewed an event, left a checkout unfinished or live where.
We use these service providers: Google Firebase (hosting and data storage), Stripe (payments), Resend (email), and Google sign-in if you choose it. We do not sell your personal information.

5. Data Retention and Deletion
You have two choices in the App. Deactivate my account hides your profile and keeps your information for 12 months in case you come back; if you don't sign in again within 12 months, we delete it permanently. Delete my account erases your account and its information, including your child profiles, within 30 days.
In both cases we keep two kinds of records we need: payment and booking records for tax, accounting and dispute purposes, and waiver signatures for 7 years after the event, or until the youngest person who signed turns 21, whichever is later, because they are the host's record that you agreed to its waiver.
Answers to a host's registration questions are deleted about 6 months after the event.
A parent can ask us to delete a child's information right away by emailing support@airsoftatlas.app.

6. Children's Privacy
Children under 18 can't create an Atlas account. A parent or guardian can add a child profile, and only that parent can see or change it. We use a child's details only as section 3 describes. A child's profile is private unless the parent chooses to make it public, and the parent is asked to confirm their consent before a child's profile goes public or gets a card photo. A parent can make it private again at any time, and can review or delete a child's information by emailing support@airsoftatlas.app. If you believe a child has created their own account, contact us and we will delete it.

7. Your Rights
You can ask us for a copy of your information, or ask us to correct or delete it, by emailing support@airsoftatlas.app. We'll respond within 45 days. You can also change or delete most of it directly in the App.

8. Emails
We send emails about your account and bookings, such as confirmations, reminders and packing lists. If we send marketing emails, every one will have an unsubscribe link, and we'll stop within 10 business days of your request.

9. Security
We use reasonable technical measures, including Firebase's security rules, to protect your information. No system is perfectly secure.

10. Changes to This Policy
When we change this policy in a way that matters, we'll show you the new version in the App and ask you to accept it before you keep using Atlas.

11. Contact
Airsoft Atlas, LLC. Email support@airsoftatlas.app, or reach us on the Atlas Discord.`;

export const EULA = `Last updated: January 1, 2027

1. License Grant
Atlas grants you a limited, non-exclusive, non-transferable, revocable license to install and use the Atlas app for personal, non-commercial use (or, for field owners and organizers, to manage your own listings and events).

2. Restrictions
You may not copy, modify, reverse engineer, decompile, resell or sublicense the app, or remove proprietary notices from it.

3. Ownership
Airsoft Atlas, LLC and its licensors keep all right, title and interest in the app itself. This does not affect your ownership of content you personally upload.

4. Updates
Atlas may release updates and may require you to install them to keep using the app.

5. Termination
This license ends automatically if you break this Agreement or delete your account.

6. Disclaimer of Warranties
The app is provided "as is" and "as available," without warranty of any kind.

7. Limitation of Liability
To the maximum extent permitted by law, Atlas is not liable for damages arising from your use of, or inability to use, the app.

8. Governing Law
This Agreement is governed by the same law, and disputes go to the same courts, as the Terms of Use.

9. Entire Agreement
This Agreement, together with the Terms of Use and Privacy Policy, is the entire agreement between you and Airsoft Atlas, LLC about the app.`;
