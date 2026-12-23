# Current Product Surface

> Living inventory of what PostForge exposes today. Update this file when routes, endpoints, jobs, integrations, or shipped/planned status changes.

**Last verified:** 2026-07-24

---

[Local Showcase demo](../examples/showcase/README.md) — optional `demo:seed` and `demo:restore` commands for a disposable database.

## Guarded public reads

[Reader extensions](reader-catalog.md) cover articles, Markdown, discovery,
empty search, absence-only redirect lookups and inline media on existing routes.
Optional probe filtering and crawler analytics exclusions run before SQL.
Redirect coordination requires a separate operator installation.

## Status legend

| Label | Meaning |
|-------|---------|
| **Shipped** | Available in `main` |
| **Planned** | Documented but not implemented |

---

## 1. Public app routes (Shipped)

[Public themes](themes.md) control the layout and page views. The bundled `default` theme preserves the original design. The optional `showcase` theme adds an English promotional home page, a local Markdown preview and [GA4 interactions](analytics-events.md) when configured. Color mode remains independent.

Route group `(public)` does not affect URLs. The public header shows direct links on wide screens and a keyboard-accessible menu on narrow screens.

| Route | Purpose |
|-------|---------|
| `/` | Home — featured and recent published posts |
| `/blog` | Blog index (paginated) |
| `/blog/[slug]` | Published post detail + previous/next navigation |
| `/search` | Full-text search (published posts) |
| `/tags` | Tag index |
| `/tags/[slug]` | Posts by tag |
| `/categories` | Category index |
| `/categories/[slug]` | Posts by category |
| `/[...legacyPath]` | Legacy URL redirects (DB-backed; 404 if no match) |

### Auth & account (guest-facing)

| Route | Purpose |
|-------|---------|
| `/signed-out` | Confirmation without login fields |
| `/login` | Sign in (`@tgoliveira/secure-auth`) |
| `/login/2fa` | Two-factor verification |
| `/login/2fa/complete` | Complete the pending OAuth MFA session |
| `/login/complete` | Post-login completion |
| `/register` | Account registration |
| `/forgot-password` | Password reset request |
| `/reset-password` | Password reset form |
| `/verify-email` | Email verification |
| `/check-email` | Check inbox confirmation |
| `/account-deleted` | Post-deletion confirmation |

### Legacy redirects

| Route | Redirects to |
|-------|--------------|
| `/settings/account` | `/admin/account` |
| `/settings/security` | `/admin/security` |
| `/settings/sessions` | `/admin/sessions` |

---

## 2. Admin routes (Shipped)

Admin links disable Next.js prefetch on visibility and hover. Navigation, authentication and private cache rules are unchanged.

Protected by `requireAdminSession()` — authenticated user whose email matches `ADMIN_EMAIL`.

| Route | Purpose |
|-------|---------|
| `/admin` | Dashboard |
| `/admin/posts` | Posts list |
| `/admin/posts/new` | Create post |
| `/admin/posts/[id]` | Post overview |
| `/admin/posts/[id]/edit` | Post editor |
| `/admin/posts/[id]/preview` | Preview |
| `/admin/posts/[id]/assets` | Post assets |
| `/admin/posts/[id]/analytics` | Per-post analytics |
| `/admin/tags` | Tag management |
| `/admin/categories` | Category management |
| `/admin/analytics` | Site analytics |
| `/admin/analytics/posts/[id]` | Post analytics detail |
| `/admin/import` | Import post from URL |
| `/admin/account` | Account settings (secure-auth) |
| `/admin/security` | Security (desktop and mobile) — add, list and remove login passkeys, manage 2FA and password |
| `/admin/sessions` | Active sessions |

Most admin mutations use **Server Actions** in `src/modules/*/admin-*.actions.ts`. REST admin API is limited to asset upload (below).

---

## 3. API routes (Shipped)

### Auth — `/api/auth/*`

Delegates to `secureAuth.routes.*` in `src/lib/auth/secure-auth.ts`.

