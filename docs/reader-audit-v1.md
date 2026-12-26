# PF-reader-v1 local audit

PostForge 20d7654 vs the working tree, Showcase theme, local production builds,
synthetic published posts and a draft, analytics disabled. No hosted services.
Each cell reports **new TCP connections / PostgreSQL Bind or simple Query frames / elapsed ms**.
The final column shows sequential reads with a missing primary. A pooled connection
can execute SQL without opening a new connection. Cold runs use a new Next process
and a fresh generation per route. Warm runs reuse a process. Single observations
include local scheduling noise and are neither percentiles nor a CU estimate.

| Route | Cold before → after | Warm before → after | Missing primary |
|---|---|---|---|
| `/` | 0/0/509 → 0/0/305 | 0/0/5 → 0/0/4 | 5/15/345 |
| `/blog` | 0/0/259 → 0/0/298 | 0/0/4 → 0/0/3 | 0/7/19 |
| `/tags` | 0/0/290 → 0/0/290 | 0/0/4 → 0/0/3 | 0/2/8 |
| `/tags/smoke-topic` | 0/0/298 → 0/0/296 | 0/0/5 → 0/0/4 | 0/8/12 |
| `/categories` | 0/0/284 → 0/0/285 | 0/0/4 → 0/0/3 | 0/2/7 |
| `/categories/smoke-guides` | 0/0/305 → 0/0/296 | 0/0/6 → 0/0/5 | 0/8/11 |
| `/blog/smoke-three` | 1/3/339 → 0/0/317 | 0/0/5 → 0/0/4 | 0/12/35 |
| `/rss.xml` | 0/0/240 → 0/0/241 | 0/0/2 → 0/0/2 | 0/8/25 |
| `/sitemap.xml` | 0/0/238 → 0/0/238 | 0/0/1 → 0/0/1 | 0/4/6 |
| `/search` | 0/0/298 → 0/0/301 | 0/0/4 → 0/0/4 | 0/8/10 |
| `/absent-legacy` | 1/3/306 → 0/0/301 | 0/0/5 → 0/0/3 | 0/3/8 |
| `/blog/absent` | 1/4/321 → 0/0/309 | 0/1/6 → 0/0/3 | 0/4/8 |
| `/tags/absent` | 1/2/299 → 0/0/291 | 0/1/5 → 0/0/3 | 0/3/5 |
| `/categories/absent` | 1/2/299 → 0/0/292 | 0/1/5 → 0/0/3 | 0/3/6 |
| `/smoke-legacy` | 1/4/311 → 0/0/291 | 0/1/7 → 0/0/3 | 0/3/5 |
| `/search?q=smoke` | 4/10/319 → 4/10/322 | 0/6/9 → 0/6/12 | 0/7/10 |

Cold first connections on the original build include driver type discovery
(pg_catalog). Article construction reads posts and assets. Legacy paths
check the trigger in pg_catalog and load redirects. A matching alias then
reads its target. Missing article slugs also query posts. Missing taxonomy
slugs query tags or categories. Search uses English full-text matching
in posts plus relation hydration in categories and post_tags. Preserving
that search is intentional. Without the primary, settings also read
blog_settings. A new pool can repeat type discovery for each connection.

## Additional passes

