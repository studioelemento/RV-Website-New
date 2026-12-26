# Admin login and password recovery

## Sign-in

Open the admin `/login` page and enter the registered administrator email and password. Successful password verification leads directly to the authorised admin area when MFA is OFF, or to MFA verification when it is ON. Five failed password attempts trigger a 15-minute lockout. Sessions use a 30-minute idle limit and 12-hour absolute limit.

## Lost password

1. Select **Forgot password** on the login page.
2. Enter the email registered to the active administrator account and choose **Email Password Reset Link**.
3. The backend stores a hashed action token and transactionally queues the essential `ADMIN_PASSWORD_RESET` email. The public response is identical for active, missing and inactive accounts.
4. The existing `process-notifications` scheduled job delivers queued messages using configured SMTP. Schedule it frequently (for example, every minute); a request alone does not execute the worker. Development capture does not send external email.
5. Open the emailed `/reset-password?token=...` link within 30 minutes. Set and confirm a password of 12�128 characters containing uppercase, lowercase, a number and a symbol.
6. Completion consumes the link atomically, invalidates outstanding reset links for that account, revokes active sessions and clears the password lockout. Sign in again with the new password and complete MFA if it is ON. Password recovery does not remove MFA or regenerate recovery codes.

Expired reset emails are rejected by the worker and their sensitive payload is scrubbed. Sensitive email payloads are also scrubbed after SMTP acceptance/development capture. SMTP acceptance does not prove inbox delivery.

## Required setup and observed local blockers

- `ADMIN_URL` must point to the actual admin application (HTTPS in production), rather than the fallback `http://localhost:3002`.
- Configure the existing SMTP integration in admin Settings > Integrations or server-side `SMTP_*` environment settings. Keep credentials out of source control and chat.
- Configure the existing notification scheduled job; no deployment or scheduler changes were performed here.
- Owner-authorized local maintenance changed the existing active studioelemento administrator email to `services.rvgroup@gmail.com`. Password, roles, MFA credential and recovery codes were verified unchanged; sessions, outstanding challenges and recovery links were invalidated. The new email is not marked independently verified. Transport remains `DEV_CAPTURE`, `ADMIN_URL` is unset and no reset email has been sent.
- Send a reset only to the registered administrator email. The business support email setting does not grant administrator access or redirect another account's recovery messages.

## Verification

`node --conditions=react-server --import tsx scripts/verify-admin-recovery.ts` from backend verifies generic responses, registered recipient, sensitive outbox, 30-minute expiry, concurrent single-use consumption, session revocation and expired-email scrubbing using synthetic database doubles. No real accounts are modified and no external mail is sent. `scripts/inspect-admin-recovery.ts` is read-only and prints only account existence/status and transport readiness, never credentials or links.

## Optional MFA control

Open profile menu > My Account > Two-Factor Authentication. The account status shows MFA ON or OFF; Administration > Security links here.

- OFF: login with administrator email and password. New accounts without an authenticator start OFF.
- ON: login with password followed by authenticator or recovery code.
- To turn OFF, confirm the current password and a fresh authenticator code. The operation revokes sessions, removes that account's authenticator credential/recovery codes and consumes outstanding MFA challenges. Sign in again with email/password.
- To turn ON, verify the current password, scan the QR code and confirm a valid code. MFA remains OFF until enrolment succeeds. Successful enrolment revokes earlier sessions and issues a new session plus recovery codes. An abandoned setup does not enable MFA.
- Preference changes are self-service only, protected by authenticated session, origin validation and a five-attempt/15-minute per-account rate limit. They are audited. No account's setting was automatically changed during this implementation.
- Existing SMTP/Turnstile credential changes retain their separate authenticator step-up requirement; enable MFA before changing those sensitive integrations.

Verification: backend and admin type checks/builds, admin and targeted backend lint, and `node --conditions=react-server --import tsx scripts/verify-mfa-preference.ts` passed. The integration test exercises real database/service behaviour inside an always-rolled-back synthetic transaction: OFF sign-in/session, wrong-password rejection, ON enrolment, MFA verification requirement, session revocation, used-code rejection, OFF confirmation and credential cleanup. Existing genuine accounts remain unchanged. Authenticated browser interaction was not exercised in this phase.
