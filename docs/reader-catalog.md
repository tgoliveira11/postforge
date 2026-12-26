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

The [reader flags](ENVIRONMENT_VARIABLES.md#optional-public-reader-extensions)
are independent switches. The first five require coordinated writers, a valid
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
   Without PF-reader-v1 preparation, matches require a live target lookup. Check both new and removed
   paths on two instances. Never disable triggers while readers can use an index.
4. To roll back, turn off the index, drain all workers, run operator fence,
   retire the dedicated redirect companion and apply unguard-redirects.sql
   through the same owner service. Refresh before restarting. For a full
   uninstall follow the rollback above and retire all companions including reader-routes.

### Consumer compatibility

The built-in themes use public article fields and card projections.
Custom themes should type their props from ThemeProps. Article neighbors
guarantee title and slug. Related posts and empty search guarantee public
cards. Avoid relying on internal post fields in these positions even when
the current deployment uses SQL. Keep auth, analytics writes, email, jobs
and unrelated workloads out of the reader optimization. Never grant the
installer access to a shared application schema.

## PF-reader-v1

Compatible with primary schema 1. Import `lookupPublished(slug)` from
`src/modules/public/reader-contract.ts`. A hit provides a public card.
An absent slug must still go through the redirect resolver. Fallback
requires the original published-only SQL query. Never infer absence from
an unavailable companion. Do not cache any result beyond this request.

Use one namespace, database content scope and dedicated private store per
site and language. This implementation has no cross-tenant or language
filter. Never point it at a shared dataset. A consumer with a separate
publisher or read-only views must retain its authoritative path until every
mutation participates in the same fence. A stale primary restored under the
same namespace cannot be detected by digest alone. Disable reads before
restore, rotate the namespace and rebuild. Never enable this on storage
without verified strong conditional writes and fresh origin reads.

Set `READER_PREPARE_ON_WRITE=true` on coordinated writers and readers after
the normal catalog installation. Enable each desired projection separately.
Run one coordinated refresh before the first read. No polling is needed.
The writer prepares enabled article and media companions after promoting
the primary and writes a private `reader-routes/<namespace>.json` containing
only topic slug hashes and, under the optional redirect fence, source hashes
and simple internal destinations. There is a limit of 10,000 rows per index.
Existing empty topics and complex redirect targets require SQL. Stale,
missing or damaged companions retain the existing live lookup or guarded
rebuild behavior. During preparation a racing reader can still pay that cost.
Account for extra write latency, private object traffic and writer-side SQL.

Disable preparation and drain old readers before retiring the routes object.
Keep all guards installed. To bypass the primary too, disable catalog reads
and follow the rollback above. No schema or role changes are introduced.
See the [isolated benchmark](reader-audit-v1.md).

## PF-retry-v1 laboratory contract

With READER_CATALOG_RETRY=true the dedicated token authenticates a direct GET to the bound private primary URL with cache=0, no-store and redirects disabled. Only HTTP 408/502/503/504 without Retry-After or selected connection failures before headers permit one extra request. A 20 ms pause and both requests share 1500 ms. Explicit caller cancellation propagates. Reads queued before dispatch can share work. Later requests check the origin again.

The existing namespace and publication checks apply to the returned generation. An unavailable or invalid catalog falls back to the authoritative reader. No stale result is retained. Keep one namespace per site and language. Companion objects, writer operations and analytics are unchanged. Unset the flag to restore SDK reads without a data migration.

Run node_modules/.bin/vitest run src/modules/public/catalog-read.test.ts for the synthetic contract. In integration tests intercept both global fetch and the SDK's undici dispatcher and block external traffic.

## Optional independent settings adapter

PostForge embeds public settings in the primary. No extra request is required.
For consumers with an independently published settings object, readSettings(target, validateRevision, signal)
requires READER_EDITORIAL_SETTINGS=true in addition to the reader and retry flags.
It derives the settings path from the verified primary binding, limits the body to 64 KiB
and shares an 800 ms deadline across both attempts. Supply the consumer's strict ready
revision parser, including namespace, revision ID, allowed fields and integrity checks.
Never equate independent revision IDs to the article generation. Use authoritative
settings on failure and propagate caller cancellation. Discovery handlers share
one primary outcome per response, including when it fails.
