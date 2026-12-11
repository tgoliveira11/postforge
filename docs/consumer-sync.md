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