| Methods | Route | Purpose |
|---------|-------|---------|
| GET, POST | `/api/auth/[...nextauth]` | NextAuth session / OAuth |
| POST | `/api/auth/register` | Registration |
| POST | `/api/auth/forgot-password` | Send reset email |
| POST | `/api/auth/reset-password` | Complete reset |
| POST | `/api/auth/verify-email/confirm` | Confirm email |
| POST | `/api/auth/verify-email/resend` | Resend verification |
| GET | `/api/auth/password-policy` | Password policy |
| GET | `/api/auth/package-health` | Package health with a generic 503 when the database is unavailable |
| GET | `/api/auth/login/challenge-status` | Login challenge polling |
| GET | `/api/auth/login/trace` | Debug trace (env-gated) |
| POST | `/api/auth/login/start` | Start login (API) |
| POST | `/api/auth/login/start-form` | Start login (form) |
| POST | `/api/auth/login/oauth-2fa-complete` | Complete OAuth MFA through Secure Auth |
| POST | `/api/auth/login/complete` | Complete login |
| POST | `/api/auth/login/verify-2fa` | Verify 2FA (API) |
| POST | `/api/auth/login/verify-2fa-form` | Verify 2FA (form) |
| POST | `/api/auth/login/verify-2fa-oauth` | Verify 2FA (OAuth) |
| POST | `/api/auth/passkey/login/options` | Passkey login options |
| POST | `/api/auth/passkey/login/verify` | Passkey login verify |

### Account — `/api/account/*`

| Methods | Route | Purpose |
|---------|-------|---------|
| GET, DELETE | `/api/account` | Read / delete account |
| GET | `/api/account/auth-status` | Client auth state |
| POST | `/api/account/change-password` | Change password |
| GET | `/api/account/passkeys` | List passkeys |
| POST | `/api/account/passkeys/register` | Register passkey |
| DELETE | `/api/account/passkeys/[id]` | Remove passkey |
| GET | `/api/account/2fa/status` | 2FA status |
| POST | `/api/account/2fa/setup/start` | Start 2FA setup |
| POST | `/api/account/2fa/setup/verify` | Verify 2FA setup |
| POST | `/api/account/2fa/disable` | Disable 2FA |
| POST | `/api/account/2fa/backup-codes/regenerate` | Regenerate backup codes |
| GET | `/api/account/sessions` | List sessions |
| POST | `/api/account/sessions/ping` | Session keepalive |
| POST | `/api/account/sessions/revoke-current` | Revoke current |
| POST | `/api/account/sessions/revoke-others` | Revoke others |
| POST | `/api/account/sessions/revoke-all` | Revoke all |
| DELETE | `/api/account/sessions/[id]` | Revoke by ID |

### Admin — `/api/admin/*`

| Method | Route | Purpose |
|--------|-------|---------|
| POST | `/api/admin/posts/[id]/assets` | Upload post asset (admin session) |

### Analytics — `/api/analytics/*`

| Method | Route | Purpose |
|--------|-------|---------|
| POST | `/api/analytics/post-view` | Track post view (rate-limited) |

### Assets — `/api/assets/*`

| Method | Route | Purpose |
|--------|-------|---------|
| GET | `/api/assets/[...path]` | Serve local uploads only (`UPLOAD_PROVIDER=local`) |

### Cron — `/api/cron/*`

The [hosted Showcase](showcase-vercel.md) delegates account delivery to Outpost Server. The retired `GET /api/cron/outpost` returns a static 404 without a database lookup. Scheduled publishing remains planned.

---

## 4. Static / special routes (Shipped)

The sitemap lists indexable public URLs and uses modification dates for
articles. Public search remains available with a noindex directive. The
robots file also advises crawlers to skip authentication and account APIs.

| URL | Implementation | Notes |
|-----|----------------|-------|
| `/rss.xml` | `src/app/rss.xml/route.ts` | Published posts, configured language and feed self link; shared public order |
| `/sitemap.xml` | `src/app/sitemap.ts` | Published URLs |
| `/robots.txt` | `src/app/robots.txt/route.ts` | Disallows `/admin`, `/api/admin` |
| `/llms.txt` | `src/app/llms.txt/route.ts` | Concise published-content map with configured author and available feeds |
| `/llms-full.txt` | `src/app/llms-full.txt/route.ts` | Full AI-readable public content export |
| `/opengraph-image` | `src/app/opengraph-image.tsx` | Generic fallback social preview image |

