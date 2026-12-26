# Make the Capacitor Android app live

Simple English guide for RV Brothers. Checked against this project and official documentation on **26 December 2026**.

**The app has been tested locally. A production-signed release, public hosting and physical-phone release tests are still required.** This guide does not mean an app has been published.

Jump to: [Firebase](#3-prepare-firebase-on-the-live-backend), [live addresses](#4-set-the-live-addresses-in-the-capacitor-project), [production build](#6-build-and-copy-the-live-screens-into-android), [signed APK](#8-make-a-signed-release-apk-for-staff), [phone tests](#9-install-the-release-and-test-it-on-a-real-phone), [Google Play](#11-optional-publish-through-google-play), [updates](#13-update-the-app-later).

## 1. Understand what “live” means

The website, backend and desktop admin run on Hostinger. The Capacitor app is installed on an Android phone. Its screens are packaged inside the app; it connects to the live backend for business data.

You do **not** upload `capacitor-mobileapp/` to Hostinger as another customer website. You do **not** need Expo/EAS commands to release this Capacitor app. The older `mobile-admin/` Expo app is a separate application.

For this in-house app, you can give a signed **APK** to authorized staff. Publishing on Google Play is an optional additional route, described in step 11. Both routes require the same working live backend.

| Name | Meaning |
| --- | --- |
| APK | Android installation file; authorized staff can install it directly |
| AAB | Android App Bundle uploaded to Google Play; not a file staff install by tapping it |
| Signing key/keystore | The private file that proves an app update came from the same developer |
| FCM | Firebase Cloud Messaging, which delivers Android push notifications |
| Release build | The version prepared and signed for staff distribution |
| Debug build | A development/test build; not the final release |

The app includes orders, review management, enquiries, product viewing and stock-quantity updates. Other product editing remains in the desktop admin. This release guide does not change those permissions or workflows.

## 2. Finish the website/backend deployment first

Complete [Hostinger Cloud: step by step](HOSTINGER_CLOUD_STEP_BY_STEP.md), including its production-readiness findings.

Check these on a normal internet connection:

- `https://rvbrothers.in` opens securely.
- `https://api.rvbrothers.in/api/v1/health` responds successfully.
- `https://admin.rvbrothers.in/login` opens and the owner can sign in.
- The backend database has the release's migrations. At the time of writing there are 22, including Android administration and the one-time catalogue receipt. See [catalogue initialization](ONE_TIME_CATALOGUE_INITIALIZATION.md) when creating a fresh catalogue; do not re-seed an existing live database.
- Admin password recovery sends mail to the intended owner mailbox and uses the live admin domain.
- The backend mobile API is enabled, with its normal authentication and permission checks intact.

Use your actual final addresses if different. The examples above are planned addresses, not proof that this project has already been deployed there.

The backend must be reachable over public HTTPS. `localhost`, `127.0.0.1`, `10.0.2.2`, USB port forwarding and a computer running in your office are not production server addresses.

## 3. Prepare Firebase on the live backend

The existing project is **`rv-brothers-admin-2026`**. Reuse it unless a reviewed deployment plan deliberately changes projects.

### A. Check the correct Android application

1. Open [Firebase Console](https://console.firebase.google.com/).
2. Choose `rv-brothers-admin-2026`.
3. Open **Project settings → General → Your apps**.
4. Find the Android app with package name **`com.rvbrothers.admin.capacitor`**.
5. Download its `google-services.json` if it is not already on the development computer.
6. Place that client configuration at:

```text
capacitor-mobileapp/android/app/google-services.json
```

Do not choose `com.rvbrothers.admin`, which belongs to the separate Expo app. Do not use the demo package. The correct client file already exists locally from development, but it is intentionally ignored by Git; a fresh computer needs it supplied separately.

### B. Install the private sending credential on the server

1. Use the existing approved Firebase service-account key, transferred privately to the backend's permanent private server folder.
2. Do not download/create another key unnecessarily. If the original is unavailable, the owner can arrange a replacement through **Project settings → Service accounts**, then retire an old key only after checking other users of it.
3. Keep the private JSON outside public website folders and deployment folders that get replaced.
4. Restrict file access to the backend account/process.
5. Set these variables on the **Hostinger backend**, not the website or Android app:

```text
ENABLE_MOBILE_ADMIN=true
ENABLE_ADMIN_FCM_PUSH=true
ADMIN_FCM_PROJECT_ID=rv-brothers-admin-2026
ADMIN_FCM_SERVICE_ACCOUNT_FILE=/ACTUAL/PRIVATE/SERVER/PATH/firebase-admin.json
ENABLE_ADMIN_PUSH=false
```

6. Replace the example path with the actual Linux path. A Windows `C:\...` path will not work on Hostinger.
7. Keep `ENABLE_ADMIN_PUSH=false` while reviewing any imported pending alerts. Set it to `true` when the owner approves normal notification dispatch and controlled testing.
8. Restart/redeploy the backend so the settings take effect.
9. Confirm the `process-admin-push` cron job runs every minute with these same backend settings loaded. Also run `process-notifications` every two minutes for queued email, including enquiry replies and password resets.

The app's `google-services.json` is **client configuration**. The service-account JSON contains a **private server credential**. They are different files. Never put the service-account JSON in `android/app`, `public`, `dist`, a `VITE_*` setting, a Git commit or a shared APK archive. [Firebase Android configuration](https://firebase.google.com/docs/android/setup).

This project sends Capacitor notifications directly through FCM HTTP v1. Uploading a credential to Expo for the old app does not configure the Hostinger backend's direct FCM sender. If Firebase reports authorization/API errors, have the developer verify the service account's messaging access and FCM API configuration without exposing the key. [Firebase HTTP v1 setup](https://firebase.google.com/docs/cloud-messaging/send/v1-api).

## 4. Set the live addresses in the Capacitor project

On the development computer:

1. Open the RV Brothers project in VS Code.
2. Open the `capacitor-mobileapp` folder.
3. Create or edit **`.env.local`** inside that folder. This file is intentionally not committed.
4. Add the final addresses:

```dotenv
VITE_API_URL=https://api.rvbrothers.in
VITE_ADMIN_URL=https://admin.rvbrothers.in
VITE_WEBSITE_URL=https://rvbrothers.in
```

5. Save the file. Use only the address: do not add `/api/v1` to `VITE_API_URL`.
6. Keep administrator passwords, database details, Firebase private keys and payment secrets out of this file. `VITE_*` values are included in the app bundle.

These values are read when building the app. Changing a backend domain later requires building and distributing an updated app. Normal stock, order and product data changes arrive through the API without rebuilding.

Keep the existing locally bundled Capacitor setup. Do not replace it with a remote `server.url` pointing at the desktop admin website. Do not weaken HTTPS or browser-Origin checks to make a failing connection work.

## 5. Check the build tools

Use this project's tested tool requirements:

- Node.js 22.13 or later in the 22.x line, or Node.js 24.
- Android Studio with Android SDK Platform **36** and matching build tools.
- **JDK 21** for the Android Gradle build.
- The correct Firebase Android client file from step 3.

On the original development computer, a portable JDK 21 was prepared in the ignored project cache. It is not part of Git. On another computer, install/select JDK 21 explicitly. Do not assume Android Studio's bundled Java is the same version; its Java 25 setup caused a build compatibility problem during local work.

In Android Studio, find **Settings → Build, Execution, Deployment → Build Tools → Gradle → Gradle JDK**, and select JDK 21. Use SDK Manager to check SDK 36 is installed.

Open a VS Code terminal. For this Windows computer, the repository folder is:

```powershell
Set-Location -LiteralPath 'C:\Users\ASUS\Documents\GitHub\RV Brothers'
npm ci
```

On another computer, replace the path with that computer's checkout folder. Then:

```powershell
Set-Location capacitor-mobileapp
npm ci
npm run lint
npm run typecheck
npm test
```

Run each command separately. If a command fails, stop and resolve the error before signing a release. The root install supplies shared tooling; the Capacitor folder has its own separate dependency installation and lockfile.

## 6. Build and copy the live screens into Android

Still inside `capacitor-mobileapp`, run:

```powershell
node --import tsx scripts/check-live-config.ts
npm run android:sync
```

The first command checks that genuine HTTPS addresses are configured. It does not test whether those servers are reachable. The second command builds the production web screens and copies them and native plugin configuration into the Android project. [Capacitor 8 CLI reference](https://capacitorjs.com/docs/v8/cli/commands/sync).

After synchronization, open:

```text
capacitor-mobileapp/android/app/src/main/assets/public/workspace-build.json
```

Confirm:

```json
{
  "mode": "production",
  "publicHttpsConfigured": true
}
```

Do not edit this generated file to make a check pass. If it shows demo/emulator mode, correct the build and synchronize again.

Then open Android Studio:

```powershell
npm run android:open
```

Wait for Gradle synchronization to finish. The Android folder already exists; do not run `android:add` again.

**Important:** `scripts/build-android.ps1 -Mode Live` currently creates a **debug APK connected to live URLs**. The helper always runs `assembleDebug`. Its `artifacts/rv-brothers-capacitor-live.apk` is not the final release. Continue with the signing steps below.

## 7. Set the release identity and version

The administrator app must use:

```text
Application name: RV Brothers Workspace
Package/application ID: com.rvbrothers.admin.capacitor
```

The demo uses `com.rvbrothers.admin.capacitor.demo` and is named **RV Brothers Demo**. Keep it separate so client demonstrations cannot reuse the administrator's session or genuine data.

1. Open `capacitor-mobileapp/android/app/build.gradle`.
2. Confirm the production build is selected by the generated metadata. Do not remove the existing mode-based application ID logic.
3. Review the current values: `versionCode 1` and `versionName "1.0"` at the time of writing.
4. For each future release, increase `versionCode` above every previously distributed release, for example 2, then 3. Set a clear display version such as `1.0.1`.
5. Record the release version, source commit, backend compatibility and distribution channel.

Keep the same package name for updates to this app. A new package name would create another app and would also need its own Firebase registration.

## 8. Make a signed release APK for staff

### First choose who controls the signing key

The business should control and back up its release key. Do not use the development debug key.

If you plan to offer the same app through both direct APK installation and Google Play, decide the signing arrangement **before the first release**. Different app-signing certificates can prevent one channel from updating the other. A Play upload key and the certificate signing the installed app are not necessarily the same. [Android signing guidance](https://developer.android.com/studio/publish/app-signing).

### Sign in Android Studio

1. Choose **Build → Generate Signed App Bundle or APK**.
2. Choose **APK**, then **Next**.
3. Select module **app**.
4. For the first release, choose **Create new** keystore. Save it outside the repository in a protected business-controlled location.
5. Enter strong keystore/key passwords, an alias and the required identity details. Save passwords privately and keep an encrypted keystore backup.
6. For an update, choose the existing release keystore and alias instead.
7. Continue and select the **release** build variant. Complete the wizard.
8. Use Android Studio's completion message to locate the signed APK. Verify the output is a release APK, not `outputs/apk/debug/app-debug.apk`.

Follow [Android's release build instructions](https://developer.android.com/build/build-for-release) if your Android Studio menu differs. Do not commit passwords or keystore files to Gradle/source control. Keep the exact signed artifact and its version in a private release archive.

## 9. Install the release and test it on a real phone

Use a supported Android phone with working Google Play services for FCM testing. The app currently supports Android API 24 and above, but test the actual phones staff will use. Emulator checks alone do not prove battery/background behavior on a real device.

### Installing for the first time

1. Share the signed release APK privately with the authorized administrator, using a controlled download or trusted transfer.
2. On the phone, open that APK.
3. If Android asks, allow **Install unknown apps** for that particular browser/file manager. Install only the file supplied through your trusted release channel. Keep Play Protect enabled.
4. Follow any developer-verification requirement described in step 10. If installation is blocked, investigate rather than disabling device protections.
5. Open **RV Brothers Workspace**.
6. Sign in with the owner's existing admin email/password. Enter MFA only inside the app when required.
7. Allow notifications when requested. Also check the app's notification settings in Android.

If this phone already has the **debug Capacitor administrator build**, the signed release may refuse to install over it because the certificates differ. After confirming you can sign in again, remove **only that old test administrator app**, then install the release. This removes its local stored session, not server orders or stock. Do not remove the separate Expo or demo application by mistake. Future normal release updates should not require uninstalling when package and signing certificate are preserved.

### Check the complete workflow

First test mutations with staging/test records. Obtain owner approval before changing genuine orders, stock, reviews or sending enquiries/email.

| Test | Expected result |
| --- | --- |
| Sign in with MFA OFF | Administrator email/password sign-in works |
| Sign in with MFA ON | Account's normal verification is required |
| Orders | Permitted details and management actions work |
| Products | Product details can be viewed; stock quantity can be updated with permission; other product editing stays unavailable |
| Reviews | Permitted approve/reject/moderation and official reply actions work |
| Enquiries | Details, allowed status/notes and queued email replies work |
| App reopen | Valid sessions restore; expired sessions require normal sign-in |
| No internet | Clear failure/retry behavior; no false successful save or offline mutation replay |
| Logout | Protected data requires sign-in again; old session/device authorization no longer works |
| Notifications denied | App remains usable and explains how to enable notifications |

### Test push delivery carefully

1. Confirm the backend now has `ENABLE_ADMIN_PUSH=true`, FCM configured, and the minute-by-minute job running.
2. Sign in on the test phone and allow notifications so its authenticated installation can register.
3. Have the developer send an owner-approved labelled test alert to that phone, or create a test business event in staging. There is no need to create a genuine customer order solely to prove push works.
4. Test a new order alert and a review alert. Test enquiry alerts if enabled for the account.
5. Test with the app in the foreground, in the background, and normally closed. Test tapping an alert and reaching the correct record after authentication.
6. Test while the phone has been idle, including manufacturer battery restrictions and a network change.
7. Confirm a signed-out or expired-session device cannot open protected data.

The finite scheduler can add roughly a minute before dispatch, and network/provider/device conditions add delay. Provider acceptance alone does not prove the alert reached the phone. Android **Force stop** can suppress push until the app is reopened; it is different from normally closing an app. Do not promise guaranteed immediate alerts in every device state.

These real-phone release checks remain pending in the project record until someone actually completes them. Development emulator background/closed-process test results are not a substitute.

## 10. Check Android developer verification for direct distribution

Direct APK distribution does not require publishing a public Play Store listing. However, Android's developer identity/app-registration rules are being rolled out by region and device. Google documents initial enforcement in 2026 and wider expansion in 2027. Check the current requirement before distributing to staff; do not assume direct APKs are permanently exempt. [Android developer verification](https://support.google.com/android-developer-console/answer/16561738?hl=en).

If required for your distribution:

1. Use the business-controlled Google developer account.
2. Follow the current console identity-verification process.
3. Register `com.rvbrothers.admin.capacitor` with the required signing-certificate proof.
4. Complete the console's current checks before asking staff to install/update.

Do not use a hobby/student account exception without confirming eligibility for this business use. Account charges, country availability and organization verification are decisions for the owner; nothing in this guide purchases or activates them.

## 11. Optional: publish through Google Play

Skip this section if a private signed APK is sufficient. A public listing does not give customers admin access; login and backend permissions still apply. Choose a distribution model appropriate for staff, such as managed private distribution where the business already has the required management setup.

1. Open [Google Play Console](https://play.google.com/console/). Use a business-controlled account and complete the current account/organization checks. The owner must approve any registration/payment.
2. Create an app entry with its correct name, language, app type and audience.
3. Choose the distribution scope. Do not assume an ordinary app listing is private merely because it requires sign-in.
4. In Android Studio's signing wizard, choose **Android App Bundle** instead of APK, select **release**, and create the signed `.aab` using the planned upload/signing arrangement.
5. Configure **Play App Signing** and record the actual app-signing certificate. Keep the upload key safe; it serves a different purpose from Google's installed-app signing key when Google manages that key.
6. Upload the AAB to **Internal testing** first. Add the authorized testers and share the opt-in link. Install through that channel and repeat the workflow/push tests.
7. Complete the store listing, screenshots, contact details, content rating, advertising declaration, privacy policy and **Data safety** answers truthfully. This is an admin app that accesses business/customer records; do not declare it collects no data without a review.
8. Complete **App access** information so reviewers can reach restricted features safely. Use a dedicated review account and isolated test data with minimal permissions; do not share the owner's password, recovery codes or genuine customer records. Explain MFA/access requirements through the console's supported review process.
9. Complete any required closed testing and apply for production access if your account requires it. Google's current rule for affected newer personal accounts includes at least **12 opted-in testers continuously for 14 days**; internal testing alone does not satisfy that requirement. Organization/account rules can differ. [Play testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en).
10. Check the current target SDK requirement and every console warning before submission. This project currently targets **API 36**. Meeting that setting alone does not prove Play approval or complete policy/native-library compliance. [Google Play target API requirements](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en).
11. Submit the selected release for review. Resolve any requested changes. After approval, roll out to the intended audience and monitor login, API errors and push delivery.

An uploaded AAB is not the same as a published app. Review, account verification and required testing must finish first. Do not upload the development/debug APK, demo build, server source or private keys as the release.

## 12. Give staff a clear installation/update message

Keep the distribution private. Include:

- App name and version.
- The approved download or Play test/store link.
- Which staff are allowed to use it.
- A reminder to use their own administrator account and allow notifications.
- A contact person for installation or lost-password problems.

Use the separate **RV Brothers Demo** for client work-reference demonstrations. It contains fictional data and must not be presented as a live connected administrator workspace. Do not show customers your signed-in admin app or customer records.

## 13. Update the app later

1. Test the backend change on staging first. Keep older installed app versions compatible during rollout.
2. If the update needs new backend behavior/migrations, deploy the compatible backend first.
3. On the development computer, check the three live URLs in `.env.local`.
4. Run the app checks, then `npm run android:sync` again. Without syncing, Android can contain old screens.
5. Increase `versionCode` and update `versionName` in `android/app/build.gradle`.
6. Generate a new **signed release** using the same established signing arrangement.
7. Test the update over the previous release on a real phone. Confirm session handling, notifications and permissions.
8. Share the replacement APK through the same trusted private channel, or upload a new AAB/release to the appropriate Play track.

The app currently has **no automatic private-APK update service**. Staff must install each approved APK update; Play handles updates for its own channel. Normal order/product/stock updates use the API and do not need an APK release.

For a bad release, stop distribution and have the developer prepare a fixed build with a **higher** version code. Do not assume staff can install an older APK over a newer version. Preserve release artifacts and keys so recovery is possible.

## 14. Troubleshooting

| Problem | What to check |
| --- | --- |
| App still says LOCAL TEST BUILD or shows sample data | The emulator/demo bundle was synchronized. Run live configuration checks and production `android:sync`, then sign a release again. |
| App cannot connect | Live HTTPS URLs, certificate, backend health, mobile flag and actual phone internet. Do not enable cleartext globally. |
| Browser preview refuses live admin sign-in | Intentional protection. Test live authentication in the installed native app. |
| Products load but images do not | `VITE_WEBSITE_URL`, persistent media files, public image URLs and the website media relay. |
| Firebase client config error during Gradle build | Correct `android/app/google-services.json` and package/project match. Never substitute a service-account key. |
| Login works, but push does not | Android permission, fresh authenticated registration, correct Firebase project, server credential/flags, push cron output and session validity. |
| An alert opens a sign-in screen | Session may have expired; authenticate normally. Never bypass that protection for notification links. |
| Password-reset or enquiry mail does not arrive | Backend SMTP plus `process-notifications`; push cron does not send these emails. |
| APK says not installed/update incompatible | Debug-versus-release signature conflict, wrong package, version code, supported Android version or developer verification. |
| Android Studio fails with a Java/Gradle error | Confirm Gradle uses JDK 21 and SDK 36 is installed. Do not upgrade dependencies blindly. |
| You changed code but the APK looks old | Rebuild/sync the production bundle, verify generated mode, then generate the new signed release. |

## 15. Release checklist

- [ ] Hostinger website/admin/backend deployment checks passed, including production gates.
- [ ] Genuine HTTPS addresses are configured in the production app bundle.
- [ ] Existing encryption keys/data were migrated safely; owner login and recovery work.
- [ ] Backend mobile API, FCM configuration and both push/email schedules are verified.
- [ ] Correct package and Firebase client file are used; no private server key is in the app.
- [ ] Version is recorded; signed release artifact, keystore and passwords are backed up privately.
- [ ] Real-phone workflow, permission, update and foreground/background/closed-app push tests passed.
- [ ] Developer verification/distribution requirements for the chosen channel are complete.
- [ ] For Play: review/testing requirements are complete and the intended release is actually available.
- [ ] Staff have the trusted installation link and instructions.

Only mark the app live after these checks are completed for the chosen distribution route.

Developer reference: [Capacitor project README](../capacitor-mobileapp/README.md) and [implementation/verification record](CAPACITOR_ADMIN_APP.md).
