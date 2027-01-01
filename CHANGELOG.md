# Changelog

All notable changes to PostForge are documented here.

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

- Disable implicit Google Analytics page views before tag initialization so public navigation emits a single sanitized view.

## [0.7.1] - 2026-12-31

- Fix the empty Canonical URL field in the post editor with a live preview of the effective URL ([#71](https://github.com/tgoliveira11/postforge/pull/71)). The preview follows the article slug and uses the configured site origin from the existing post read.
- Preserve custom canonical URLs across edits. Clear the override to return to automatic URLs without storing the current slug. The preview shares the public SEO resolver and adds no requests while typing.
- Consumers with a custom editor should keep their trusted origin and autosave integration. No database migration or article backfill is required. Review the attached `postforge-changes.json` against v0.7.0 before syncing.

## [0.7.0] - 2026-12-31

- Raise the js-yaml minimum to 4.3.3 and update vulnerable glob and HTML traversal dependencies. Include `packages/domutils-compat` with the npm manifests when assembling consumers.
- Keep article zoom available under a keyboard skip target. Add a skip link in the default layout, granular prefetch controls, optional search navigation and parallel text search, request-scoped taxonomy reads and on-demand media parsing. Existing Showcase idle restrictions remain in force.
- Attach a versioned `postforge-changes.json` inventory by surface to each release. See the [consumer guide](https://github.com/tgoliveira11/postforge/blob/v0.7.0/docs/consumer-sync.md) for verification, opt-in settings and rollout. No automatic merge or expansion of the sync allowlist.

## [0.6.0] - 2026-12-31

- Enlarge unlinked article images in public posts and authenticated previews. Tap or use the keyboard, pinch to zoom, drag to pan and press Escape to return to the same reading position. The viewer reuses the loaded image. Higher resolution is requested only on demand from an existing public variant. Media authorization, private caching, ETags and withdrawal checks remain in place.
- Administrators can request human review for a saved MCP draft from Posts or the editor. Pending articles open the existing review. Requesting review neither duplicates nor publishes the draft. Approval remains a separate action with permission, active key and revision checks.
- Consumers should pin [v0.6.0](https://github.com/tgoliveira11/postforge/tree/v0.6.0), follow the [image viewer guide](https://github.com/tgoliveira11/postforge/blob/v0.6.0/docs/article-image-viewer.md) for custom layouts and sync the [MCP workflow](https://github.com/tgoliveira11/postforge/blob/v0.6.0/docs/article-mcp.md) with its admin actions and forms. Preserve local publisher roles and catalog transactions. Test private previews, withdrawal and separate approval with synthetic data before rollout.

- Add an opt-in bounded retry for transient private reader catalog reads.

- Distinguish absent public articles from failed lookups and optionally prepare reader projections during coordinated publication.

- Expose Security in mobile admin navigation, share the login app slug with passkey settings and derive the default WebAuthn RP ID from the configured origin.

- Update Secure Auth to 0.16.3 so readers can choose a passkey after password autofill without first focusing the password field.
- Render the forbidden response for signed-in users without admin access.
- End admin sign-out on a separate page to prevent password managers from immediately signing back in.

## [0.5.1] - 2026-12-23

- Add a contextual link to independent consulting in the public showcase and README.
- Pin Secure Auth 0.16.1 and support password manager autofill across email, password and MFA screens.

- Link to the Official MCP Registry and GatherHQ from the Publisher guide and README.

## [0.5.0] - 2026-12-22

- Add optional guarded article, Markdown, sitemap, RSS and llms projections. Reuse public cards for empty search.
- Add opt-in crawler analytics filtering, root probe rejection and a coordinated redirect index with reversible SQL installation.
- Recheck the current publication generation before serving inline media and conditional responses.
- Update public theme types for projected article, navigation and search data. See docs/reader-catalog.md before upgrading custom themes.

## [0.4.0] - 2026-12-22

- Add opt-in private reader projections, coordinated editorial writes, recovery tools and SQL diagnostics.
- Restrict original article images to active published references or administrators and preserve legacy Markdown images.
- Update the Cheerio parse5 dependency to 8.1.1.

- Require central Outpost Server for the hosted Showcase. Retire the local mail schedule and worker while keeping embedded delivery available to independent installations.

## [0.3.7] - 2026-12-21

- Isolate hosted source swaps from restored dependency caches.
- Align Next.js and eslint-config-next on 16.5.3.
- Load admin link destinations on navigation to prevent speculative requests for private pages.

- Exclude embedded delivery from hosted central builds and bind account links to their Secure Auth token digest.

- Add opt-in Outpost Server delivery and an admin-only canary for account email. See [migration](docs/central-mail.md).

## [0.3.6] - 2026-12-19

### Added

- Let admins choose **Never expires** for new Publisher MCP keys. The default remains 30 days.

- Add optional local Showcase commands for Publisher MCP seeding and restoring the four original demo articles.
- Support the [official Showcase deployment](docs/showcase-vercel.md) from main with a production configuration check, invited publisher registration, protected Outpost recovery, linked private Blob storage and the original public covers. Ordinary installations keep their current deployment settings.

## [0.3.5] - 2026-12-18

### Fixed

- Give the first blog cover a paint opportunity before preparing repeat navigation. Preserve live private revalidation.

### Added

- Public pages now use a typed theme registry. The existing design remains the default. Sites can register a [custom theme](docs/themes.md) and select it with the optional `POSTFORGE_THEME` setting.

- Add the opt-in `showcase` public theme with a live Markdown workshop, local typography, published articles and [GA4 interactions](docs/analytics-events.md). The public GA4 tracker now recognizes the Publisher guide and queues early commands in the Google tag format.

## [0.3.4] - 2026-12-18

### Fixed

- Require a matching message origin as well as the exact blog window URL before accepting cover hints.

## [0.3.3] - 2026-12-18

### Fixed

- Start a live cover revalidation alongside short repeat navigations to the blog index. Preserve private cache rules and separate worker timings from local cache hits.

## [0.3.2] - 2026-12-18

### Fixed

- Register the lead blog cover preload in the document head so the browser can start it before blocking body scripts.

## [0.3.1] - 2026-12-18

### Fixed

- Avoid duplicate mobile requests for the first stacked blog cover. Start its responsive preload early and overlap independent listing queries.

## [0.3.0] - 2026-12-18

### Added

- Generate private responsive WebP images for editor and MCP uploads. Verify and repair images before publication by default.
- Revalidate public images with ETags after checking visibility. Add a resumable backfill, aggregate analytics and Vercel transfer reporting.

### Changed

- Reuse short-lived public presentation metadata and avoid redundant editor refreshes on autosave.
- Standardize builds, project workflows and server runtimes on Node.js 26.x LTS.

### Security

- Keep theme configuration in data attributes outside executable code. Grant read-only repository access only to the CI validation job.

## [0.2.0] - 2026-12-18

### Added

- Add PostForge Publisher MCP with Markdown authoring, private image uploads, taxonomy, revision history, admin review, scheduling and a public tool reference.

### Security

- Require scoped Secure Auth machine keys and default to human approval. Apply migrations 0009 through 0011 before enabling the endpoint.


### Changed

- Update Secure Auth to the official npm release 0.13.2.

## [0.1.7] - 2026-12-11

### Security

- Adopt the patched Secure Auth npm package and add its required database structures.

- Keep database diagnostics out of the public Secure Auth package health response.

## [0.1.6] - 2026-12-11

### Changed

- Paginate public search, tag and category results and normalize out-of-range pages.
- Show public navigation in a keyboard-accessible disclosure on narrow screens.

### Added

- Measure article entries, reading depth, and completion when GA4 is enabled.
- Optional encrypted Outpost email queue and a standalone delivery worker.
- GA4 click events for public article cards and previous or next article links.
- Recommend published articles with matching categories or tags.
- Honor author and RSS settings in the AI discovery index and preserve Markdown boundaries.

### Fixed

- Validate content against the configured public origin and availability of feeds and attachments.
- Emit the configured RSS language and feed identity, and omit invalid dates and XML characters.

- Update audited dependencies and run the Secure Auth request guard through the Next.js Node proxy.
- Default to PostgreSQL rate limits and secure cookies when Secure Auth runs in production.
- Normalize the public origin and archive canonicals, preserve trustworthy sitemap dates, and fall back to the article cover for social previews.

## [0.1.5] - 2026-12-11

### Added

- Optional private Vercel Blob delivery for attachments with a dedicated store credential.

### Changed

- Use indexed cursor lookups for previous and next published posts without loading the complete archive.

## [0.1.4] - 2026-12-11

### Added

- Optional request-scoped Vercel OIDC authentication for an existing public Blob store.

### Changed

- Normalize repeated public pagination parameters and keep query filters in page links.
- Apply baseline HTTP headers without assuming HTTPS for consumer domains.
- Store the referrer origin for new analytics events instead of the full URL.
- Omit URL queries, raw search terms and full external referrers from public Google Analytics events.

## [0.1.3] - 2026-12-11

### Added

- Pilot release exports for independent PostForge consumers, starting with a portable documentation path classifier.
- Optional GitHub release notifications for the pilot consumer, with a stable release manifest and exact upstream commit tracking.

## [0.1.2] - 2026-07-24

### Added

- Optional public GA4 / Google tag integration with App Router page views, public search events, and Web Vitals forwarding.
- AI-readable public discovery maps at `/llms.txt` and `/llms-full.txt`.
- Generic fallback `/opengraph-image` route for social previews.
- `npm run content:validate` for published content, taxonomy, asset, redirect, and internal-link health checks.

### Changed

- Strengthened public metadata helpers with canonical links, RSS/LLM alternates, robots/googlebot directives, Open Graph, Twitter card, article, and JSON-LD defaults.
- `npm run validate` now includes `npm run content:validate`.

### Fixed

- Public header navigation now uses stable horizontal overflow for narrow screens and keeps Search as a normal nav link.

## [0.1.1] - 2026-07-02

### Added

- Vitest coverage thresholds (90% lines, statements, functions, and branches) for `src/lib`, `src/modules`, and `scripts`.
- Database migration `0005` for `@tgoliveira/secure-auth` 0.4.x (user roles, invite codes, API keys, login attempt counters, admin config overrides).

### Changed

- Upgraded `@tgoliveira/secure-auth` from 0.1.x to **0.5.0** (via 0.4.1).
- `npm run validate` now runs `test:coverage` instead of `test` only.
- Consumer env mappings aligned with secure-auth 0.5.0: production postgres rate limiting, `AUTH_TRUST_FORWARDED_HEADERS`, v0.2/v0.3 opt-in flags, GitHub OAuth, CAPTCHA.
- `/login/2fa` passes `initialUsernameEmail` for password-manager 2FA auto-submit (0.5.0).

## [0.1.0] - 2026-06-19

Initial versioned baseline for the PostForge template repository.

### Added

- Markdown blog publishing platform (public site, admin workspace, auth via `@tgoliveira/secure-auth`).
- Shared public post ordering across `/blog`, home recent posts, previous/next navigation, and RSS.
- Manual GitHub Release versioning infrastructure (`VERSION`, `CHANGELOG.md`, release workflow).

[Unreleased]: https://github.com/tgoliveira11/postforge/compare/v0.7.1...HEAD
[0.1.0]: https://github.com/tgoliveira11/postforge/releases/tag/v0.1.0
[0.1.1]: https://github.com/tgoliveira11/postforge/releases/tag/v0.1.1
[0.1.2]: https://github.com/tgoliveira11/postforge/releases/tag/v0.1.2
[0.1.3]: https://github.com/tgoliveira11/postforge/releases/tag/v0.1.3
[0.1.4]: https://github.com/tgoliveira11/postforge/releases/tag/v0.1.4
[0.1.5]: https://github.com/tgoliveira11/postforge/releases/tag/v0.1.5
[0.1.6]: https://github.com/tgoliveira11/postforge/releases/tag/v0.1.6
[0.1.7]: https://github.com/tgoliveira11/postforge/releases/tag/v0.1.7
[0.2.0]: https://github.com/tgoliveira11/postforge/releases/tag/v0.2.0
[0.3.0]: https://github.com/tgoliveira11/postforge/releases/tag/v0.3.0
[0.3.1]: https://github.com/tgoliveira11/postforge/releases/tag/v0.3.1
[0.3.2]: https://github.com/tgoliveira11/postforge/releases/tag/v0.3.2
[0.3.3]: https://github.com/tgoliveira11/postforge/releases/tag/v0.3.3
[0.3.4]: https://github.com/tgoliveira11/postforge/releases/tag/v0.3.4
[0.3.5]: https://github.com/tgoliveira11/postforge/releases/tag/v0.3.5
[0.3.6]: https://github.com/tgoliveira11/postforge/releases/tag/v0.3.6
[0.3.7]: https://github.com/tgoliveira11/postforge/releases/tag/v0.3.7
[0.4.0]: https://github.com/tgoliveira11/postforge/releases/tag/v0.4.0
[0.5.0]: https://github.com/tgoliveira11/postforge/releases/tag/v0.5.0
[0.5.1]: https://github.com/tgoliveira11/postforge/releases/tag/v0.5.1
[0.6.0]: https://github.com/tgoliveira11/postforge/releases/tag/v0.6.0
[0.7.0]: https://github.com/tgoliveira11/postforge/releases/tag/v0.7.0
[0.7.1]: https://github.com/tgoliveira11/postforge/releases/tag/v0.7.1