`/llms.txt` and `/llms-full.txt` are optional discovery aids for LLM/browser-agent workflows; Google Search does not require or specially use them.

---

## 5. CLI scripts (Shipped)

| npm script | Purpose |
|------------|---------|
| `import:github-pages` | Import legacy Markdown / Jekyll content |
| `inspect:posts` | Inspect recent posts and assets in DB |
| `content:validate` | Validate published content health, taxonomy references, assets, redirects, and internal links |
| `db:generate` | Generate Drizzle migrations |
| `db:migrate` | Apply migrations |
| `db:studio` | Drizzle Studio |

Dev/CI scripts: `dev`, `build`, `start`, `lint`, `typecheck`, `test`, `validate`, `audit*`.

---

## 6. Integrations (Shipped)

| Integration | Role |
|-------------|------|
| `@tgoliveira/secure-auth` | Auth, sessions, 2FA, passkeys, account APIs, middleware |
| PostgreSQL + Drizzle | Blog + auth data |
| Google Analytics 4 / Google tag | Optional public-only analytics via `GOOGLE_ANALYTICS_MEASUREMENT_ID` or `blog_settings.googleAnalyticsMeasurementId` |
| Vercel Blob | Optional production uploads (`UPLOAD_PROVIDER=vercel-blob`) |
| Resend | Optional transactional email (`EMAIL_PROVIDER=resend`) |
| Local filesystem | Dev uploads (`UPLOAD_PROVIDER=local`) |

---

## 7. Cron / scheduled jobs

| Item | Status |
|------|--------|
| `/api/cron/publish-scheduled` | **Planned** — auto-publish scheduled posts |
| Hosted account delivery | **Shipped** — central Outpost Server with no local cron |
| Scheduled posts UI + schema | **Shipped** — manual publish until cron exists |
| `CRON_SECRET` env | Documented; no runtime consumer yet |

---

## 8. Release & CI (Shipped)

| Item | Location |
|------|----------|
| Version source | `VERSION` |
| Changelog | `CHANGELOG.md` |
| CI validate | `.github/workflows/ci.yml` |
| Manual release | `.github/workflows/release.yml` |

## Optional Outpost email worker

Outside the hosted Showcase, the `outpost` email provider queues mail in PostgreSQL for `npm run outpost:tick`. See [environment setup](ENVIRONMENT_VARIABLES.md#optional-outpost-email-queue).

## GA4 article discovery events

See [Analytics events](analytics-events.md) for public article card and
previous/next navigation click events and their privacy boundaries.

## PostForge Publisher MCP

New API keys default to 30 days. Administrators can choose 1–365 days or **Never expires** and revoke either type at any time.

Public reference `/mcp/postforge-publisher`. Machine clients use `POST /api/mcp`. Administrators use `/admin/article-mcp`, `/admin/article-mcp/[id]` and the session-protected `/api/admin/article-mcp/keys` endpoint. See the [operator guide and tool reference](article-mcp.md).

## Responsive article images

REQUIRE_OPTIMIZED_IMAGES, RESPONSIVE_MEDIA_ENABLED and READER_CACHE_ENABLED default to true. See [automatic optimization, publication checks, public delivery and rollback](image-delivery.md) and [transfer reporting](media-report.md).

Node.js 26.x LTS runs project scripts, builds and functions. The dynamic sitemap includes posts published since the last build for image discovery.

The first managed cover on a stacked listing receives one high-priority responsive preload. Blog settings are reused within a server render and fetched in parallel with the listing. See [image delivery](image-delivery.md).

The optional /blog-cover-worker.js service worker uses scope /blog to overlap a single same-origin image revalidation with a repeat navigation to the public blog index. See [image delivery](image-delivery.md).

## Account email routing

The [central mail adapter](central-mail.md) supports a production-only administrator canary and a full Outpost Server profile. The provider is selected before submission and cannot fall back after a central failure.

Hosted Vercel production builds using central account mail omit the embedded email routes and use account token digests for delivery checks.

## Optional guarded reader

[Private listing projections and coordinated publishing](reader-catalog.md) are available to independent installations. Original article images require an active published reference or administrator access.
