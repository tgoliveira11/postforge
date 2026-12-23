# PostForge sign-in checks

After updating Secure Auth, run `npm ci`, `npm ls @tgoliveira/secure-auth uuid` and `npm run validate` against a disposable database. Keep the exact version in the dependency test aligned with the manifest and lockfile. Preserve the package's WebAuthn handlers, native forms and server-side verification.

## Automated checks

The login tests render the installed UI without hydration using mocked sessions and challenge email. Both passkey and password use the credentials challenge. OAuth uses the pending session and the separate completion page and POST endpoint. The tests do not exercise an extension, a physical authenticator or an external provider.

## Manual Firefox and Enpass checklist

Use an authorized test environment with a stable trusted HTTPS origin, matching callback and WebAuthn settings, an existing verified MFA test identity, an unlocked vault, and one matching item per site. Enable extension access, page-load autofill, sign-in after filling, automatic OTP and passkey handling. Keep credential values, cookies and codes out of logs.

- After signing out, wait at least ten seconds on `/signed-out`. Confirm no login POST occurs until you choose Sign in again. Use the neutral path for `AUTH_AFTER_LOGOUT_PATH` in existing deployments.
- Inspect the initial HTML for an email field and passkey option. After autofill, hover over the passkey button for eight seconds. Repeat with keyboard focus. Neither should advance to the password screen.
- Select the same saved item without clearing the email. Hover for eight seconds, then check that Continue is visible and the password is hidden before clicking. Repeat twice after signing out. Record any early transition separately. Both steps offer a passkey, so its presence alone does not identify the step.
- Choose and confirm the passkey. Expect a fresh MFA document and no password POST.
- Start again and allow password autofill. Expect a fresh document at `?step=password`. Check the URL contains no email and the draft contains only the email.
- After Continue, wait for the password manager to fill the password. Move directly to the passkey button without clicking or focusing the field. Hover for at least eight seconds, then confirm the passkey. Repeat after selecting the same item again on the email screen. Require a successful passkey verification, zero password submissions, one MFA verification and dashboard access in each run. Record automatic focus separately from user interaction.
- Test a pending OAuth callback. Expect the MFA form on first render, then `/login/2fa/complete` and a single POST to `/api/auth/login/oauth-2fa-complete` after verification.
- For all three paths, check for the visible read-only username, one six-digit text field preserving leading zeros, one verification and arrival at the administrator dashboard without a manual reload. Confirm a pending session cannot access admin routes.
- Check that an invalid code requires a manual retry, backup entry suppresses automatic submission and CAPTCHA requires user interaction. An unverified address must remain blocked when verification is required.

## Secure Auth 0.16.2 QA results

The isolated PostForge build used the npm release, Firefox and Enpass with a synthetic account. Automatic password login, passkey after eight seconds of hover (with and without selecting the saved item again), and simulated OAuth with real TOTP each reached admin after one verification. Passkey flows sent no password POST. Sign-out remained on the neutral page for 11 seconds.

Manual reselection was intermittent on the original shared test domain. In nine trials with the same prefilled item and an eight-second hover, Continue was visible and the password was hidden before the click. Six trials reached a blank password field with no credential POST, two reached admin, and one returned to the challenge after submitting MFA. In one blank-field trial the second-step passkey reached admin with one verification and no password POST. The first two consecutive pairs both failed first and succeeded on retry. Without reselection, one click left the email screen unchanged and a subsequent control run reached admin. The cause remains unconfirmed. Keep the secondary passkey available and never copy passwords between documents.

On a dedicated test domain with a fresh synthetic item, the same npm release passed all five reselection trials (three eight-second and two twelve-second hovers). This comparison did not isolate the root cause. For reproducible tests, use one isolated domain per app and confirm the selection through form events without recording field values.

## Secure Auth 0.16.3 QA results

The official npm package passed six Firefox and Enpass sign-ins on the dedicated test domain. On the password screen, the pointer moved directly to the passkey after autofill. The measured hovers were 8.159 seconds without reselection and 8.172 seconds after reselection. Automatic focus occurred, with no manual interaction with the password field. Both flows and the first-screen passkey completed without a password submission.

Automatic password sign-in, password sign-in after reselection, and simulated OAuth with real TOTP also passed. Each flow reached admin after a single MFA verification. The final logout stayed on the neutral page for 12 seconds. The shared QA browser environment ran the app on Node 24.24.0. Local validation used the project's declared Node 26 release line.
