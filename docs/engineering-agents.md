# Engineering agents

PostForge includes equivalent Codex and Cursor agent definitions. Keep
their scope and instructions aligned when updating a role.

| Agent | Responsibility |
| --- | --- |
| `public-web` | Reader journeys, accessibility, public navigation and discovery |
| `editorial-platform` | Writing, editing, taxonomy and publishing workflows |
| `integrations` | Auth, email, storage and database integrations |
| `security-reviewer` | Auth boundaries, privacy and security review |
| `quality-engineer` | Independent validation and regression checks |
| `technical-reviewer` | Correctness, maintenance and downstream compatibility |

The coordinator selects the relevant implementation roles and assigns
non-overlapping ownership. It sends reviewers the diff and acceptance
criteria after implementation. Reviewers report findings and evidence.
The coordinator reconciles changes and runs `npm run validate` with a
disposable database before opening a PR. Run the same scoped workflow
directly when the client cannot invoke subagents.

Keep reusable behavior configurable and compatible with existing consumers.
Treat consumer content, branding, production settings, and environment
variables as consumer-owned. Use fixtures and a local database for agent
checks. PRs, merges, releases and deployments follow the authorization
rules in AGENTS.md.

## Local cleanup after merge

From the primary checkout, run `node scripts/cleanup-merged-worktrees.mjs --apply`
after every authorized merge and main synchronization. Run the command without
`--apply` to preview. It matches the checked-out commit and branch to a
same-repository PR merged into main. It skips the primary checkout,
locked worktrees, and worktrees with changes or unrecognized ignored files.
It retains branch references. Revisit skipped worktrees once local work
or configuration is safely preserved. GitHub's remote cleanup does not
remove local worktrees.

## PostForge Publisher MCP

Use the [article authoring skill](../.agents/skills/postforge-article/SKILL.md) for client tasks. The existing platform and integration roles cover editor and transport changes. Use independent security and quality review for changes to scopes, approval, storage or visibility. No additional permanent agent role is needed. See the [operator guide and tool reference](article-mcp.md).
