# Environment variables

Reference for PostForge configuration. Copy `.env.example` to `.env.local` for local development.

**Never commit `.env.local` or real secrets.**

---

## Quick reference — required for local dev

| Variable | Example | Required |
|----------|---------|----------|
| `DATABASE_URL` | `postgres://postforge:postforge@localhost:5432/postforge` | Yes |
| `APP_BASE_URL` | `http://localhost:3000` | Yes |
| `NEXTAUTH_URL` | `http://localhost:3000` | Yes (auth) |
| `NEXTAUTH_SECRET` | long random string | Yes (auth) |
| `ADMIN_EMAIL` | `you@example.com` | Yes (admin) |

---

## App

| Variable | Purpose | Default | Notes |
|----------|---------|---------|-------|
| `APP_BASE_URL` | Canonical public URL | `http://localhost:3000` | Used for SEO, RSS, links |
| `APP_NAME` | Site / blog title fallback | `PostForge` | Overridden by `blog_settings` when set |
| `APP_SLUG` | Internal app slug | `postforge` | Rarely changed |
| `NODE_ENV` | Node environment | `development` | Set by host in production |

---

## Database

| Variable | Purpose | Default | Notes |
|----------|---------|---------|-------|
| `DATABASE_URL` | PostgreSQL connection string | — | **Required** |
| `DATABASE_POOL_MAX` | Max connections per process | `2` dev / `5` prod | Lower if you see “too many clients” |

---

## Auth (secure-auth / NextAuth)

| Variable | Purpose | Default | Notes |
|----------|---------|---------|-------|
| `NEXTAUTH_URL` | Auth callback base URL | — | Match `APP_BASE_URL` in most setups |
| `NEXTAUTH_SECRET` | Session encryption secret | — | **Required** in production |
| `AUTH_AFTER_LOGIN_PATH` | Post-login redirect | `/admin` | |
| `AUTH_AFTER_LOGOUT_PATH` | Post-logout redirect | `/signed-out` | |
| `AUTH_REDIRECT_AUTHENTICATED_FROM_GUEST_PAGES` | Redirect signed-in users away from `/login`, `/register`, `/forgot-password` | `true` | Client + middleware (secure-auth ≥ 0.1.20) |
| `AUTH_AUTHENTICATED_REDIRECT_PATH` | Target when redirecting from guest auth pages | same as `AUTH_AFTER_LOGIN_PATH` | Usually `/admin` in PostForge |

> **Note:** Some docs refer to `AUTH_SECRET` generically. In this project the actual variable is **`NEXTAUTH_SECRET`** (NextAuth convention used by `@tgoliveira/secure-auth`).

### OAuth — Google

| Variable | Required |
|----------|----------|
| `AUTH_GOOGLE_CLIENT_ID` | Only if enabling Google login |
| `AUTH_GOOGLE_CLIENT_SECRET` | Only if enabling Google login |

### OAuth — Apple

| Variable | Required |
|----------|----------|
| `AUTH_APPLE_CLIENT_ID` | Only if enabling Apple login |
| `AUTH_APPLE_CLIENT_SECRET` | Only if enabling Apple login |

### OAuth — Microsoft

| Variable | Required |
|----------|----------|
| `AUTH_MICROSOFT_CLIENT_ID` | Only if enabling Microsoft login |
| `AUTH_MICROSOFT_CLIENT_SECRET` | Only if enabling Microsoft login |
| `AUTH_MICROSOFT_TENANT_ID` | `common` (default) |

### Email

| Variable | Purpose | Default | Server-only | Required |
|----------|---------|---------|-------------|----------|
| `EMAIL_PROVIDER` | Email delivery backend | `console` | Yes | No (defaults to console) |
| `EMAIL_FROM` | From address for auth emails | `PostForge <noreply@localhost>` | Yes | Yes for `resend`; optional for `console` |
| `RESEND_API_KEY` | Resend API key | — | **Yes** | Only when `EMAIL_PROVIDER=resend` |
| `EMAIL_REPLY_TO` | Optional reply-to address | — | Yes | No |
| `EMAIL_VERIFICATION_SEND_ON_REGISTER` | Send verification on register | `true` | Yes | No |
| `EMAIL_VERIFICATION_REQUIRE_BEFORE_SIGN_IN` | Block login until verified | `false` | Yes | No |
| `EMAIL_VERIFICATION_REQUIRE_FOR_ACCOUNT_APIS` | Block sensitive account APIs until verified | `true` | Yes | No (secure-auth ≥ 0.1.21) |

