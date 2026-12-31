# PostForge consumer synchronization pilot

PostForge releases may export a small, explicitly reviewed set of files in
`postforge-sync.json`. Independent sites keep their own repository, version,
runtime configuration, branding and release process. The first export is a
pure documentation path classifier. Callers choose their own paths and what
to do with the result. The pilot does not change any site's build behavior.

## Contributions from sites

Classify each site change as local, a candidate for PostForge, or already
covered. For a candidate, start a separate branch from PostForge's `main`.
Extract the portable behavior and tests, link the source change in the PR,
and review the exported diff before publishing it. For private sources,
keep private links and context in the consumer unless explicitly cleared for
publication. Never merge a site branch into PostForge.

The initial classifier comes from the
[site's Vercel build rule](https://github.com/tgoliveira11/tgoliveira11-tech/pull/38).
Its Vercel integration, allowlist, and build policy stay in the site.

## Releases and consumers

The consumer fetches an exact published release tag and checks its commit
against the consumer's recorded PostForge SHA. It applies changes only to
paths listed in both the release manifest and the consumer's allowlist. If
a declared path is not accepted, or applying an update conflicts, the sync
stops for review. Changes outside the export manifest remain outside this
pilot, including schema migrations. The pilot cannot ship an export that
depends on untracked companion files. Include any portable dependencies in
the manifest and update the consumer policy through a reviewed PR.

Publish and upgrade through the existing release process. The pilot does not
publish a release, create a token, deploy, or authorize automatic merges.
The consumer updates a single PR and records the new upstream commit in
the same diff as the imported files.

Once configured, the release workflow dispatches `postforge-release` to the
pilot consumer. Set `POSTFORGE_NOTIFY_APP_ID` and
`POSTFORGE_NOTIFY_APP_PRIVATE_KEY` in PostForge for an App installed on the
consumer with Contents write permission. The token is scoped to the named
consumer. With no notifier configured, the consumer's daily release polling
still discovers the update. No credential or repository settings are changed
by this PR.

The notifier also creates an idempotent `postforge-release/vX.Y.Z` tag in
the consumer as a fallback delivery signal. It points to the consumer's
current default branch commit and is separate from both repositories'
product release tags. It uses the existing Contents permission. The
consumer processes both signals through the same serialized sync job.

## Release inventory (v0.7.0 and later)

The manual Release workflow compares the release commit against the previous
first-parent stable tag. It checks the result against the committed tree before
tagging, attaches `postforge-changes.json` to the GitHub Release, then notifies
the pilot as usual. Recovery checks an existing asset byte for byte. This is a
review aid across all surfaces, separate from the narrow sync allowlist.

Schema 1 includes `schemaVersion`, `version` without v, full upstream `commit`,
`baseTag`, `baseCommit` and a sorted `changes` array. Entries include a relative
`path`, primary `surface`, `status` (A/M/D), Git `mode` and lowercase `sha256`
of the new blob. Deletions have null mode and digest. Renames appear as deletion
and addition. Labels are hints. Review all paths, including other and tests.

### Offline consumer check

Download only the JSON from the selected release. Match its version and commit
to the expected version and peeled tag SHA. Verify the asset digest against
GitHub's release metadata. Never execute scripts from an incoming release.
Pin a reviewed local copy of scripts/check-consumer.mjs in the consumer, or
implement the same comparison in its trusted CI. From the consumer checkout run

```sh
node scripts/check-consumer.mjs /tmp/postforge-changes.json .
```

This reads committed Git blobs at local HEAD. It does not read untracked files,
contact services or change the checkout. Exit 0 means identical changed files,
2 means review needed, 1 means the check failed. Publish the JSON report in
the existing sync job, including differences outside the allowlist. For sites
assembled under a different prefix, map paths explicitly in trusted consumer
code. Compare each intermediate release if the base commit differs from your
pin. For a first import, check the entire tree. Equality of the delta alone
does not establish compatibility. Retain site-specific auth, branding, catalog
fences, writer roles and storage. Govern upgrades through review and site CI.

### Adopting 0.7.0

- Include packages/domutils-compat along with both npm manifests before npm ci
  on Node 26. Cheerio Select 2 uses isTag from the old DomUtils API. The local
  adapter re-exports that predicate from domhandler and delegates traversal to
  domutils 4.1.2. Check HTML import, media and feed rendering after assembly.
- PublicLink honors READER_LINK_PREFETCH=off for all wrapped links. To keep
  primary prefetch, leave it unset and use READER_TOPIC_PREFETCH=off for tags
  and categories or READER_SECONDARY_PREFETCH=off for back links, section
  actions, footer and neighbor links. The Showcase idle policy still wins.
  Pass server policy into client navigation. Keep custom interactive ancestors
  excluded from the image viewer. A main element with tabIndex -1 can receive
  skip-link focus without disabling zoom.
- READER_SEARCH_NAVIGATION=true enables progressive navigation for the standard
  search form only, without prefetch. READER_PARALLEL_SEARCH=true overlaps
  settings with explicit text search, which can still query SQL. Empty search
  keeps the catalog path. READER_REQUEST_TAXONOMY=true deduplicates public
  taxonomy fallback within one React render. No shared cache or writer changes.
  Leave flags unset to retain defaults. Roll back code and manifests together.
