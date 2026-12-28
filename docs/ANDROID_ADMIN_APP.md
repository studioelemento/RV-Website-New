# Android administrator app

Status: source implemented; JavaScript/backend checks and an x86_64 Android debug APK build passed. Live backend configuration, phone release build and signed-device verification remain pending. FCM V1 credentials are connected in Expo. No production deployment or live push/email delivery has been performed.

## Approved scope

- Android first, a separate Expo/React Native application in `mobile-admin/`.
- Orders: search/list/detail, fulfilment status, shipment details, internal notes and cancellation decisions according to existing permissions and workflow checks. Returns/refund summaries are visible; advanced return/refund administration links to the full dashboard.
- Products: search/list/detail, photos, prices and SKU stock viewing. Only physical stock counts can be updated. Stock management must already be configured on desktop. Existing reservation protections, optimistic concurrency and stock audit history are reused. Product content/pricing/media/setup mutations are not exposed by the mobile API.
- Reviews: viewing, approve/reject/hide/return to pending, and official public responses.
- Enquiries: viewing, status changes, internal notes and queued customer email responses. A queued reply is not reported as sent.
- Activity feed and push alerts for confirmed orders, newly submitted website reviews and enquiries. Alerts open the matching record after authentication.

## Architecture and security

- Mobile app has an independent package lock and compatible Expo SDK 58/React Native 0.88 dependency set. Desktop React/Next dependencies are unchanged.
- Native API: `/api/v1/mobile/admin/[...path]`; explicit method/path permission allowlist in `shared/mobile-admin.ts`.
- Sessions/challenges carry a `WEB` or `MOBILE` channel. Tokens/challenges cannot cross channels. Existing password strength, optional MFA, account lockouts, rate limits, idle/absolute limits and RBAC remain in use. Native tokens are stored in Expo SecureStore. There is no embedded password, API secret or database access in the app.
- Native API rejects browser Origin headers; existing desktop Origin checks are unchanged. Mutations construct allowlisted payloads, never forward arbitrary product patches.
- Product stock counts use the existing inventory service, cannot go below reservations and require the last observed `updatedAt`. Offline writes are not queued.
- Push devices are bound to their registering session. Rebinding a device invalidates queued deliveries for an earlier session. Logout (including an expired token revoking itself), password resets, suspension, session revocation and permission changes stop eligible deliveries. Generic alerts may continue during natural session idle expiry until the app reconnects or the subscription/session is revoked; tapping still requires valid authentication.
- Notifications include only activity type and record identifier, not customer names, addresses, messages, payment information or authentication tokens. Content is fetched after permission checks.
- Public review/enquiry persistence records idempotent mobile events transactionally. Confirmed-order events are recorded through the existing order outbox hook. Historical/imported records are not backfilled as new activity.
- `process-admin-push` is a finite scheduled job using the existing database job lock. It expands events, applies current account/session/RBAC checks, leases deliveries, retries failed submissions, stores tickets and checks provider receipts after 15 minutes. `DeviceNotRegistered` disables the matching installation. Provider acceptance/receipt is not a claim that a person saw an alert.
- Enquiry replies use an essential HTML-escaped template, server-selected recipient, idempotency key and existing email delivery queue. The local SMTP setup remains development capture.

## Database

Migration `20261223000100_android_admin` adds session/challenge channel columns with default WEB and new `AdminPushDevice`, `AdminMobileEvent`, `AdminPushDelivery` tables. Applied only to the guarded local `rvbrothers` database. Existing accounts, products, orders, reviews and enquiries were not rewritten. Production must apply the reviewed migration before new backend code is deployed.

## Setup, in order

1. Expo: create a free account at https://expo.dev/signup, open a terminal in `mobile-admin`, run `npx eas-cli login`, then `npx eas-cli whoami`. Never share passwords, verification codes or access tokens in chat.
2. Connect the Firebase integration in ChatGPT, or sign in at https://console.firebase.google.com with the business Google account. Create a project for RV Brothers Admin without enabling paid billing. Google may require the owner to accept terms.
3. Register Android package `com.rvbrothers.admin`. Save `google-services.json` outside tracked source, and configure its path as `GOOGLE_SERVICES_JSON`. The app config does not silently create or use an unrelated Firebase project.
4. Create/link an Expo project in the owner account; put its UUID in `EXPO_PUBLIC_EAS_PROJECT_ID`. Upload the Firebase FCM V1 service-account credential through Expo's secure credentials interface. Never commit or paste the private JSON key into chat. EAS project/credential creation needs authenticated owner access.
5. Configure the actual public HTTPS URLs in the app build: `EXPO_PUBLIC_API_URL` (backend), `EXPO_PUBLIC_ADMIN_URL` (desktop portal), `EXPO_PUBLIC_WEBSITE_URL` (supplied static product photos). There is no live backend deployment configured by this phase.
6. Backend: enable existing admin infrastructure plus `ENABLE_MOBILE_ADMIN=true`; set `ENABLE_ADMIN_PUSH=true` only once Firebase/Expo credentials and real devices are ready. `EXPO_PUSH_ACCESS_TOKEN` is optional server-only enhanced push security; never prefix it with EXPO_PUBLIC.
7. Schedule `node --conditions=react-server --import tsx scripts/run-scheduled-job.ts process-admin-push` every minute from backend, plus the existing email job for enquiry replies. Do not expose the job as an unauthenticated HTTP endpoint.
8. Run an internal Android build with the `preview` profile in `eas.json`, install the APK and approve Android notification permission. A physical-device signed build, closed-app tap, denied permission and expired-session paths must be verified before delivery is called complete. No Play Store publication is needed for internal APK installation.

