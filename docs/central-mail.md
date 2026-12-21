# Hosted account mail via Outpost Server

The hosted Showcase only accepts `EMAIL_PROVIDER=outpost-server`. This policy
is keyed by `POSTFORGE_SHOWCASE_DEPLOYMENT=1`, independently of theme selection.
Use a dedicated production machine key scoped to `messages:send` in
`OUTPOST_SERVER_KEY` and a stable independent base64url secret generated from
32 random bytes in `OUTPOST_EVENT_KEY`. Keep both out of previews and browsers.
Clear `OUTPOST_ACCOUNT_CANARY` and `OUTPOST_LEGACY_DRAIN`. The mixed delivery
canary and embedded worker remain available only to independent installations.

Secure Auth retains local token generation and renders the message. The server-only provider submits a single raw message to the fixed HTTPS endpoint with a five-minute admission lifetime. The project supplies the default sender. A queued receipt or explicit duplicate receipt is required. The client never follows redirects or retries through another transport.

The provider interface supplies no durable event ID. Token links use a keyed digest stable across machine-key changes. Other notifications generate an occurrence per invocation so identical legitimate notifications remain independent. A newly generated expiry may conflict with a prior submission. After a timeout or lost response, reconcile the original occurrence with Server before any retry. This adapter does not provide an atomic transaction spanning the authentication database and Server. Require durable occurrence tracking for automated retries.

## Deployment and recovery

Use `npm run build:showcase` in the disposable Vercel checkout. The build hook
excludes the embedded provider, its schema exports, worker script and direct
Resend adapter before Next.js compiles the app. The shared template still
installs these dependencies for other sites. Never derive database migrations
from this reduced tree. The retired cron path has a static 404 to prevent
stale callers from falling through to the database-backed redirect lookup.

Verify the build log contains `Hosted central mail profile selected`, the
project and deployment have no mail cron, and the application traces contain
neither the embedded Outpost package nor Resend. Check the verification and
reset links using the [isolated test](showcase-vercel.md#release-verification).
Do not treat an accepted request as proof of inbox delivery.

Only restore a deployment verified to use central mail with no local schedule.
Preserve historical queue records and suppression data. Do not drain or
replay them. After rollback, check the active deployment and scheduler again.

The client sends the Secure Auth token digest for a single distinct 43-character account token found in HTML or plain text. Duplicate copies of that same token are allowed. An ambiguous token set or missing local authentication secret blocks submission. The Server must accept and seal this digest and check active token state before delivery. Keep credentials confined to their respective applications. Check the production route manifest and scheduler before retiring the previous deployment. Never resume old pending work.