### API security (secure-auth ≥ 0.1.21)

| Variable | Purpose | Default | Notes |
|----------|---------|---------|-------|
| `AUTH_SAME_ORIGIN_PROTECTION_ENABLED` | Reject cross-origin mutating account/auth API calls | `true` | Uses `APP_BASE_URL` and `WEBAUTHN_ORIGIN` |
| `AUTH_ALLOWED_ORIGINS` | Extra allowed origins (comma-separated) | — | Optional preview/staging URLs |
| `AUTH_DEBUG_EXPOSE_TRACE_ROUTE` | Expose `GET /api/auth/login/trace` | `false` | Requires `AUTH_TRACE=true` too; never in production |

**Providers:**

- `EMAIL_PROVIDER=console` — logs emails to the server console (local dev default). See [EMAIL_PROVIDERS.md](EMAIL_PROVIDERS.md).
- `EMAIL_PROVIDER=resend` — sends real email via Resend in production. Requires `RESEND_API_KEY` and `EMAIL_FROM`.

Never prefix `RESEND_API_KEY` with `NEXT_PUBLIC_`.

**Downstream example (`tgoliveira11-tech`):**

```env
EMAIL_PROVIDER=resend
RESEND_API_KEY=<from Resend>
EMAIL_FROM="Thiago Oliveira Tech <noreply@mail.tgoliveira11.tech>"
EMAIL_REPLY_TO="thiago@tgoliveira11.tech"
```

### WebAuthn / passkeys

| Variable | Purpose |
|----------|---------|
| `WEBAUTHN_RP_ID` | Relying party ID, defaults to the hostname of the configured WebAuthn origin or app URL |
| `WEBAUTHN_RP_NAME` | Display name |
| `WEBAUTHN_ORIGIN` | Must match site origin |

### Two-factor, sessions, password policy

See `.env.example` for:

- `TWO_FACTOR_SECRET_ENCRYPTION_KEY`
- `AUTH_SESSION_*`
- `AUTH_PASSWORD_*`
- `AUTH_RATE_LIMIT_STORE` — defaults to `postgres` when Secure Auth runs in production, and `memory` otherwise. `AUTH_SERVER_ENVIRONMENT` overrides `NODE_ENV` for that selection
- `AUTH_TRUST_FORWARDED_HEADERS` — set `true` behind reverse proxies (Vercel, nginx) for accurate rate limiting
- `AUTH_MAGIC_LINK_ENABLED`, `AUTH_SECURITY_NOTIFICATIONS_ENABLED`, `AUTH_PASSWORD_HIBP_ENABLED` — v0.2 opt-in features
- `AUTH_ADMIN_ENABLED`, `AUTH_INVITES_ENABLED`, `AUTH_API_KEYS_ENABLED`, etc. — v0.3 opt-in features (see `.env.example`)
- `AUTH_COOKIE_SECURE` — set `true` in HTTPS production
- `AUTH_TRACE` — debug only
- `AUTH_DEBUG_EXPOSE_TRACE_ROUTE` — never enable in production (requires `AUTH_TRACE=true`)

---

## PostForge blog / admin

| Variable | Purpose | Default | Notes |
|----------|---------|---------|-------|
| `ADMIN_EMAIL` | Email allowed to use `/admin` | — | **Required**; case-insensitive match |
| `CRON_SECRET` | Protects scheduled publish cron endpoints | — | **Required** in production if cron is used |
| `PUBLIC_POSTS_PAGE_SIZE` | Posts per page on `/blog` | `5` | Positive integer, max `50`; invalid values fall back to `5` |
| `HOME_RECENT_POSTS_LIMIT` | Recent posts shown on home (below featured) | `12` | Positive integer, max `48`; invalid values fall back to `12` |
| `HOME_POPULAR_CATEGORIES_LIMIT` | Top categories on home “Explore by category” | `6` | Positive integer, max `24`; invalid values fall back to `6` |

