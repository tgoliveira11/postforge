# PostForge sign-in checks

After updating Secure Auth, run `npm ci`, `npm ls @tgoliveira/secure-auth uuid` and `npm run validate` against a disposable database. Keep the exact version in the dependency test aligned with the manifest and lockfile. Preserve the package's WebAuthn handlers, native forms and server-side verification.

## Automated checks

The login tests render the installed UI without hydration using mocked sessions and challenge email. Both passkey and password use the credentials challenge. OAuth uses the pending session and the separate completion page and POST endpoint. The tests do not exercise an extension, a physical authenticator or an external provider.

## Manual Firefox and Enpass checklist

Use an authorized test environment with a stable trusted HTTPS origin, matching callback and WebAuthn settings, an existing verified MFA test identity, an unlocked vault, and one matching item per site. Enable extension access, page-load autofill, sign-in after filling, automatic OTP and passkey handling. Keep credential values, cookies and codes out of logs.

- Inspect the initial HTML for an email field and passkey option. After autofill, hover over the passkey button for eight seconds. Repeat with keyboard focus. Neither should advance to the password screen.
- Choose and confirm the passkey. Expect a fresh MFA document and no password POST.
- Start again and allow password autofill. Expect a fresh document at `?step=password`. Check the URL contains no email and the draft contains only the email.
- Test a pending OAuth callback. Expect the MFA form on first render, then `/login/2fa/complete` and a single POST to `/api/auth/login/oauth-2fa-complete` after verification.
- For all three paths, check for the visible read-only username, one six-digit text field preserving leading zeros, one verification and arrival at the administrator dashboard without a manual reload. Confirm a pending session cannot access admin routes.
- Check that an invalid code requires a manual retry, backup entry suppresses automatic submission and CAPTCHA requires user interaction. An unverified address must remain blocked when verification is required.
