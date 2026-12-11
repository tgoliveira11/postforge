<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Agent workflow

- **Contributing:** [docs/contributing.md](docs/contributing.md) — branch-first, PRs, commits, validation.
- **Releases:** [docs/releasing.md](docs/releasing.md) — manual only; `VERSION` ⟺ `vX.Y.Z` tag ⟺ GitHub Release.
- **Product surface:** [docs/CURRENT_PRODUCT_SURFACE.md](docs/CURRENT_PRODUCT_SURFACE.md) — update when routes/endpoints change.
- **Cursor rule:** `.cursor/rules/branch-pr-release.mdc` (always applied).

Do not commit to `main`, open/merge PRs, or cut releases unless explicitly asked.

Review the [consumer sync contract](docs/consumer-sync.md) when exporting shared
files or adapting a contribution from a site.

## Engineering agents and post-merge cleanup

Use the scoped Codex or Cursor roles in [Engineering agents](docs/engineering-agents.md)
when coordinating implementation and review. Keep implementation in isolated
worktrees and use disposable services for checks. After every authorized merge
and main synchronization, run `node scripts/cleanup-merged-worktrees.mjs --apply`
from the primary checkout and report skipped worktrees.