Expo sign-in verified and the app linked to @rv-group/rv-brothers-admin (project ID a2d9fcc7-79b2-4612-a15f-7be398f7032f). The public project ID and owner are recorded in app.config.ts. Firebase CLI authentication is verified as services.rvgroup@gmail.com. Firebase project rv-brothers-admin-2026 is now ACTIVE after console activation. Android package com.rvbrothers.admin is registered (app ID 1:45840732426:android:bdebfb90d58dc1fb00aaf3). The Android client google-services.json was downloaded and checked against the expected project/package; it is ignored locally and stored as GOOGLE_SERVICES_JSON secret file variables in Expo preview and development environments. app.config.ts consumes the remote file path or local fallback. The owner downloaded the FCM V1 service-account key. Its project/type were verified without printing its contents; it was copied into ignored mobile-admin/.credentials/fcm-service-account.json and uploaded through Expo credentials, which confirmed assignment to com.rvbrothers.admin for FCM V1. The original download was retained. The credential is not a mobile environment variable and is not embedded in the app. No paid billing, hosting deployment or live push delivery has been configured.

## Local commands

Owner confirmed the backend is local-only and no Android phone is currently available. Use the Android emulator for development UI checks; physical-device notification/background tests remain deferred. The emulator requires normal owner approval if ADB reports unauthorized. For Windows cache header path errors, run `scripts/prepare-windows-gradle-cache.ps1` from mobile-admin and set `GRADLE_USER_HOME` to workspace `.g` before rebuilding. The helper retains the original cache. The Firebase-integrated rebuild is in progress; the earlier successful APK predates Firebase integration.

From `mobile-admin/`: `npm install`, `npm run typecheck`, `npm run export:android`, `npm start` (development client). For Android emulator development only, use a private/local HTTP backend through a debug build; release builds require HTTPS. Native generated `android/` and credentials are ignored, and Expo prebuild regenerates Android files.

The independent `.easignore` excludes server/site source, environment files, private credentials and caches from mobile cloud archives. Shared DTOs remain available to the app. Toolchain-only overrides pin patched plist/minimatch versions; npm audit reports zero known vulnerabilities after the overrides, and native prebuild/Android JS export work with them.

## Verification

- 2026-12-25 emulator follow-up: normal owner debug authorization accepted, APK installation succeeded and app loaded from Metro after resolving sandbox manifest access. Native login/tab navigation, synthetic orders/reviews/enquiries lists and product detail/stock controls displayed correctly. Screenshots saved under docs/previews/android-admin-*.png. This is a synthetic loopback port 4019 preview; genuine backend sign-in/actions and push delivery remain unverified. Development inspector timeout observed without preventing screen navigation.

- 2026-12-25: Firebase-integrated x86_64 development APK rebuilt successfully (480 tasks, 65,814,038 bytes). Windows helper now stages CMake under `.g/cxx` to avoid stale absolute references to the old cache. Emulator connection remains under diagnosis; no native UI or real push pass is claimed.

- Mobile TypeScript and Android JS/Hermes export passed.
- Backend and desktop admin builds passed; existing backend invoice/storage tracing warnings remain.
- Targeted backend lint and rolled-back `backend/scripts/verify-mobile-admin.ts` integration tests passed: native allowlist, validated notification targets, escaped reply template, WEB/MOBILE token and MFA separation, event deduplication, generic mocked push payload, and session-revocation suppression. No external push was sent and all synthetic writes rolled back.
- Existing MFA preference and password recovery verification scripts passed after the channel changes.
- Local HTTP probes: mobile session/products return 401 without authentication, unexposed settings return 404.
- Local migration applied and Prisma client generated. Native x86_64 debug APK build passed at mobile-admin/android/app/build/outputs/apk/debug/app-debug.apk (development client, 65.8 MB; not a phone release). Initial local build needed two-worker limits and shortened CMake paths; use node scripts/windows-android-paths.cjs after prebuild, then Gradle --max-workers=2 --no-parallel. Emulator booted but awaits normal ADB debug authorization; no native UI pass is claimed. Firebase/Expo/live SMTP/cloud URLs remain setup prerequisites.

References: https://docs.expo.dev/build/setup/ ; https://docs.expo.dev/push-notifications/push-notifications-setup/ ; https://docs.expo.dev/push-notifications/fcm-credentials/ ; https://docs.expo.dev/push-notifications/sending-notifications/


## Firebase activation follow-up

- Verified active project and registered Android client without duplication. Expo development and preview secret files were configured using eas env:set; production release environment is not configured yet.
- node scripts/verify-firebase-config.cjs and mobile TypeScript passed. Firebase-integrated Android native files were regenerated successfully and the Windows path helper reapplied. The earlier APK build predates this Firebase configuration; a rebuilt APK and live-device checks remain necessary.
- The initial sandbox prebuild could not clear a generated native binary; regeneration succeeded after verifying the exact ignored Android target and rerunning with appropriate filesystem access. No source or genuine data was deleted.


## FCM V1 credential follow-up (2026-12-24)

- Expo credential manager explicitly confirmed Google Service Account Key assigned to com.rvbrothers.admin for FCM V1. The Android credentials summary shows the expected Firebase project and service-account identity. Legacy FCM and Play Store submission credentials remain unconfigured (not needed for this step).
- Git/EAS ignore checks passed and public app/Firebase configuration verification passed. No private key contents were printed and no live notification was sent.
- Firebase-integrated local native rebuild is currently blocked by a Windows 260-character path inside the Gradle dependency cache. Earlier x86_64 debug build passed before regeneration; no installable current phone release is claimed. Public backend URL/hosting, scheduler configuration and real-device testing remain outstanding.
