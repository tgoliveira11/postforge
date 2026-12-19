# Hosted account mail via Outpost Server

This is a staged production integration. Enabling the adapter does not establish provider delivery. Keep the previous route active until project isolation, eligible recipients, branding, sender policy, suppression continuity, throughput and recovery are verified. Use a distinct production machine key with only messages:send in OUTPOST_SERVER_KEY. Set OUTPOST_EVENT_KEY to a stable, independent base64url secret generated from 32 random bytes. Never copy either secret into client bundles or previews. Set EMAIL_PROVIDER=outpost-server only in the approved production deployment.

Secure Auth retains local token generation and renders the message. The server-only provider submits a single raw message to the fixed HTTPS endpoint with a five-minute admission lifetime. The project supplies the default sender. A queued receipt or explicit duplicate receipt is required. The client never follows redirects or retries through another transport.

The provider interface supplies no durable event ID. Token links use a keyed digest stable across machine-key changes. Other notifications generate an occurrence per invocation so identical legitimate notifications remain independent. A newly generated expiry may conflict with a prior submission. After a timeout or lost response, reconcile the original occurrence with Server before any retry. This adapter does not provide an atomic transaction spanning the authentication database and Server. Require durable occurrence tracking for automated retries.

## Cutover and retirement

1. Record the rollback revision, suppression snapshot, outstanding queue states, provider retry horizon and authorized canary. Verify the hosted domain and all template links against the project's admission policy. Pause new submissions during route changes.
2. Enable central submission for new work only. Freeze prior work without replay, including during rollback.
3. Stop legacy wakes for switched streams. Preserve historical rows, suppression evidence and callback retention without sending pending work. Keep unrelated streams isolated.
4. From a reviewed checkout, run `node scripts/stage-central-mail.mjs`. In the printed isolated directory run `npm ci --ignore-scripts`, `npm run typecheck` and the hosted build. Deploy only that directory for final retirement. It excludes the embedded package, direct Resend adapter, old worker routes and database migration tooling. Never generate database migrations from the staged schema. Verify authentication, delivery receipts, suppression and absent retired routes before closing the change. Regenerate on future releases.

## Project-specific checks

Preserve ordinary PostForge installs and the optional embedded provider. The production showcase keeps its publisher allowlist and registration policy. Verify reset and verification links to the showcase origin. Run `npm run build:showcase` with its production configuration. After retirement ensure /api/cron/outpost is absent and no schedule remains.

## Account canary

Keep EMAIL_PROVIDER=outpost and set OUTPOST_ACCOUNT_CANARY=admin only in production after checking ADMIN_EMAIL against the authorized account. Only that exact address (case insensitive) uses central delivery. A rejected or uncertain central submission never falls back. Other accounts keep the configured route. Unset the canary on rollback or when switching EMAIL_PROVIDER to outpost-server. Keep previous submissions frozen during rollback and reconcile uncertain outcomes separately.

## Hosted production retirement

After approval, clear OUTPOST_ACCOUNT_CANARY and OUTPOST_LEGACY_DRAIN and set EMAIL_PROVIDER=outpost-server on the production project. Use the normal main build command through npm. The hosted build hook constructs a central-only source tree in the disposable Vercel checkout before Next.js starts. It preserves public publisher documentation and excludes local queue routes, direct providers and worker code. The build dependencies may still include the optional embedded package. Do not deploy with a direct next build command that skips this hook.

The client sends the Secure Auth token digest for a single distinct 43-character account token found in HTML or plain text. Duplicate copies of that same token are allowed. An ambiguous token set or missing local authentication secret blocks submission. The Server must accept and seal this digest and check active token state before delivery. Keep credentials confined to their respective applications. Check the production route manifest and scheduler before retiring the previous deployment. Never resume old pending work.
