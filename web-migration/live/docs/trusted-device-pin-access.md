# Trusted-device four-digit PIN access — proposed implementation

Status: draft implementation in feature/trusted-device-pin-20261206; not tested or deployed. Existing password authentication remains available. PIN stays disabled unless the migration and dedicated AUTH_PIN_SECRET are configured. Do not enable on production before security acceptance.

## User experience
- On a trusted enrolled device, preselect the last successfully used account and show its display name or username. If multiple accounts are enrolled on that device, provide a compact searchable dropdown of only those enrolled accounts. Use the stable internal user ID as the option value, never as a visible label unless the account has a distinct approved staff-facing login ID.
- Normal staff enter a masked numeric four-digit PIN after account selection; no repeated username typing. Preserve leading zeros. On an unenrolled device show the existing username/password sign-in, with no public staff directory or account list. Do not persist PINs or authentication secrets in browser storage; fetch enrolled account labels using the trusted device credential.
- If an enrolled account is removed, disabled or revoked, remove it from the device picker. Keep a separate "Use another account" password-login action for enrolment. A selected account label or ID is not proof of authentication.
- First login/enrolment and recovery use the existing strong password and an authenticated, CSRF-protected enrolment flow. A user can opt out and use their password.
- Admin can disable PIN access and revoke trusted devices per account, without seeing a user's PIN. User can revoke their own devices or reset PIN after strong reauthentication.
- Existing effective role and permissions remain authoritative. Do not create Event Manager or other new login roles as part of this work. Exclude Admin, finance and any account with equivalent elevated permissions from PIN-only authentication.
- Do not enable PIN automatically for existing accounts or change passwords, access assignments, or production data.

## Security implementation gates
- Require an unguessable device-bound credential (prefer a user-verifying WebAuthn credential, or a high-entropy Secure HttpOnly SameSite cookie plus PIN). A username and four-digit PIN alone must never create a session.
- Store only hashes of device tokens, and a salted, server-secret-protected PIN verifier if implementing an app-managed PIN. Never store or log plaintext PINs. Do not expose the secret to browser JavaScript. Use a separate Worker secret, fail closed if absent.
- New D1 tables must be additive and reviewed before rollout. Keep expiry, revocation, and failed-attempt counters server-side; use atomic attempt accounting and a maximum of five failed attempts before requiring strong reauthentication. Apply per-account and device limits independently of IP and prevent parallel-request bypass. Avoid common repeated and sequential PINs.
- Revoke enrolled credentials on password reset/change, role/permission elevation, account deletion, and explicit device removal. Recheck effective permissions for each PIN login, including finance/management overlays. Use short-lived sessions and existing secure cookie/CSRF mechanisms; sensitive operations require strong reauthentication.
- Keep password recovery operational. No new default PIN, shared PIN, or administrative bypass.
- Existing public Workers application must not accept a four-digit PIN through its current password endpoint.

## Acceptance
1. Existing password login and forced password change continue to work.
2. A normal staff account can enrol after strong login, then sign in on the same device using a four-digit PIN.
3. PIN login fails from an unenrolled, expired, or revoked device.
4. Five failed attempts lock PIN access, including concurrent and multi-IP attempts; password recovery remains possible.
5. Admin/finance and elevated accounts cannot enrol or use PIN access, including after role changes.
6. All existing assigned-event visibility and permissions remain unchanged.
7. Logout clears session; explicit remove-device revokes trust. Password reset, deletion and access changes revoke appropriate credentials.
8. No PIN or device secret appears in logs, responses, exports, or localStorage. Verify CSRF, replay resistance, and account enumeration protection.
9. Mobile keyboard and masked four-digit input work, including leading zero. Last enrolled account is preselected, multi-account devices show only enrolled accounts, revoked accounts disappear, and fallback login remains available. Unenrolled devices cannot enumerate staff accounts.
10. Run Node, D1 migration, browser and security tests in staging before any production deployment.

## Draft rollout requirements
- Review and apply the additive 20261206_trusted_device_pin.sql migration to a staging D1 database first.
- Provision a unique high-entropy AUTH_PIN_SECRET via Worker secrets, never source control. Do not reuse the password rate-limiting secret.
- This draft uses a secure browser cookie (not hardware-bound WebAuthn), 30-day device trust and two-hour PIN sessions. Conservative permission allowlist excludes elevated and master-data accounts. The native account picker is not yet searchable. Individual device inventory and sensitive-operation step-up coverage still require review.
- Run npm test, real D1 concurrent-attempt and revocation tests, and browser acceptance before production. Do not deploy the draft branch as a complete release.
