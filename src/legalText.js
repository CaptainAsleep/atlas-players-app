// DRAFT TEMPLATES — NOT REVIEWED BY AN ATTORNEY. These need real legal
// review before this app relies on them in a real dispute. Bump
// CURRENT_TERMS_VERSION whenever the text changes meaningfully — that
// forces every existing user to re-accept before they can keep using the
// app, the same way a first-time signup does.
// Not bumped for the 2026-12-02 privacy-policy additions (event-page activity,
// approximate home area), per Michael: a "Terms updated for 2027" re-accept
// is planned for the start of the year instead. 2026-12-02 was live briefly,
// so App.jsx treats any accepted version >= this one as accepted, and the next
// bump must be later than 2026-12-02 (any 2027 date is).
export const CURRENT_TERMS_VERSION = "2026-08-26";

export const TERMS_OF_USE = `Last updated: [DATE]

1. Acceptance of Terms
By creating an account or using Atlas (the "App"), you agree to these Terms of Use. If you do not agree, do not use the App.

2. Eligibility
You must be at least [13 / 18 — TBD] years old to create an account. Airsoft and paintball involve physical risk; if a specific field or jurisdiction requires participants to be older, or requires parental consent for minors, you are responsible for meeting those requirements independently of this App.

3. What Atlas Is — and Isn't
Atlas is a platform that helps players discover airsoft and paintball fields and events, and helps field owners manage their listings and events. Atlas is not the operator of any field, and does not run, staff, or supervise any event listed in the App. Atlas is not responsible for the safety, conduct, accuracy, or outcome of any event, field, or interaction between users.

4. Assumption of Risk
Airsoft, paintball, and related activities carry inherent risk of injury, including serious injury. Specific liability waivers for individual events are presented and signed separately, in the App, at the time you engage with a given event — those waivers, not this document, govern your participation in that specific event.

5. Accounts
You're responsible for keeping your login credentials secure and for all activity under your account, and for providing accurate information.

6. User Content
You retain ownership of what you upload (photos, patches, waiver text, etc.), but grant Atlas a license to store, display, and distribute it within the App as needed to provide the service.

7. Field Owner Accounts
If you create a field-owner account, you represent that you are authorized to act on behalf of the field you claim or manage.

8. Prohibited Conduct
You agree not to impersonate others, harass or threaten other users, upload unlawful or infringing content, access another user's account without authorization, or interfere with the App's security or infrastructure.

9. Termination
Atlas may suspend or terminate accounts that violate these Terms. You may delete your account at any time from within the App.

10. Disclaimers
The App is provided "as is," without warranties of any kind. Atlas does not guarantee the accuracy of field or event information.

11. Limitation of Liability
To the maximum extent permitted by law, Atlas is not liable for indirect, incidental, or consequential damages arising from your use of the App.

12. Changes to These Terms
Material changes will require you to re-accept before continuing to use the App.

13. Governing Law
[FILL IN]

14. Contact
[CONTACT EMAIL] or the Atlas Discord.`;

export const PRIVACY_POLICY = `Last updated: [DATE]

1. What This Covers
This policy describes how Atlas collects, uses, and shares information when you use the app.

2. Information We Collect
Account info (email, password, callsign, optionally first/last name and phone), profile content (avatar, patches), field-owner info (business/field details), and content you create (waiver signatures, team memberships, friend connections). Location, only with your permission, to show nearby fields. If you allow it, Atlas saves your approximate area (rounded to about 7 miles, plus your state) — not your exact position and not a history of where you've been. Event page activity: when you're signed in and open an event's page or start checking out for it, Atlas notes that it happened (at most once per event per day), so organizers can see how their events are doing.

What we deliberately do NOT make public: your email, phone number, and real first/last name are never shown to other players. Only your callsign, avatar, featured patch, and team are part of your public profile.

3. How We Use Information
To operate the app's core features, show your public profile to other players if you choose to connect with them, and let field owners see who has signed the waiver for their own events.

4. How Information Is Shared
Field owners can see the real name you sign your waiver with, for events at fields they own. Other players can see your public profile if you're findable via search or connect as friends. Organizers and field owners see page views, checkout counts and where their players come from (by state and rough distance) for their own events as totals only — never which players viewed an event, left a checkout unfinished or live where. Atlas runs on Google Firebase, which processes and stores data as our infrastructure provider. We do not sell your personal information.

5. Data Retention & Deletion
You can delete your account anytime. Waiver signatures are not deleted even after account deletion — they're treated as permanent records of agreeing to a specific event's liability waiver.

6. Children's Privacy
[REQUIRES REAL LEGAL INPUT] Atlas is not intended for children under [13/TBD]. If the app's real user base includes minors, a licensed attorney should review whether COPPA or similar laws apply.

7. Your Rights
Depending on where you live, you may have rights to access, correct, or delete your information — most of which you can do directly in the app.

8. Security
We use reasonable technical measures, including Firebase's security rules, to protect your information. No system is perfectly secure.

9. Changes to This Policy
Material changes will require you to re-acknowledge before continuing to use the app.

10. Contact
[CONTACT EMAIL] or the Atlas Discord.`;

export const EULA = `Last updated: [DATE]

1. License Grant
Atlas grants you a limited, non-exclusive, non-transferable, revocable license to install and use the Atlas app for personal, non-commercial use (or, for field owners, to manage your own field's listing).

2. Restrictions
You may not copy, modify, reverse engineer, decompile, resell, or sublicense the app, or remove proprietary notices from it.

3. Ownership
Atlas and its licensors retain all right, title, and interest in the app itself. This does not affect your ownership of content you personally upload.

4. Updates
Atlas may release updates and may require you to install them to continue using the app.

5. Termination
This license terminates automatically if you violate this Agreement or delete your account.

6. Disclaimer of Warranties
The app is provided "as is" and "as available," without warranty of any kind.

7. Limitation of Liability
To the maximum extent permitted by law, Atlas is not liable for damages arising from your use or inability to use the app.

8. Governing Law
[FILL IN]

9. Entire Agreement
This Agreement, together with the Terms of Use and Privacy Policy, constitutes the entire agreement between you and Atlas.`;