### Public appearance

| Variable | Purpose | Default | Server-only | Notes |
|----------|---------|---------|-------------|-------|
| `POSTFORGE_SHOWCASE_DEPLOYMENT` | [Hosted Showcase operations](showcase-vercel.md) | unset | No | Only `1` enables the registration restriction, central-only Outpost delivery, legacy media and redirects. Independent of theme selection. |
| `POSTFORGE_THEME` | [Public layout and views](themes.md) | `default` | No (safe to document) | Bundled names are `default` and `showcase` (case-sensitive). Blank or unknown names use `default`. |
| `PUBLIC_SITE_THEME` | Force public site theme | unset | No (safe to document) | `light` or `dark` hides the public theme toggle; empty = visitor choice |

Examples:

```env
PUBLIC_SITE_THEME=dark
PUBLIC_SITE_THEME=light
PUBLIC_SITE_THEME=
```

Applies to public pages only. Admin theme toggle remains available when forced.

---

## Uploads / storage

| Variable | Purpose | Default | Used when |
|----------|---------|---------|-----------|
| `UPLOAD_PROVIDER` | Storage backend selector | `local` | Always — `local` or `vercel-blob` |
| `UPLOAD_LOCAL_DIR` | Local upload directory | `./storage/uploads` | **`local` only** — ignored for `vercel-blob` |
| `UPLOAD_PUBLIC_BASE_URL` | Public URL prefix for assets | `/api/assets` | **`local` only** — ignored for `vercel-blob` |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob read-write token | — | Auto-set for a linked store. Private storage also requires an explicit matching store ID. |
| `UPLOAD_MAX_FILE_SIZE_BYTES` | Max upload size in bytes | `5242880` (5 MB) | Both providers |
| `UPLOAD_MAX_FILE_SIZE` | Alias for max size | — | Same as above |
| `STORAGE_MAX_UPLOAD_BYTES` | Another alias | — | Supported in code |

### Which vars apply where

| Variable | Local dev / VPS | Vercel production |
|----------|-----------------|-------------------|
| `UPLOAD_PROVIDER` | `local` | `vercel-blob` |
| `UPLOAD_LOCAL_DIR` | Required (or default) | **Not used** |
| `UPLOAD_PUBLIC_BASE_URL` | Required (or default) | **Not used** |
| `BLOB_READ_WRITE_TOKEN` | **Not used** | Legacy static credential, optional with Vercel OIDC |
| `BLOB_STORE_ID` | **Not used** | Public Blob store ID when using Vercel OIDC |
| `POSTFORGE_PRIVATE_STORE_ID` | Optional | Explicit private store ID required to use a matching linked Blob token instead of the dedicated token |
| `BLOB_PRIVATE_READ_WRITE_TOKEN` | **Not used** | Dedicated private store token for `UPLOAD_PROVIDER=vercel-blob-private` |
| `UPLOAD_MAX_FILE_SIZE_BYTES` | Optional (default 5 MB) | Optional (default 5 MB) |

### Provider rules

- `UPLOAD_PROVIDER=local` → files on disk, served via `/api/assets/[...path]`; no Blob token
- `UPLOAD_PROVIDER=vercel-blob-private` enables private writes. Register a dedicated private store token. New private links use the app route, which serves published attachments and requires an admin session for unpublished attachments. Existing public URLs remain usable.
- `UPLOAD_PROVIDER=vercel-blob` → files in Vercel Blob, public URLs from `put()`; configure `BLOB_READ_WRITE_TOKEN` or a public `BLOB_STORE_ID` with request-scoped Vercel OIDC
- Provider is selected at runtime by `storage-provider-factory.ts` from `UPLOAD_PROVIDER`
- Storage keys use shared convention: `posts/{postId}/{safeFilename}` via `buildPostAssetStorageKey()`
- **No database migration** — `assets.storageProvider`, `assets.storageKey`, `assets.publicUrl` are reused

### Example: local development

