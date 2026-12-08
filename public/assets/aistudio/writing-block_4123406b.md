# KAMWEFLEX
## COMPLETE PLATFORM STRUCTURE, OPERATIONS, MUSIC DISTRIBUTION AND MONETIZATION NOTES

### 1. PROJECT OVERVIEW

KamweFlex is a music streaming, artist monetization and global music distribution platform.

The platform allows:
- Artists to upload and monetize their music.
- Listeners to discover, stream and download music.
- Artists to earn money from internal KamweFlex streaming.
- Artists to distribute their music to external streaming platforms.
- KamweFlex to earn revenue through its internal streaming system and external distribution commission.
- Administrators to manage music, artists, users, payments, distribution and royalties.

KamweFlex must operate as one connected ecosystem across its website and Android application.

The website and Android application must share the same backend, Firebase project, authentication, music catalog, storage, artist accounts, user accounts, wallets and distribution records.

The platform must preserve its existing green-and-black design, existing features and branding.

---

# 2. PLATFORM STRUCTURE

KamweFlex has four main operating environments:

1. Public and listener-facing website.
2. Artist Dashboard.
3. Admin Dashboard.
4. Android application.

All four environments must communicate with the same backend.

### Website

The website is the main interface for accessing KamweFlex.

It provides:
- Homepage.
- Music discovery.
- Genre browsing.
- Artist profiles.
- Albums and singles.
- Music player.
- Premium music.
- User accounts.
- Wallet deposits.
- Music downloads.
- Artist Dashboard.
- Admin Dashboard.
- External music distribution.
- Royalty management.

### Android application

The Android application provides access to the same KamweFlex services.

It must retain its existing native Android architecture, WebView integration, Media3, ExoPlayer, background playback, notifications and existing functionality.

New distribution and royalty features should be available through the existing application integration without replacing the native Android application.

There must not be a separate Android music catalog or separate distribution database.

### Shared backend

Both platforms must use:
- Existing Firebase Authentication.
- Existing Firestore database.
- Existing Firebase Storage bucket.
- Existing backend APIs.
- Existing payment integrations.
- Existing notification infrastructure.

---

# 3. USER ACCOUNT SYSTEM

Users must register and log in before accessing account-restricted features.

The system must support:
- User registration.
- Login.
- Password recovery.
- Account profiles.
- Profile pictures.
- Notifications.
- Wallet balances.
- Listening history.
- Download history.
- Account security.
- Logout.

Different user roles must have different permissions.

Roles include:
- Listener.
- Artist.
- Administrator.

Artists must have access to artist-specific features.

Administrators must have access to platform-wide management features.

Users must never be able to access another user's private financial information.

---

# 4. INTERNAL MUSIC STREAMING SYSTEM

KamweFlex operates its own premium music streaming system.

Listeners must deposit money into their KamweFlex accounts before accessing paid premium music.

### How internal streaming works

1. A listener registers or logs in.
2. The listener deposits money into their wallet.
3. The listener discovers a premium song.
4. The listener selects Play.
5. The system checks the available wallet balance.
6. The system authorizes the stream.
7. The system deducts the configured streaming charge.
8. The system records the listening transaction.
9. The artist receives the configured internal streaming earning.

### Example

If the administrator sets the streaming price to ₦50:

- Listener pays ₦50.
- Artist receives the configured earning, for example ₦10.
- KamweFlex retains the remaining amount before other applicable expenses.

The administrator must be able to change the streaming price.

The system must support:
- Premium tracks.
- Free tracks.
- Track-specific premium settings.
- Streaming progress tracking.
- Listening records.
- Artist internal earnings.
- Transaction history.

Existing internal streaming monetization must remain independent of external distribution royalties.

### Streaming progress

The system may track listening progress at:
- 25%.
- 50%.
- 75%.
- 100%.

The system must prevent duplicate charges caused by accidental repeated requests or player errors.

---

# 5. MUSIC UPLOAD SYSTEM

Artists must be able to upload music through their Artist Dashboard.

Supported content includes:
- Singles.
- Albums.
- EPs.
- Audio files.
- Cover artwork.
- Music metadata.

Each release should contain:
- Song title.
- Artist name.
- Featured artists.
- Genre.
- Description.
- Release date.
- Copyright information.
- Composer information.
- Producer information.
- Explicit-content information.
- Cover artwork.
- Audio file.

Audio files and artwork must be stored in Firebase Storage.

Firestore should store metadata and file references rather than unnecessarily storing large audio files.

The upload system must support:
- Upload progress.
- File validation.
- Upload failure recovery.
- Admin approval.
- Rejection reasons.
- Artist notifications.
- Music management.

