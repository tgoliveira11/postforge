# Hosted Showcase database pilot • 2026-12-21 UTC

Local branch `feature/showcase-neon-idle` builds on the [central mail work](showcase-mail-audit.md).
Both flags default off. No rollout, production SQL, new service or capacity change.

## What woke the database?

We cannot identify an unattended visit from HTTP traffic. On Dec 20 every one of
81 Neon starts had an HTTP candidate. 51 coincided with failed legacy lookups.
37 of those included unsupported OAuth or OpenID discovery. No start coincided
with the MCP endpoint alone. No periodic mail work appeared that day. There is
no evidence here that the idle editor wakes Postgres.

| UTC interval | Function calls | Neon starts | Metered CU-hours | Notes |
|---|---:|---:|---:|---|
| Dec 19 | 2,642 | 95 | 16.511 | 16 starts with mail cron alone, two unmatched, rollout day |
| Dec 20 | 1,002 | 81 | 10.659 | 1 CU, central Outpost, revision c384fce |
| Dec 21 to 14:47 | 517 | 49 | partial | Includes replica promotion at 14:17:31 and deploy at 14:37:51 |

Main and production were 1b89dcc when checked. The hosted project showed production
database variables and no preview binding for those names. Other clients with a
connection string remain possible. The Neon endpoint reported timeout 0 (default
setting). The shortest complete Dec 20 start-to-suspend interval was 311 seconds.
This suggests about five minutes plus overhead. The configured effective timeout
still needs independent confirmation. The 0.25–1 CU change had less than 30 minutes
of observations. There is no post-resize daily baseline yet.

### Attribution and uncertainty

Read existing Vercel function invocations (4,989 from Dec 18 22:00 to Dec 21
14:47), Neon operation history and hourly compute seconds. Use UTC start timestamps,
group by normalized route, method and status. Split legacy matches only by exact
public protocol paths. Keep no user agent, IP, raw URL, headers or query values.
For each start collect distinct families with timestamps in [start − 4 s, start + 1 s].
Counts below assign each start once. For the sensitivity model assume MCP 401
responses failed before SQL and use all remaining invocations as SQL candidates.
For each candidate form [t, t + 311 s], clip to the day including carry-in, sort
and merge overlapping intervals. Subtract the union length after dropping one
family. Marginal times overlap and must not be added. At the old fixed 1 CU each
hour represents one CU-hour. At minimum capacity multiply by 0.25.

| Dec 20 family | Calls | Starts assigned | Marginal hours | Evidence and tradeoff |
|---|---:|---:|---:|---|
| Exact discovery | 129 | 37 | 3.080 | 32 with MCP, 4 alone, 1 with other discovery. High confidence in 404 SQL, medium in attribution. Cheap exact 404 |
| Other legacy | 91 | 14 | 1.564 | Includes 2 with MCP. Real redirects possible. Low cost to coalesce bursts, expensive to eliminate isolated reads safely |
| MCP | 396 | 0 alone | uncertain | 383 POST 401, 12 GET and 1 HEAD 405. Pre-auth rejects cost zero locally. Valid key shape requires global rate limit and validation |
| Home | 63 | 9 + 1 mixed | 0.941 | Live cards, eliminate topic and speculative requests |
| Tags and categories | 95 | 7 | 0.150 | Live counts, 5 tag and 2 category starts |
| Publisher guide | 33 | 5 | 0.440 | Static Markdown and dynamic settings. Cheap warm reuse |
| Article | 45 | 4 | 0.231 | Live publication, neighbors and related content |
| llms.txt | 15 | 3 | 0.153 | Live published index |
| Sitemap | 8 | 1 | 0.048 | Live slugs and taxonomies |
| Media and assets | 40 | 0 | 0.003 | Keep live ownership, publication time and reference checks |
| Remaining routes | 87 | 0 alone | mixed | Includes blog listing, real search, RSS, account pages and analytics |

All 220 legacy requests returned 404, with 172 repeated path/status observations
in the wider window. No bot attribution is possible. The model yields 10.724 h
versus 10.659 metered. Treating every MCP request as SQL gives 19.528 h, inconsistent
with measured use. Under that deliberately pessimistic assumption removing discovery
alone saves only 0.174 h. Individual historical 401s cannot be classified further.
See `src/modules/article-mcp/transport.ts:93–118` for the authorization boundary.
With a 300–315 second window, removing discovery under the first assumption
saves 3.04–3.10 active hours. Other unknown well-known URLs stay live.

At $0.106/CU-hour Dec 20 cost $1.13. The same active time at a constant 0.25 CU
would cost $0.282/day ($8.47 per 30 days). The replay without discovery yields
7.644 active hours or 1.911 CU-hours at minimum, $0.203/day ($6.08 per 30 days).
That is about $0.202 per 1,000 original function invocations. Cost per 1,000 human
visits is unknown. Compute it as 106 × metered CU-hours / measured visits for the
same interval. Include function time, logs, storage and bandwidth separately.
Increased origin traffic for feeds could offset savings. Even removing every
legacy request leaves 5.70 modeled hours. The target of 0.75 CU-hours/day
requires at most three hours at minimum capacity. No savings are guaranteed.

