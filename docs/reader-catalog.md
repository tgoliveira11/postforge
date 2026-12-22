# Guarded reader catalog

Independent installations can serve home cards, blog listings, populated topics, public settings and eligible cover metadata from one private Vercel Blob object. The feature defaults to off. Optional extensions cover articles and discovery. Search with a query, missing topics, unrelated media, authentication and jobs can still use SQL. Check actual database compute time and Blob requests and transfer before deciding whether to keep it enabled.

## Requirements

Use a dedicated PostForge database and a dedicated private store per production installation. The installer grants application access across the public schema. Never use it on a shared database. Use fresh LOGIN NOINHERIT roles named postforge_runtime and postforge_writer without membership, ownership, elevated privileges or schema creation rights. Keep the migration owner offline. Both application URLs must resolve to the same writable primary. Only trusted application processes may hold the writer credentials or store token. The digest detects corruption. Anyone with store write access can forge a projection.

Use a new UUID and empty object path for each installation or restore. Never share these values with previews or clones. Require uncached origin reads and conditional overwrites. Confirm read-after-write behavior in every serving region, including withdrawal, before enabling reads. Never put a shared response cache in front of protected media.

## Activation

1. Back up the database and original configuration. Drain all web workers, schedulers, imports and MCP publishers. Complete migrations first.
2. Configure DATABASE_URL for postforge_runtime and READER_WRITER_URL for postforge_writer. Set READER_CATALOG=true, READER_CATALOG_READS=false, READER_CATALOG_STORE=private, READER_CATALOG_NAMESPACE to a fresh UUID, READER_CATALOG_ORIGIN to the HTTPS private store origin without a trailing slash and READER_CATALOG_TOKEN to its server-only read/write token.
3. Run the following from the repository root with dependencies installed. Supply the migration owner's connection through a separate psql service named postforge_owner. Keep credentials out of command arguments.

```sh
set -eu
operator() { ./node_modules/.bin/tsx scripts/reader-catalog/operator.ts "$@"; }
binding=$(operator init)
psql -X 'service=postforge_owner' -v ON_ERROR_STOP=1 -v binding="$binding" -f scripts/reader-catalog/install.sql
operator refresh
operator status
```

4. Start only coordinated writers. Verify editorial changes and compare status against expected public counts. Check raw writes are rejected. Use `operator settings blogTitle "New title"` for individual public settings. The CLI accepts only projected keys. Drain and uninstall before uncoordinated migrations or imports.
5. Enable READER_CATALOG_READS=true after verification. Optionally enable READER_CATALOG_METRICS=true for aggregate reader outcomes and request SQL counts. Monitor fallback, query volume and storage charges. Status reads the object without querying SQL. It cannot verify database parity by itself.

## Failure and rollback

An advisory lock serializes writers. Six statement triggers require a coordinated transaction. A pending object must be stored before commit. A rejected mutation preserves the previous projection. Only a matching generation and object validator can promote a rebuild. A failed promotion leaves SQL active. Check committed state before retrying anything. Repair with `operator refresh` without replaying publication. The catalog supports up to 1,000 posts and 2 MiB for both the serialized envelope and stored representation. Future-dated published rows prevent promotion until eligible. Use scheduled status for scheduled work.

Disable reads first and drain every deployment. Keep coordination active while old readers exist. Run `operator fence` and confirm the object is pending. With traffic stopped, run `psql -X 'service=postforge_owner' -v ON_ERROR_STOP=1 -f scripts/reader-catalog/remove.sql`. Restore the original database credential and disable both flags before restarting. Revoke remaining role grants and retire the dedicated roles, object and token. Never reuse a previous binding.

CI exercises installation, uncoordinated write rejection, settings, withdrawal, transaction rollback, refresh and removal on disposable PostgreSQL with a loopback fixture. Provider behavior requires separate deployment verification.

## Optional projections in 0.5

The [six reader flags](ENVIRONMENT_VARIABLES.md#optional-public-reader-extensions)
are independent switches. The first four require coordinated writers, a valid
catalog and enabled catalog reads. The last two work without Blob or schema
changes. Check existing redirects before reserving any root paths. Crawler
classification affects only the caller's own analytics impression.

Each request checks the current private catalog. The first eligible read can
build a companion under reader-articles, reader-media or reader-redirects in
the same dedicated store. Each path uses the catalog UUID and a .json suffix.
Budget for additional private origin reads, writes and transfer. Monitor
unexpected fallback. Do not expose these objects or their token to clients.
A mismatched generation, invalid object or failed conditional write returns
the affected operation to SQL. If an invalid companion persists, drain readers,
remove only that companion in the dedicated store and allow a rebuild.

With catalog reads enabled, empty search uses the first six public cards.
Nonempty search remains live. With coordinated writes enabled, RSS and llms
responses use no-store to avoid caching withdrawn content. Purge earlier
shared responses when switching. Article metadata and Markdown must match
the published revision. Rendered HTML parity is checked when a cached HTML
digest exists. Media authorization precedes conditional delivery, including
304 responses. The limits are 1,000 articles, 5,000 assets, 10,000 redirect
sources and 2 MiB per object. Run offline, multi-process and withdrawal
checks against your own storage before relying on savings.

### Optional redirect fence

1. Deploy the new writer code everywhere with the index off. Stop all writers,
   readers and imports. Check role grants against the standard installation.
2. Run operator fence. As the migration owner run
   `psql -X 'service=postforge_owner' -v ON_ERROR_STOP=1 -f scripts/reader-catalog/guard-redirects.sql`.
   The seventh statement trigger coordinates redirect mutations even while
   index reads are off. Verify a raw write fails and coordinated changes work.
3. Run operator refresh, verify status, then enable READER_REDIRECT_INDEX.
   A match still requires a live target lookup. Check both new and removed
   paths on two instances. Never disable triggers while readers can use an index.
4. To roll back, turn off the index, drain all workers, run operator fence,
   retire the dedicated redirect companion and apply unguard-redirects.sql
   through the same owner service. Refresh before restarting. For a full
   uninstall follow the rollback above and retire all three companions.

### Consumer compatibility

The built-in themes use public article fields and card projections.
Custom themes should type their props from ThemeProps. Article neighbors
guarantee title and slug. Related posts and empty search guarantee public
cards. Avoid relying on internal post fields in these positions even when
the current deployment uses SQL. Keep auth, analytics writes, email, jobs
and unrelated workloads out of the reader optimization. Never grant the
installer access to a shared application schema.