```env
UPLOAD_PROVIDER=local
UPLOAD_LOCAL_DIR=./storage/uploads
UPLOAD_PUBLIC_BASE_URL=/api/assets
UPLOAD_MAX_FILE_SIZE_BYTES=5242880
```

### Example: Vercel production

```env
UPLOAD_PROVIDER=vercel-blob
BLOB_READ_WRITE_TOKEN=<set-by-vercel-when-blob-connected>
UPLOAD_MAX_FILE_SIZE_BYTES=5242880
```

Do **not** set `UPLOAD_LOCAL_DIR` or `UPLOAD_PUBLIC_BASE_URL` for `vercel-blob` — they are ignored.

See [STORAGE_STRATEGY.md](STORAGE_STRATEGY.md) and [deployment-vercel-neon.md](deployment-vercel-neon.md).

---

## Analytics

| Mechanism | Purpose | Notes |
|-----------|---------|-------|
| `blog_settings.analyticsEnabled` | Toggle analytics integrations | DB key; default enabled |
| `ANALYTICS_ENABLED` | Env fallback for analytics integrations | Used when `blog_settings.analyticsEnabled` is not set |
| `GOOGLE_ANALYTICS_MEASUREMENT_ID` | Optional GA4 / Google tag measurement ID | Public route group only; omitted or blank disables GA4 |
| `ANALYTICS_STORE_RAW_IP` | Store raw visitor IP in `analytics_events.ip_address` | Default `false`; when false only `ip_hash` is stored |

Post view API: `POST /api/analytics/post-view` (rate-limited, published posts only).

GA4 sends public App Router page views, `/search?q=` result events, and Web Vitals when configured. It is not loaded on admin, auth, or account routes.

Captured request data includes referrer host, UTM params, coarse browser/OS, geo headers when available, device type, accept language, and a JSON `request_metadata` blob for additional fields. Enable raw IP storage only if your privacy policy covers it.

---

## Timezone

| Variable | Purpose | Notes |
|----------|---------|-------|
| `DEFAULT_TIMEZONE` | Suggested default e.g. `America/Sao_Paulo` | **Not wired in code yet** — document for future scheduling/display |

---

## Local vs production

### Local development (minimum)

```
DATABASE_URL
APP_BASE_URL
NEXTAUTH_URL
NEXTAUTH_SECRET
ADMIN_EMAIL
PUBLIC_POSTS_PAGE_SIZE=5
HOME_RECENT_POSTS_LIMIT=12
HOME_POPULAR_CATEGORIES_LIMIT=6
UPLOAD_PROVIDER=local
UPLOAD_LOCAL_DIR=./storage/uploads
UPLOAD_PUBLIC_BASE_URL=/api/assets
```

OAuth, `CRON_SECRET`, and `BLOB_READ_WRITE_TOKEN` can stay empty for basic local blogging.

Email defaults to the console provider:

```env
EMAIL_PROVIDER=console
EMAIL_FROM="PostForge <noreply@localhost>"
```

### Production on Vercel (additional)

- Strong `NEXTAUTH_SECRET` and `CRON_SECRET`
- `APP_BASE_URL` / `NEXTAUTH_URL` set to your HTTPS domain
- `AUTH_COOKIE_SECURE=true` (HTTPS)
- Managed PostgreSQL `DATABASE_URL`
- `UPLOAD_PROVIDER=vercel-blob` + `BLOB_READ_WRITE_TOKEN` (from connected Blob store)
- **Do not** rely on `UPLOAD_LOCAL_DIR` on serverless — see [STORAGE_STRATEGY.md](STORAGE_STRATEGY.md)
- OAuth secrets if using social login
- Transactional email via Resend — see [EMAIL_PROVIDERS.md](EMAIL_PROVIDERS.md)

### Production on VPS (alternative)

- `UPLOAD_PROVIDER=local` with persistent `UPLOAD_LOCAL_DIR` on mounted disk
- No `BLOB_READ_WRITE_TOKEN` required

---

## Related documentation