Existing music uploads must continue working.

---

# 6. ARTIST INTERNAL EARNINGS

Artists must have a dedicated internal earnings section.

This section tracks money generated through KamweFlex itself.

It must show:
- Total internal streams.
- Total internal streaming earnings.
- Pending internal earnings.
- Available internal balance.
- Previous withdrawals.
- Payment history.

These earnings must not be mixed with external music distribution royalties.

An artist must be able to distinguish income generated by KamweFlex listeners from income generated by Spotify, Apple Music and other external platforms.

---

# 7. EXTERNAL MUSIC DISTRIBUTION SYSTEM

KamweFlex also operates an external music distribution business.

This allows artists to distribute their music to external digital streaming platforms.

Potential platforms include:
- Spotify.
- Apple Music.
- YouTube Music.
- Amazon Music.
- Deezer.
- Tidal.
- SoundCloud.
- Other supported digital music services.

The platform must use actual authorized distributor connections.

Merely listing external platforms or generating DDEX XML does not mean that music has been delivered.

A contracted distribution partner or approved direct delivery connection must be configured.

### Artist ownership

Artists retain ownership of their music.

KamweFlex does not automatically become the copyright owner.

Artists grant KamweFlex the contractual authority to distribute and administer their recordings.

### Distribution duration

Distribution remains active until an artist requests removal, subject to the distribution agreement, applicable obligations and platform takedown procedures.

### Distribution agreement

Before distributing music, artists must accept the KamweFlex distribution agreement.

The agreement must explain:
- Ownership remains with the artist.
- KamweFlex is authorized to distribute the music.
- KamweFlex receives a 20% distribution commission.
- Artists receive 80% of eligible net master-recording royalties.
- Publishing royalties are not automatically included.
- Artists must have the rights to distribute their music.
- Artists can request takedown under the agreement.

The system must store agreement acceptance, version and timestamp.

---

# 8. HOW EXTERNAL DISTRIBUTION WORKS

The distribution process should operate as follows:

1. Artist uploads music.
2. Artist completes metadata.
3. Artist accepts the distribution agreement.
4. Artist submits the release.
5. KamweFlex reviews the release.
6. Administrator approves or rejects it.
7. The system prepares the required delivery metadata.
8. The system submits the release to the connected distributor.
9. The distributor processes the delivery.
10. The distributor reports acceptance, rejection or processing status.
11. External platforms process the release.
12. Published links become available.
13. KamweFlex synchronizes the available links.
14. The artist can view the published platforms in their dashboard.

The system must support DDEX ERN 4.3 where required by the contracted distribution partner.

ISRC and UPC identifiers must be properly assigned or supplied by an authorized source.

Do not use fabricated registration prefixes.

---

# 9. DISTRIBUTE, SET LINK AND SYNC LINKS

These three functions must have separate responsibilities.

### Distribute

The Distribute button initiates the external distribution workflow.

It must:
- Check artist authorization.
- Check agreement acceptance.
- Check metadata completeness.
- Check release approval.
- Prepare delivery information.
- Submit through the connected distributor.
- Record the delivery status.

It must not claim successful delivery without actual distributor acknowledgement.

### Set Link

Set Link allows an artist or authorized administrator to add an actual published external music URL.

For example:
- Spotify song URL.
- Apple Music song URL.
- YouTube Music URL.
- SoundCloud URL.

The system must validate the platform and the corresponding release where verification is available.

### Sync Links

Sync Links retrieves available external streaming links from supported distributor or platform services.

It must:
- Find published links.
- Match links to the correct release.
- Update existing records.
- Avoid duplicates.
- Preserve previously verified links.
- Report platforms where links are not yet available.

Sync Links must not redistribute the music.

---

# 10. EXTERNAL ROYALTY AND REVENUE SYSTEM

KamweFlex controls the external distribution royalty administration under its distribution agreements.

The official revenue split is:

ARTIST: 80%

KAMWEFLEX: 20%

The 20% commission is calculated on actual net eligible master-recording royalties received and reconciled by KamweFlex.

Do not calculate final artist balances using estimated streams alone.

### Example

Suppose KamweFlex receives $1,000 in confirmed net distributable master-recording royalties.

- Artist receives $800.
- KamweFlex receives $200.

This is an illustrative calculation.

The platform must distinguish:

1. Estimated royalties.
2. Reported royalties.
3. Confirmed distributor payments.
4. Artist royalty entitlement.
5. Artist available balance.
6. Artist payments completed.

Only verified and reconciled funds should become available for withdrawal.

### External royalty dashboard