## Request flow

~~~text
Before
discovery → legacy page + public layouts → redirect and settings SQL → 404
home → settings + live posts + per-story relations + popular topics → link prefetch
feed → published rows + per-story relations → shared cache for up to 3600 s + stale period

Pilot
exact unsupported GET/HEAD discovery → proxy → 404, no SQL
other legacy → short source index → missing or current live target
home → short settings snapshot + one live ordered join → explicit navigation
lists and feed → live selection → up to three batched relation reads per cold list
guide → short settings snapshot + compiled Markdown per process
media → live permission and reference check → bytes
MCP → existing preflight → live limiter, validation, scopes, owner and approval
~~~

- `src/proxy.ts:19` and `src/lib/showcase-idle.ts` reserve only the three discovery
  names oauth-protected-resource, oauth-authorization-server and openid-configuration
  under /.well-known, each with or without /api/mcp. Confirm before activation
  that none is a configured redirect or a supported provider document. These six
  exact paths would mask a conflicting redirect. The service rejects new conflicts.
- `src/modules/redirects/redirects.repository.ts:36` retains up to 2,048 sources.
  Overflow falls back to live lookup. Inserts and deletes clear the local slot.
  A different process, import or restore may miss a new redirect for four seconds.
  Existing targets are rechecked on every hit. Random paths never become cache keys.
- `src/db/showcase-snapshot.ts` and `src/modules/public/blog-config.ts:97` coalesce
  settings reads, expire four seconds from load start and discard failures.
  Only public configuration is shared. No session, search, article HTML or visibility
  decision is added to the cache. No polling, refresh worker or build-time SQL snapshot.
- `src/app/(public)/page.tsx:15`, `src/modules/public/public-posts.service.ts:12`
  and `public-posts.repository.ts:395–450` keep ordering and eligibility live.
  The revision metadata cache in `reader-cache.ts` drops from 30 to 4 seconds.
  Existing admin invalidation remains. Feed and both llms routes use no-store
  during the pilot to avoid serving withdrawn content from old CDN entries.
- `src/components/public/public-link.tsx` suppresses speculative reads on public
  navigation. `src/themes/showcase/workshop.tsx` receives a 24 ms local preview
  delay instead of 100 ms. Search remains submit-driven. Existing article analytics
  use a live slug check without loading related metadata. Instrumentation adds no
  database events. Existing product analytics still operate.

## Local measurements

PostgreSQL 16, four synthetic articles, Node 26, Next 16.5.3, same hosted build,
separate processes, metrics on both. 101 paired rounds of 21 requests per
configuration (4,242 total). Links and status codes matched, ignoring internal
chunk order and the intentional empty discovery response. First round included
in SQL totals, excluded from nearest-rank server p95. Durations measure HTTP
request start to response finish in the server process. They exclude network,
hydration and real Neon startup.

| Measurement | Off | On |
|---|---:|---:|
| Total Drizzle statements | 5,781 | 3,369 (−41.7%) |
| p95 sum of server times per round | 104 ms | 81 ms |
| Home p95 | 9 ms | 7 ms |
| Blog listing p95 | 7 ms | 7 ms |
| Article A / B p95 | 10 / 9 ms | 10 / 9 ms |
| Search p95 | 9 ms | 8 ms |
| Guide p95 | 18 ms | 4 ms |
| Discovery reads, including first | 3 | 0 |
| Anonymous MCP POST 401 / GET 405 reads | 0 / 0 | 0 / 0 |
| Random misses, first then next distinct path | 3 + 3 | 2 + 0 |
| Valid redirect, warm index | 3 | 1 |
| Home reads, first round after earlier settings lookup / warm | 16 / 4 | 1 / 1 |
| Four direct cover requests | 4 | 4 |
| First listing after home / first RSS | 3 / 14 | 5 / 5 |
| Warm guide reads | 1 | 0 |
| Warm article reads without browser analytics | 8 | 7 |

The listing no longer inherits the home page's relation loads. Cold listing
cost rose by two reads in this sequence. With an unreachable local port,
discovery, unauthenticated MCP POST and unsupported GET still returned 404,
401 and 405 with zero statements. This tests outage behavior, not wake latency.

Headless Brave with external requests blocked, from home to editor, one session
per width and flag. At 390 px SQL fell from 23 to 5 (3 responsive images each).
At 1440 px it fell from 24 to 6 (4 images each). Baseline prefetch accounted
for 4 and 16 reads respectively. No speculative SQL remained in this journey.
The second baseline visit reused reader metadata. Total browser request attempts
fell from 29 to 25 and 38 to 26. Each session ran 30 edits and one reset with
zero extra requests. Preview p95 measured on the next animation frame fell
from 118 to 34 ms at both widths. Advancing the page clock 30 minutes added
no requests. A clock jump does not reproduce 30 minutes of real inactivity.

