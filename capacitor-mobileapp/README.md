# RV Brothers Capacitor Workspace

Separate Android-first React + TypeScript + Vite + Capacitor 8 application. It uses the same restricted mobile API and administrator permissions as `mobile-admin`; it does not wrap or expose the desktop admin site.

## Going live

Follow the [simple Android go-live guide](../docs/CAPACITOR_ANDROID_GO_LIVE_STEP_BY_STEP.md) after completing the [Hostinger Cloud deployment guide](../docs/HOSTINGER_CLOUD_STEP_BY_STEP.md). It covers production URLs, server-side Firebase configuration, scheduled delivery, release signing, private APK distribution, optional Google Play publication and updates. Even `build-android.ps1 -Mode Live` currently produces an internal **debug** APK; use the guide's signed release procedure for staff distribution.

## Features

| Area | Mobile capability |
| --- | --- |
| Authentication | Administrator password, account MFA preference, authenticator/recovery verification, encrypted Android session storage, logout/revalidation |
| Orders | Search/filter, details, allowed fulfilment transitions, shipments, notes and cancellation decisions; advanced returns/refunds link to desktop |
| Products | Catalogue/SKU/price/weight views; physical stock quantity updates only, with reservation and stale-record protection |
| Reviews | Search/filter, approve/reject/hide/spam/restore as allowed by current state, public official replies |
| Enquiries | View, status updates, internal notes, idempotent queued email replies |
| Activity / push | Direct Android FCM registration, generic order/review/enquiry alerts, authenticated record navigation |
| Demonstration | Explicitly labelled fictional records, in-memory simulated actions, no real API calls, email, push or credential persistence |

No new database migration is needed for this companion. The existing mobile migration documented in `docs/ANDROID_ADMIN_APP.md` remains a prerequisite for the backend.

## Local demonstration

Run root `npm ci` for the shared tooling, then in this directory:

```powershell
npm ci
npm run dev:demo
```

Open `http://127.0.0.1:5174` and select **Explore demo workspace**. This responsive browser demonstration is suitable for client walkthroughs; it contains no genuine customer or inventory records. Reloading resets the sample actions. The live browser build deliberately refuses administrator sign-in.

The Android demo is **RV Brothers Demo**, package `com.rvbrothers.admin.capacitor.demo`. It installs alongside **RV Brothers Workspace**, package `com.rvbrothers.admin.capacitor`, with separate Android data and Keystore storage. It has no Firebase client resources and cannot reuse the administrator app's session or push registration.

## Internal APKs and local testing

From this directory on Windows:

```powershell
& ./scripts/build-android.ps1 -Mode Demo
& ./scripts/build-android.ps1 -Mode Emulator
```

Outputs are ignored files under `artifacts/rv-brothers-capacitor-demo.apk` and `artifacts/rv-brothers-capacitor-emulator.apk`. These are signed internal debug builds, not a production-signed release. Both have been built and installed successfully. Bundled license notices are included in the APK assets.

The emulator build is clearly labelled **LOCAL TEST BUILD** and connects only to `http://127.0.0.1:3001` through `adb reverse tcp:3001 tcp:3001`. Start the real backend on this computer and sign in normally. For development FCM registration, the backend process needs `ENABLE_ADMIN_FCM_PUSH=true`, the project ID and the protected server credential path. The test session kept `ENABLE_ADMIN_PUSH=false` to avoid automatically dispatching genuine queued business alerts; test messages were sent only to the owner's freshly registered emulator. These process-scoped settings were not saved into production configuration.

The installed SDK metadata was repaired with `android --no-metrics sdk install platforms/android-36`. A portable JDK 21 in the ignored project cache is used by the helper when present, otherwise supply `-JdkHome`. No global Java setting was changed.

## Live Android setup