| Request | Route | Before → after |
|---|---|---|
| HEAD | `/` | 0/0/5 → 0/0/4 |
| HEAD | `/blog` | 0/0/4 → 0/0/3 |
| HEAD | `/tags` | 0/0/3 → 0/0/3 |
| HEAD | `/tags/smoke-topic` | 0/0/5 → 0/0/5 |
| HEAD | `/categories` | 0/0/4 → 0/0/3 |
| HEAD | `/categories/smoke-guides` | 0/0/3 → 0/0/3 |
| HEAD | `/blog/smoke-three` | 0/0/4 → 0/0/3 |
| HEAD | `/rss.xml` | 0/0/2 → 0/0/2 |
| HEAD | `/sitemap.xml` | 0/0/2 → 0/0/1 |
| HEAD | `/search` | 0/0/3 → 0/0/3 |
| HEAD | `/absent-legacy` | 0/0/4 → 0/0/3 |
| HEAD | `/blog/absent` | 0/1/5 → 0/0/3 |
| HEAD | `/tags/absent` | 0/1/4 → 0/0/2 |
| HEAD | `/categories/absent` | 0/1/5 → 0/0/3 |
| HEAD | `/smoke-legacy` | 0/1/5 → 0/0/3 |
| HEAD | `/search?q=smoke` | 0/6/8 → 0/6/11 |
| prefetch | `/` | 0/0/5 → 0/0/3 |
| prefetch | `/blog` | 0/0/2 → 0/0/1 |
| prefetch | `/tags` | 0/0/2 → 0/0/1 |
| prefetch | `/tags/smoke-topic` | 0/0/4 → 0/0/3 |
| prefetch | `/categories` | 0/0/2 → 0/0/1 |
| prefetch | `/categories/smoke-guides` | 0/0/2 → 0/0/1 |
| prefetch | `/blog/smoke-three` | 0/0/2 → 0/0/1 |
| prefetch | `/rss.xml` | 0/0/3 → 0/0/2 |
| prefetch | `/sitemap.xml` | 0/0/3 → 0/0/2 |
| prefetch | `/search` | 0/0/2 → 0/0/1 |
| prefetch | `/absent-legacy` | 0/0/2 → 0/0/1 |
| prefetch | `/blog/absent` | 0/0/2 → 0/0/1 |
| prefetch | `/tags/absent` | 0/0/2 → 0/0/1 |
| prefetch | `/categories/absent` | 0/0/2 → 0/0/1 |
| prefetch | `/smoke-legacy` | 0/0/2 → 0/0/1 |
| prefetch | `/search?q=smoke` | 0/0/2 → 0/0/1 |
| RSC | `/` | 0/0/4 → 0/0/3 |
| RSC | `/blog` | 0/0/5 → 0/0/3 |
| RSC | `/tags` | 0/0/4 → 0/0/2 |
| RSC | `/tags/smoke-topic` | 0/0/5 → 0/0/3 |
| RSC | `/categories` | 0/0/3 → 0/0/3 |
| RSC | `/categories/smoke-guides` | 0/0/4 → 0/0/3 |
| RSC | `/blog/smoke-three` | 0/0/4 → 0/0/3 |
| RSC | `/rss.xml` | 0/0/2 → 0/0/2 |
| RSC | `/sitemap.xml` | 0/0/3 → 0/0/2 |
| RSC | `/search` | 0/0/4 → 0/0/3 |
| RSC | `/absent-legacy` | 0/0/3 → 0/0/3 |
| RSC | `/blog/absent` | 0/1/4 → 0/0/2 |
| RSC | `/tags/absent` | 0/1/6 → 0/0/2 |
| RSC | `/categories/absent` | 0/1/4 → 0/0/4 |
| RSC | `/smoke-legacy` | 0/1/4 → 0/0/2 |
| RSC | `/search?q=smoke` | 0/6/8 → 0/6/10 |
| browser | `/` | 0/0/733 → 0/0/744 |
| browser | `/blog` | 0/0/573 → 0/0/609 |
| click | `/blog/smoke-three` | 0/0/644 → 0/0/662 |
| browser | `/tags/smoke-topic` | 0/0/583 → 0/0/608 |
| browser | `/categories/smoke-guides` | 0/0/585 → 0/0/598 |
| browser | `/blog/smoke-three` | 0/0/616 → 0/0/619 |
| browser | `/search` | 0/0/585 → 0/0/587 |
| browser | `/blog/absent` | 0/1/600 → 0/0/602 |

Browser timings include waiting for network idle or a 600 ms observation
after client navigation. Prefetch and RSC follow the Next.js same-origin
cache-key redirect. Prefetch can return a shell. No full-page prefetch
is assumed. Authenticated requests, previews, real analytics writes and
remote Blob performance are outside this fixture.

## Reproduction

Use a clean disposable PostgreSQL 16 container on 127.0.0.1 and the same
loopback-only DATABASE_URL as the CI reader smoke job. Build with
POSTFORGE_THEME=showcase and local test secrets, without hosted deployment
flags. Run `PF_FIXTURE_MEASURE=1 bash scripts/reader-catalog/smoke.sh CONTAINER OWNER`.
For Chromium, install Playwright and Chromium in the disposable test copy
and also set PF_FIXTURE_BROWSER=1. The optional measurement requires
port 35191, the isolation tests use 35192–35194. The smoke job creates
roles and the reader_catalog_test database and must never target a shared
cluster. Use a fresh container for each run.

For independent cold requests, set PF_FIXTURE_COLD_PATH to one path from
the table per run. For the baseline use the same measurement harness with
20d7654 and preparation disabled, omitting the new offline assertions.
For a missing-primary control, use an unused random namespace on the test
reader only. The local proxy counts frontend protocol frames on plaintext
loopback and prints relation labels only. No query text or parameters are saved.