- [.env.example](../.env.example) — copy-paste template
- [EMAIL_PROVIDERS.md](EMAIL_PROVIDERS.md) — console vs Resend setup
- [CREATE_A_BLOG.md](CREATE_A_BLOG.md) — setup walkthrough
- [DEPLOYMENT.md](DEPLOYMENT.md) — production checklist


## Optional Outpost email queue

Independent installations only. The [hosted Showcase](showcase-vercel.md) requires Outpost Server.

Set `EMAIL_PROVIDER=outpost` after applying the Outpost email migration.
Keep `RESEND_API_KEY` and `EMAIL_FROM` configured. Outpost does not apply
`EMAIL_REPLY_TO`; keep `EMAIL_PROVIDER=resend` if you require a custom reply-to.

Configure independent secrets in both the app and worker
`OUTPOST_RECIPIENT_HMAC_KEY` (at least 32 characters) and
`OUTPOST_ENCRYPTION_KEY` (32 random bytes encoded as 64 hexadecimal
characters). Keep the same keys across restarts and instances. Plan key
rotation before replacing them so pending messages remain readable and
recipient-based suppression remains consistent.

Schedule `npm run outpost:tick` on a trusted worker, typically once per
minute. The command processes one send batch and one retention pass. Run it
in the same environment as the app, using the same database. The worker
needs access to the project dependencies, including `tsx`. Scheduling and
delivery failures should be monitored. An accepted enqueue is asynchronous
and does not guarantee delivery. The email subject remains visible in the
outbox. Outpost agent actions, webhooks, and admin endpoints are outside
this integration.

## PostForge Publisher MCP

Both `ARTICLE_MCP_ENABLED` and `AUTH_API_KEYS_ENABLED` must be `true` to enable machine access. Keep `ARTICLE_MCP_REQUIRE_APPROVAL=true` (default). Only literal `false` permits direct publication with the additional `articles:publish` scope. Set `APP_BASE_URL` to the canonical HTTPS origin. Use `ARTICLE_MCP_TEST_DATABASE_URL` only with a disposable migrated loopback database ending in `_test`. See the [operator guide and tool reference](article-mcp.md).

## Responsive article images

REQUIRE_OPTIMIZED_IMAGES, RESPONSIVE_MEDIA_ENABLED and READER_CACHE_ENABLED default to true. See [automatic optimization, publication checks, public delivery and rollback](image-delivery.md) and [transfer reporting](media-report.md).

## Blog cover revalidation

`NEXT_PUBLIC_BLOG_COVER_REVISITS` defaults to true at build time. Set it to false to disable the scoped worker. See [image delivery](image-delivery.md) for rollback and browser support.

## Optional reader catalog

See [installation and rollback](reader-catalog.md) before enabling any flag.
READER_CATALOG coordinates writes. READER_CATALOG_READS enables projections.
READER_CATALOG_RETRY optionally retries a transient primary private GET once within its original 1500 ms budget. Defaults to false.
READER_CATALOG_METRICS enables diagnostics. All default to false.
READER_CATALOG_STORE, READER_CATALOG_NAMESPACE and READER_CATALOG_ORIGIN identify a dedicated private object.
READER_CATALOG_TOKEN and READER_WRITER_URL are server-only secrets.

## Optional public reader extensions

All six flags default to false. Set them server-side only. See the
[reader rollout and rollback procedure](reader-catalog.md) for dependencies.

| Flag | Effect when true |
|---|---|
| READER_PREPARE_ON_WRITE | Prepare private route, article and media projections on coordinated writes. Requires the catalog. See [reader contract](reader-catalog.md#pf-reader-v1). |
| READER_ARTICLES | Reuse eligible article Markdown, navigation and image dimensions |
| READER_DISCOVERY | Read catalog-backed sitemap, RSS and llms output. Full text also needs READER_ARTICLES |
| READER_INLINE_MEDIA | Check inline and social media against the current private generation |
| READER_REDIRECT_INDEX | Skip absent paths only after installing the optional redirects guard |
| READER_REJECT_PROBES | Reserve root .env variants, .git, wp-admin and wp-includes for GET and HEAD |
| ANALYTICS_SKIP_CRAWLERS | Discard known self-declared crawler impressions before SQL |