1. Copy `.env.example` to `.env.local`; replace the three placeholders with the real public HTTPS backend, admin and website URLs. These are public configuration only. Do not add secrets or service-account files to this directory's web source.
2. Firebase Android package: `com.rvbrothers.admin.capacitor`, distinct from the Expo app. It is registered in the existing `rv-brothers-admin-2026` Firebase project. Its ignored Android client configuration belongs at `android/app/google-services.json`.
3. Backend-only environment: `ENABLE_MOBILE_ADMIN=true`, `ENABLE_ADMIN_PUSH=true`, `ENABLE_ADMIN_FCM_PUSH=true`, `ADMIN_FCM_PROJECT_ID=rv-brothers-admin-2026`, and an explicit `ADMIN_FCM_SERVICE_ACCOUNT_FILE` path to the protected server credential. The private key never belongs in Vite variables, source, the APK or client configuration. Existing Expo deliveries still use Expo.
4. Schedule the existing `process-admin-push` job every minute and the existing notification email job. Configure SMTP before relying on enquiry reply delivery. Enabling push flags or deploying is a separate operational step; development setup does not automatically enable either.
5. Use JDK 21, Android SDK 36 and Android build tools. `& ./scripts/build-android.ps1 -Mode Live` checks the genuine public HTTPS URL configuration before building; placeholder or missing URLs block this mode. `npm run android:sync` also builds/syncs live assets for Android Studio. `android:sync:demo` and `android:sync:emulator` select the other explicit modes. Build metadata makes Gradle select the isolated demo application ID automatically. A production-signed release requires a separately managed signing key; never put its password into source or chat.
6. On the installed live app, sign in and grant notifications. Registration is attempted after authenticated restoration/sign-in; Activity provides a retry. Test foreground/background, closed-app taps, permission denial, token expiry/revocation and logout on an actual phone before release.

Native networking uses `CapacitorHttp` without relaxing the backend's browser-Origin rejection. Production requires HTTPS; only explicit emulator-mode builds accept loopback HTTP. The debug Android source set allows cleartext solely for loopback/emulator-host addresses; the verified release manifest excludes that exception and disables cleartext and backups. Bridge logging is disabled in all builds to keep authentication payloads out of native debug logs. Session tokens use the secure-storage plugin; there is no localStorage token fallback. Mutations are never queued offline. Native system back and reduced-motion preferences are supported, and foreground revalidation preserves notification record routes.

FCM tokens are provider-tagged within the existing device key column; tokens longer than 251 characters are rejected, never truncated. FCM `PROVIDER_ACCEPTED` records an acknowledgement of submission, not proof of display or reading. There is no FCM polling receipt endpoint. Alerts contain activity type and record identifiers, not customer details.

## Checks

```powershell
npm run lint
npm run typecheck
npm test
npm run build
npm run build:demo
```

Browser workflow and responsive checks passed for order transitions, stock updates/reservation protection, review moderation/replies and enquiry status/replies. Screenshots are in `docs/previews/capacitor-*.png`. Backend production build and rolled-back Expo/FCM integration checks passed.

Installed native checks passed: demo package isolation, secure-storage write/read/removal, genuine administrator sign-in entered by the owner, all four genuine read-only sections, products editable only through stock quantity controls, and session restoration after updates and process termination. Labelled review/order test notifications were accepted by FCM, displayed by Android in background/closed-app scenarios and opened authenticated test-record routes. The test record IDs intentionally do not exist; the unavailable-record screen confirms authenticated routing without creating commercial records. No genuine order, stock, review or enquiry was changed, and no customer email was sent. Actual business-event dispatch and revocation were covered by rolled-back service tests rather than mutating genuine records.

The configured idle timeout was reached later in the test session: the app returned to sign-in, the subscription was disabled/revoked and the test sender refused a further notification. Foreground delivery after fresh reauthentication, Android permission-denial/retry and physical-device battery behaviour remain in the release test matrix. Account MFA preferences were not changed.

The backend currently exists only on the owner's computer. Public HTTPS hosting/URLs, production delivery scheduling, release signing and physical-phone/battery checks remain operational release steps. Genuine account and real FCM transport have been verified locally. The repository's existing Prisma/mysql2 audit advisory is unchanged by this app; the Capacitor production dependency audit passed with zero reported vulnerabilities.