Artists must see:
- Total reported royalties.
- Confirmed royalties.
- Their 80% share.
- Pending royalties.
- Available balance.
- Withdrawals.
- Payment history.
- Earnings by release.
- Earnings by external platform.
- Currency of earnings.

Administrators must see:
- Total external royalties.
- Distributor deductions.
- Net eligible royalties.
- Artist allocations.
- KamweFlex commission.
- Outstanding distributor payments.
- Artist payout liabilities.
- Payment reconciliation.

---

# 11. THRESHOLD-BASED ROYALTY WITHDRAWALS

External artist royalties must use a threshold-based withdrawal system.

The administrator configures the minimum withdrawal amount.

When an artist's verified available balance reaches the threshold, the artist may request a withdrawal.

The process:

1. Artist opens the royalty dashboard.
2. Artist checks available balance.
3. Artist submits a withdrawal request.
4. Backend checks the available balance.
5. Backend reserves the requested amount.
6. Administrator reviews the request where required.
7. The configured payout provider processes the payment.
8. The payment result is verified.
9. The transaction is recorded.
10. The artist receives a notification.

Payment statuses include:
- Pending.
- Approved.
- Processing.
- Paid.
- Failed.
- Reversed.

A payment must not be marked as completed without verified payment confirmation.

The system must support multiple currencies where the connected payout provider permits them.

Do not assume every country or currency is supported by a particular payment provider.

---

# 12. INTERNAL AND EXTERNAL REVENUE MUST REMAIN SEPARATE

This is a fundamental KamweFlex business rule.

There are two separate revenue systems.

### Internal KamweFlex streaming

Generated when listeners pay to stream premium music inside KamweFlex.

### External distribution royalties

Generated when listeners stream music on Spotify, Apple Music, YouTube Music and other external platforms.

These must have:
- Separate financial ledgers.
- Separate earnings reports.
- Separate transaction references.
- Separate payout reconciliation.
- Clear labels in artist dashboards.

Do not mix external royalty balances with existing internal coins.

---

# 13. ADMIN DASHBOARD

The existing Admin Dashboard must remain intact.

Add distribution and royalty management to its existing structure.

The administrator must manage:

### Users
- View users.
- Manage accounts.
- Suspend and restore accounts.
- Manage user roles.

### Music
- Review uploads.
- Approve releases.
- Reject releases.
- Manage music.
- Manage albums and singles.
- Manage premium pricing.

### Internal earnings
- View artist internal earnings.
- View streaming transactions.
- Manage internal payouts.

### External distribution
- Review releases.
- Approve distribution.
- Manage distribution partners.
- View delivery statuses.
- Manage platform links.
- Review takedown requests.

### External royalties
- Import royalty statements.
- Reconcile distributor payments.
- Review artist allocations.
- View KamweFlex commissions.
- Manage withdrawal thresholds.
- Review royalty withdrawals.
- Export reports.

### Security
- Review audit logs.
- Manage administrator permissions.
- Monitor suspicious activity.
- Manage distributor credentials securely.

Financial settings must only be accessible to authorized administrators.

---

# 14. FIREBASE AND BACKEND ARCHITECTURE

Use the existing Firebase project.

Do not create a separate project or duplicate the database.

Use the existing:
- Firebase Authentication.
- Firestore.
- Firebase Storage.
- Backend API architecture.

Recommended additional collections:

- distributionReleases
- distributionContracts
- distributionDeliveries
- distributorAccounts
- royaltyStatements
- royaltyStatementLines
- royaltyTransactions
- royaltyBalances
- distributionCommissions
- royaltyPayouts
- royaltyAdjustments
- distributionAuditLogs

Use trusted server-side functions for financial calculations.

Secure Firestore rules so artists can only access their own records.

Prevent artists from changing royalty percentages, payout statuses or administrator settings.

Protect distributor credentials.

Use webhook signature verification, idempotency and duplicate transaction prevention.

Keep an auditable financial ledger.

---

# 15. PAYMENT AND BUSINESS MANAGEMENT

KamweFlex must distinguish platform revenue from artist money.

The platform must not treat artist royalty liabilities as KamweFlex revenue.

The accounting system must record:
- Funds received.
- Artist royalty liabilities.
- KamweFlex commissions.
- Distributor fees.
- Payment provider fees.
- Withdrawals.
- Refunds.
- Reversals.
- Currency conversions.

The 20% commission belongs to KamweFlex only after the relevant royalty amount is confirmed and reconciled.

Use appropriate contractual and regulatory review before operating royalty collection and artist payouts commercially.

---

# 16. NOTIFICATION SYSTEM

Use the existing notification infrastructure.

