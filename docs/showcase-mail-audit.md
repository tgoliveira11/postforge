# Hosted Showcase mail audit, 2026-12-21 UTC

Scope covers the email hypothesis and the failed Showcase builds. No production
writes, migrations, email sends or changes to third-party installations.

## Delivery and wake attribution

| Production revision | Ready (UTC) | Vercel mail schedule |
| --- | --- | --- |
| 0c780d9 | Dec 19 03:18:53 | Every 30 minutes |
| ccaf83d | Dec 19 17:02:31 | Every 30 minutes |
| c384fce | Dec 19 17:26:45 | None |
| 1b89dcc | Dec 21 14:37:51 | None |

The final two builds logged central profile selection. The current project
also has no cron definitions. Anonymous GET on the retired URL returned 404.
Legacy environment names remain configured. Their presence alone does not
show that any worker ran. No secret values were read for this report.

- Earlier optional path — Secure Auth → embedded queue → post-response delivery
  or scheduled send and retention. A 30-minute schedule has 48 slots per full
  day. A slot is neither a confirmed execution nor a confirmed database wake.
- Current deployment — Secure Auth → central Outpost Server → delivery and
  retention. Auth still uses PostgreSQL for accounts and tokens.
- Branch — the same central path is mandatory. No embedded fallback, direct
  Resend delivery or scheduled worker. The static 404 also prevents the retired
  URL reaching the legacy redirect lookup in `src/app/(public)/[...legacyPath]/page.tsx`.

There were zero configured local mail cron slots on Dec 20. The Dec 20 compute
total cannot be attributed to this schedule. Production query histories and
per-request wake times were not available for this check. Actual historical
worker calls, exclusive CU-hours, cost per visit and other sources remain
unattributed. Do not book savings from a schedule that was already off.

## Build incident

Both failed builds (dd65c8e at 14:28 UTC and b40bdb9 at 14:32 UTC on Dec 21)
passed the configuration check and restored the same dependency cache from
c384fce. In b40bdb9, `scripts/stage-central-mail.mjs:75-76` expected
`node_modules/.hosted-source-backup` to be absent. The restored copy triggered
an assertion before Next.js compiled. Reproduced locally by creating the
directory before running the old hook in a disposable checkout. [PR 56](https://github.com/tgoliveira11/postforge/pull/56)
moved the swap to a fresh checkout-local directory. Production 1b89dcc
restored the cache, selected central mail and reached READY independently of
this branch.

## Reproduction and rollback

1. Follow [the deployment guide](showcase-vercel.md) for disposable PostgreSQL
   setup and the isolated registration test. It simulates two central receipts,
   confirms registration, verification, login and password recovery, and
   checks that the local outbox is empty.
2. Run `npm test -- scripts/check-showcase.test.mjs scripts/stage-central-mail.test.mjs scripts/hosted-cache.test.mjs src/lib/email/central-email-provider.test.ts src/app/api/cron/outpost/route.test.ts`.
   The cache regression test repeats the hook twice with a pre-existing backup.
3. Only in a disposable copy, set the profile required by
   `scripts/check-showcase.mjs` with synthetic keys, local database and no live
   providers. Create `node_modules/.hosted-source-backup`, then run
   `npm run build:showcase`. The build replaces its source tree. Check Next
   server traces for embedded Outpost and Resend dependencies. Neither appeared
   in the tested build. Start that build with an unreachable local database.
   Five anonymous and five dummy bearer requests to the old cron path returned
   404. No real email delivery was attempted.
4. Before deployment the branch can simply be left out. After deployment,
   restore a verified central-only build such as 1b89dcc with the central
   profile intact. Verify the log marker, empty schedule and 404 again.
   Never drain the old queue. No database restoration or content cache purge
   is needed. Reconcile uncertain receipts with Outpost Server before retry.