Two pilot processes observed direct fixture edits without any app invalidation.
Draft, future timestamp, publish, updated title, rename and withdrawal respected
visibility on article, home, listing, search, RSS, sitemap, both llms files and
original cover. New redirect visible after 4.1 seconds, removed target gone
immediately. A separate local authenticated administrator followed by a fresh
browser context passed home, page two, article, tags and search comparisons.
Anonymous admin access redirected to login. The validation suite exercised MCP
authoring, review, authenticated HTTP, conditional media and simulated central
mail. It passed 1,158 tests, 90.21% branch coverage, typecheck, lint (three
existing warnings) and default build. Hosted build passed in a separate copy.

### Repeat locally

1. Follow [disposable database setup](../examples/showcase/README.md) and restore
   the four articles. Use an isolated checkout without production secrets. In
   that database only, insert one row into redirects with source_path /old-post
   and target_path /blog. For the full validation suite migrate another local
   database ending in _test, set ARTICLE_MCP_TEST_DATABASE_URL to that database
   and run `TEST_SHOWCASE_REGISTRATION=1 TEST_OUTPOST_DATABASE=1 npm run validate`.
2. Copy tracked files to a disposable directory before the hosted build. Staging
   removes embedded mail files from the build tree. Install with npm ci. Use
   synthetic values matching scripts/check-showcase.mjs, local DATABASE_URL,
   APP_BASE_URL and NEXTAUTH_URL http://127.0.0.1:3011, then npm run build:showcase.
   Do not use live email, storage, analytics or auth credentials.
3. Run separate next start processes on 127.0.0.1 with the same build,
   UPLOAD_PROVIDER=local, UPLOAD_LOCAL_DIR=./showcase/media and
   POSTFORGE_SHOWCASE_SQL_METRICS=1. Use POSTFORGE_SHOWCASE_IDLE=0 on port
   3011, 1 on 3012 and 3014 and 1 with a closed local database port on 3013.
   Capture stdout separately. Keep the test Host at 127.0.0.1:3011 for MCP.
4. From the original checkout run `node examples/showcase/idle-probe.mjs`.
   Save just this run's two log segments. Run
   `node examples/showcase/idle-results.mjs off.log on.log`. With a disposable
   DEMO_DATABASE_URL run `node examples/showcase/idle-visibility.mjs`. It mutates
   the fixture and must never target a shared database. Copy idle-browser.mjs
   to a temporary package with playwright-core 1.57.0 and run with BROWSER_PATH
   set to a Chromium executable. For manual session checks use a separate process
   with matching localhost origin, PUBLIC_POSTS_PAGE_SIZE=2 and a synthetic admin.
   Discard the test database and stop local servers after testing.

## Activation, monitoring and rollback

Only POSTFORGE_SHOWCASE_DEPLOYMENT=1 with POSTFORGE_THEME=showcase is eligible.
Use POSTFORGE_SHOWCASE_SQL_METRICS=1 independently for a baseline. The opt-in
Node HTTP subscriber in src/instrumentation.ts and src/db/showcase-metrics.ts:15
emits showcase.sql to stdout. It records request family, coarse browser origin,
method, status, UTC completion, elapsed and first statement milliseconds,
SELECT count, other statement count and snapshot hits/misses. Other statements
include unclassified SQL. Connection setup, independent clients, raw SQL outside
this Drizzle instance, CDN hits and aborted responses are outside these counters.
Validate runtime coverage against platform invocations before attribution.
Internal subrequests may also produce entries. Do not infer unique visits from
these logs. Turn off temporary logging after sampling.

After approval, first check all six path conflicts and confirm the endpoint's
suspend policy. Use an isolated environment for a real 60-minute idle run
(target 50 continuous suspended minutes), a 30-minute open tab, suspended
cold-start tests, and full panel and MCP edit/schedule/delete cycles including
CDN withdrawal. Compare 72 hours and seven matched days with deployment windows
marked separately. Report mean and worst daily CU-hours, peaks, visits,
per-1,000 visit cost, p75 field LCP and INP and p95 navigation and search.
Those checks and real-provider latency remain pending. Investigate unpaired
starts against external connections, CI, restore jobs and provider operations.

For an exposure, failed publication, incorrect search, auth failure or material
latency regression, set POSTFORGE_SHOWCASE_IDLE=0 and redeploy the prior known
good configuration. Set POSTFORGE_SHOWCASE_SQL_METRICS=0 independently. Stop
routing to old instances to discard process-local snapshots and compiled guide.
Purge old CDN feed and llms responses on transition. Verify current public
visibility and MCP rejection again. There is no schema migration to reverse.