Notify artists about:
- New distribution agreement.
- Release submission.
- Release approval.
- Release rejection.
- Metadata corrections.
- Distribution delivery.
- Publication.
- External links.
- Royalty statements.
- Royalty balance changes.
- Withdrawal eligibility.
- Withdrawal approval.
- Withdrawal completion.
- Withdrawal failure.
- Takedown requests.

Notify administrators about:
- New distribution submissions.
- Failed delivery.
- Distributor webhook errors.
- New royalty statements.
- Reconciliation problems.
- Payout failures.
- Suspicious transactions.

Do not replace existing notification features.

---

# 17. ANDROID APPLICATION

The Android application must remain the existing native KamweFlex application.

It must not be rewritten, replaced or redesigned.

The website and Android application must display the same data and functionality.

Use the existing WebView integration to expose the new distribution and royalty dashboard features.

Preserve:
- Kotlin implementation.
- Existing Android architecture.
- Existing WebView.
- Media3.
- ExoPlayer.
- Background playback.
- Notification controls.
- Push notification infrastructure.
- Existing navigation.
- Existing application identity.
- Existing signing configuration.

Only make minimal native changes if absolutely necessary.

Do not create a separate music catalog, Firebase project or user database for Android.

---

# 18. SECURITY AND DATA PROTECTION

The system must protect:
- Artist accounts.
- Music files.
- Distribution contracts.
- Royalty statements.
- Financial balances.
- Payout details.
- Distributor credentials.

Use:
- Firebase Authentication.
- Server-side role verification.
- Firestore security rules.
- Secure API authentication.
- Webhook signature verification.
- Input validation.
- Rate limiting.
- Audit logging.
- Duplicate transaction protection.

Never expose secrets in the frontend or Android application.

---

# 19. DESIGN AND FUNCTIONALITY PRESERVATION

The existing KamweFlex design must remain unchanged.

Maintain:
- Green-and-black colour scheme.
- Existing typography.
- Existing navigation.
- Existing dashboard layouts.
- Existing music player.
- Existing homepage.
- Existing artist experience.
- Existing admin experience.
- Existing Android application design.

Only introduce the requested features using the existing design system.

Do not remove existing features or change unrelated functionality.

---

# 20. TESTING AND QUALITY CONTROL

Test the following before launch:

- User registration and login.
- Music uploads.
- Internal premium streaming.
- Wallet deposits.
- Internal artist earnings.
- Distribution agreement acceptance.
- Release submission.
- Admin approval.
- Distributor connection.
- DDEX generation.
- Identifier validation.
- Delivery acknowledgements.
- Platform link synchronization.
- Royalty statement imports.
- 80/20 royalty calculations.
- Currency handling.
- Duplicate transaction protection.
- Withdrawal thresholds.
- Payment verification.
- Firestore security.
- Artist permissions.
- Admin permissions.
- Website responsiveness.
- Android WebView functionality.
- Native Android playback.
- Background music playback.
- Existing notifications.

Use test data and simulated royalty statements.

Do not initiate real payments during testing.

Do not claim external distribution is live until an actual distributor has accepted and processed a release.

---

# 21. FINAL BUSINESS MODEL SUMMARY

KamweFlex operates through three main income channels.

### Channel 1: Internal premium streaming

Listeners deposit money into KamweFlex wallets.

They pay to stream premium songs.

Artists receive configured internal streaming earnings.

KamweFlex retains the remaining platform revenue before applicable costs.

### Channel 2: External music distribution

Artists authorize KamweFlex to distribute their music to external streaming platforms.

KamweFlex administers the distribution.

External master-recording royalties are collected through the contracted distributor.

The confirmed net eligible royalties are divided:

- 80% to the artist.
- 20% to KamweFlex.

Artists retain music ownership.

Distribution remains active until a valid removal request is processed.

### Channel 3: Future distribution services

KamweFlex may later introduce additional services such as:
- Artist distribution plans.
- Premium release services.
- Advanced royalty reporting.
- Label management.
- Catalogue administration.
- Additional distribution services.

Any additional fees must be separately disclosed and configured.

---

# 22. FINAL PROJECT OBJECTIVE

KamweFlex must become one connected music ecosystem where:

- Artists upload music.
- Listeners discover and stream music.
- Artists earn from internal streaming.
- Artists distribute music internationally.
- KamweFlex manages external distribution.
- External royalties are collected and reconciled.
- Artists receive 80% of eligible external royalties.
- KamweFlex receives 20%.
- Artists request withdrawals after reaching the configured threshold.
- Administrators control the platform securely.
- Website and Android application share the same backend and information.

The platform must remain visually and functionally consistent with the existing KamweFlex application.

The goal is to expand KamweFlex into a complete music streaming and distribution business without destroying, replacing or redesigning the platform that already exists.