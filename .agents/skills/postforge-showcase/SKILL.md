---
name: postforge-showcase
description: Maintain the official English PostForge Showcase theme, its local demo edition and its Vercel deployment checks.
---

Read docs/showcase.md, docs/themes.md and docs/showcase-vercel.md. Confirm claims
against VERSION and the current routes. Keep public copy in English. Distinguish
template capabilities from optional integrations and hosted-only settings.

Work in src/themes/showcase. Preserve the default theme, the print-inspired
ivory, black and orange palette, local fonts and keyboard access. Check contrast
and layouts at 360 and 1440 pixels. Test Markdown preview and reset, the archive,
search, article covers, canonical URLs, redirects and RSS. Check event names
against docs/analytics-events.md and keep private routes free of tracking.

Follow examples/showcase/README.md for disposable local data. Use demo:seed
to exercise Publisher MCP and demo:restore to reproduce the snapshot. Preserve
the four original covers and variants. Keep credentials and private data out
of fixtures. Never use these commands for a hosted site. For real editorial
work follow the postforge-article skill and require human review.

Run npm run validate. Check the Vercel project and main commit before verifying
an authorized deployment. Confirm invite-only registration, Outpost verification,
protected admin and MCP endpoints, central-only delivery, no mail cron,
a static 404 at the retired worker URL and the custom domain. Keep production
secrets and databases separate from previews and local tests.
