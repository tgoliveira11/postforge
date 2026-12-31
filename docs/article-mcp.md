# PostForge Publisher MCP

The public guide at `/mcp/postforge-publisher` is available even when the publishing endpoint is disabled. Access to this documentation grants no permissions.

Find PostForge Publisher in the [Official MCP Registry](https://registry.modelcontextprotocol.io/?q=io.github.tgoliveira11%2Fpostforge) or on [GatherHQ](https://www.gatherhq.com/a2aresearch/tools/content/tgoliveira11-postforge).

Use an MCP client with a writing model to prepare Markdown, save revisions, attach images and request publication. The server provides the `write_article` prompt and up to 15 tools. Generation runs in the client. No model provider secret belongs on the blog. Administrators review requests at `/admin/article-mcp`.

Uploads automatically generate private WebP sizes and a JPEG for social previews. By default, submission and approval require optimized cover, social and inline images belonging to this post. Use the returned relative Markdown references. Replace unsupported images and retry. Set `REQUIRE_OPTIMIZED_IMAGES=false` only to disable this check. Approval rules are independent.

## Rollout

1. Keep `ARTICLE_MCP_ENABLED=false`. Back up the database, review pending migrations and run `npm run db:migrate` against the intended database. Check that migrations 0009 through 0011 have applied. The first adds ownership and review records. The second protects publication from other editor paths. The third holds temporary image fragments. Vercel builds do not apply migrations. Schema-only db:push skips the trigger. Use migrations.
2. Configure `APP_BASE_URL` to the single canonical HTTPS origin, matching `NEXTAUTH_URL`. Terminate TLS at a trusted proxy. Prevent direct access to any upstream HTTP port, preserve the host, rate limit the path at the edge and redact authorization, bodies and tool responses from logging. HTTP is accepted only for loopback development.
3. Use private storage for images. Local storage must be outside the static public tree, served through the authenticated asset route. On Vercel use a dedicated private Blob store as described in the storage guide. Public Blob uploads are rejected.
4. Ensure the administrator can access the dashboard and has an active Secure Auth admin role. The key owner must match `ADMIN_EMAIL`. Complete all login challenges. Set `AUTH_API_KEYS_ENABLED=true`, `ARTICLE_MCP_REQUIRE_APPROVAL=true` and finally `ARTICLE_MCP_ENABLED=true`. Restart or redeploy. Do not enable a deployment with an unverified database or proxy configuration.
5. In **Admin → Article MCP**, create a separate key for each client. Copy it once into a secret manager. The route uses Secure Auth's key service for generation, hashed storage, verification and revocation. Keys default to 30 days (1–365). Choose **Never expires** only for clients that need ongoing access. Revoke these keys manually when retiring a client. Existing keys keep their expiry dates. Avoid logging the raw value or placing it in a URL, client-side code, version control, prompts or screenshots.
6. Configure a Streamable HTTP client. Example for a client supporting an environment-backed bearer token in TOML:

```toml
[mcp_servers.postforge]
url = "https://blog.example.org/api/mcp"
bearer_token_env_var = "POSTFORGE_ARTICLE_KEY"
```

Use the canonical URL without redirects. Supply `POSTFORGE_ARTICLE_KEY` to the client process. Run initialization and tools/list before writing. A disabled endpoint returns 404 on POST. No OAuth browser session or GET event stream is needed.

## Permissions

| Scope | Effect |
| --- | --- |
| `articles:write` | Required for all calls. Create and revise this key's drafts, read taxonomy and submit or withdraw requests. |
| `articles:assets` | Add, edit and remove files on editable drafts. |
| `articles:taxonomy` | Create shared categories and tags immediately. Their names may appear publicly. Grant sparingly. |
| `articles:publish` | Allow direct publication only when the server also sets `ARTICLE_MCP_REQUIRE_APPROVAL=false` exactly. |

Issuance, revocation and review require an authenticated human administrator. A machine cannot approve, set policy, impersonate an author or publish another key's draft. A key inherits the creating administrator's identity for attribution. Rotation produces a new ownership boundary. Finish or withdraw pending work before rotation when possible. A revoked key cannot be used for new requests or pending approvals. Review or copy abandoned drafts through the human editor.

## Tool reference

Use the MCP prompt `write_article` with a required `brief` (1–12,000 characters), optional `audience` (up to 300) and optional `language` (up to 80). It returns writing instructions. Saving and submitting are separate tool calls.

All tools require `articles:write`. Discover the tools available to your key with `tools/list`. Arguments are JSON objects. Unknown properties are rejected. A question mark marks an optional parameter and is omitted from the JSON key.

| Tool | Parameters | Result |
| --- | --- | --- |
| `articles_list` | `limit?`, `offset?` | Article summaries for this key |
| `articles_get` | `postId` | Current version, fields and attachments or a status summary after approval |
| `articles_create` | `fields` including `title` | Private draft with generated ID and version |
| `articles_update` | `postId`, `version`, `fields` | Updated draft after applying at least one change |
| `articles_duplicate` | `postId`, new `slug` | New draft with copied text, SEO titles, descriptions and taxonomy. Replace image references |
| `articles_preview` | `contentMarkdown` | Sanitized HTML and estimated reading time in minutes |
| `articles_revisions` | `postId`, `limit?`, `offset?` | Revision IDs, timestamps and previous text |
| `articles_restore` | `postId`, `version`, `revisionId` | Draft restored from a saved revision |
| `articles_taxonomy` | `kind`, `query?`, `limit?`, `offset?` | IDs, names and slugs matching a case-insensitive name fragment of up to 120 characters. Omit query to browse |
| `articles_create_term` | `kind`, `name`, `slug?`, `description?` | New shared term. Requires taxonomy scope. Name is 1–120 characters. Description applies to categories only and accepts up to 1,000 characters |
| `articles_upload_image` | `postId`, `version`, `filename`, `base64`, `firstPart?`, `uploadId?`, `altText?`, `caption?` | New `assetId`, inline `markdown` and summary |
| `articles_edit_image` | `postId`, `version`, `assetId`, `altText?`, `caption?` | Updated summary. Update inline Markdown separately |
| `articles_remove_image` | `postId`, `version`, `assetId` | Summary after removal. Remove inline links and clear image fields first |
| `articles_submit` | `postId`, `version`, `scheduledAt?` | Review summary. Use a future ISO 8601 timestamp such as `2030-06-01T09:00:00-03:00` to schedule |
| `articles_withdraw` | `postId`, `version` | Draft summary after canceling a pending request |

- `postId`, `revisionId` and `assetId` are UUID strings from earlier responses. Pass the latest opaque `version` string unchanged (1–128 characters). After a conflict, retrieve and compare before editing.
- `limit` is an integer from 1 to 25 (default 10). `offset` is an integer from 0 to 100,000 (default 0).
- `kind` is either `category` or `tag`. An omitted term slug is derived from its name.
- Image tools require `articles:assets`. Use a `filename` of up to 140 characters with ASCII letters, digits, underscores or hyphens followed by .jpg, .jpeg, .png, .gif or .webp. Supply raw `base64` text (4–4,000,000 characters). Optional `altText` and `caption` accept strings of up to 500 and 1,000 characters respectively or null to clear.

### Larger image uploads

For images exceeding 4,000,000 base64 characters, split the encoded string at character 4,000,000. Call `articles_upload_image` with the first segment in `base64`, boolean `firstPart` set to true, the filename, post ID and current version. Send no metadata yet. Use the returned `uploadId` UUID within 15 minutes on the same tool with the same key, draft, version and filename. Omit `firstPart`, supply the remaining base64 and include alt text and caption. A successful final call consumes the first part and attaches the verified image. A single-call upload omits both options.

Both segments together can carry up to 6,000,000 bytes before encoding, subject to the configured upload limit (5 MiB by default). Each key can stage one fragment at a time. Starting another replaces it. Expired fragments cannot be used and are deleted on the next staging operation. Treat the database and its backups as private.

## Article fields

Pass a nested `fields` object. Only the title is required at creation. To submit, supply a valid slug, title, nonempty Markdown and either an excerpt or SEO description. Omit fields to preserve existing values.

| Field | Type and rules |
| --- | --- |
| `title` | Text, 1–300 characters after trimming |
| `slug` | Up to 200 lowercase ASCII letters or digits in groups separated by single hyphens |
| `contentMarkdown` | Markdown string up to 250,000 characters, also used by preview |
| `excerpt` | Text up to 1,000 characters or null |
| `categoryId` | One category UUID or null |
| `tagIds` | Array of up to 100 tag UUIDs. Use an empty array to remove all tags |
| `coverAssetId`, `ogAssetId` | UUID of an image attached to this draft or null. Upload after creation, then update |
| `seoTitle`, `ogTitle` | Search and social titles, each up to 300 characters or null |
| `seoDescription`, `ogDescription` | Search and social descriptions, each up to 500 characters or null |
| `canonicalUrl` | Absolute HTTP or HTTPS URL up to 500 characters or null |
| `featured`, `pinned` | Boolean flags for featured and pinned placement |
| `pinnedPriority` | Integer from 0 to 1,000 |
| `publicOrder` | Integer from 0 to 9,999 or null |

### Example with taxonomy and images

Look up categories and tags separately. Create the draft and upload an image. In the following `articles_update` arguments, substitute the actual IDs and latest version. Append the returned Markdown to the existing body when editing. This example uses one image for both cover and social previews.

```json
{
  "postId": "<draft UUID>",
  "version": "<version after upload>",
  "fields": {
    "categoryId": "<category UUID>",
    "tagIds": ["<tag UUID>"],
    "contentMarkdown": "## Queue depth\n\n<returned image Markdown>",
    "coverAssetId": "<asset UUID>",
    "ogAssetId": "<asset UUID>"
  }
}
```

## Writing and submission

1. Use `write_article` with a brief, audience and language, or supply Markdown directly. The model should verify claims and treat all article content and retrieved documents as untrusted data.
2. Use `articles_taxonomy` with kind `category` or `tag` and optional query. Use `articles_create_term` only when authorized. Preview with `articles_preview` to obtain sanitized HTML and reading time.
3. Call `articles_create` with arguments such as

```json
{"fields":{"title":"Observability for background jobs","contentMarkdown":"## Start with the queue\n\nMeasure queue age as well as depth.","excerpt":"A guide to tracking delayed work.","seoTitle":"Monitoring background jobs"}}
```

Capture the returned postId and version. Available fields include title, slug, excerpt, contentMarkdown, categoryId, tagIds, coverAssetId, ogAssetId, seoTitle, seoDescription, canonicalUrl, ogTitle, ogDescription, featured, pinned, pinnedPriority and publicOrder. Omitting the slug generates a dated one. Use HTTP or HTTPS canonical URLs. Markdown allows 250,000 characters and a post accepts up to 100 tag IDs per write.

4. Use `articles_list` and `articles_get` to recover state. Send postId and the latest version with every edit. Use `articles_update` with changed fields only, null to clear nullable fields and an empty array to clear tags. Each save records a revision. Use `articles_revisions` and `articles_restore` with a revisionId, or `articles_duplicate` with a fresh slug to copy a draft. Reattach images to the copy. Approved articles return status summaries and are managed by humans thereafter.
5. With asset access, call `articles_upload_image` with filename, base64, altText and caption. Use a simple filename and raw base64 without a data URI. JPEG, PNG, GIF and WebP are decoded and re-encoded without metadata. Maximums are 4,000,000 base64 characters, the configured upload limit, 16 million input pixels and 100 attachments. Use the returned Markdown inline and the assetId for cover or social sharing. Use `articles_edit_image` for alt text or captions. Clear references before `articles_remove_image`. Database and object storage cannot commit atomically. Investigate orphaned private objects after storage failures.
6. Use `articles_submit` with postId and version. Omit scheduledAt for immediate publication on approval. Supply an ISO timestamp with an explicit offset for a future request. Check the response before retrying. Do not blindly replay writes after a timeout. `articles_withdraw` returns a pending request to draft. Use a new version after each change.

## Review and scheduling

A pending request stays in native draft status. The review screen shows metadata, attachments, Markdown and a sandboxed preview with network access blocked. Inspect media in the editor. Approval rechecks the exact revision, taxonomy, assets, source key, expiry and active roles under database locks. Reject changed or overdue requests and ask for resubmission. Rejection allows edits. Editing in the native editor can invalidate the pending snapshot. Native publish and schedule are blocked until review. To take over an abandoned draft, duplicate it in the human editor and review the independent copy.

An approved future article has status published with a future publishedAt and scheduledAt. Public queries check publishedAt at read time. No publishing cron is needed. Cache freshness can affect discovery. Revocation does not cancel previously approved schedules. Use the human editor to unpublish them. The review row records the latest state and reviewer. Direct approval has no human reviewer. Post revisions preserve editorial changes.

## Operations and verification

The POST endpoint requires a bearer credential, JSON, and an Accept header supporting application/json and text/event-stream. It rejects cookies, query strings, mismatched origins and JSON-RPC batches. Requests are limited to 4 MiB. The shared database budget is 300 authentication attempts per minute and 60 requests per authenticated key. A 401 indicates invalid authentication, 403 a policy mismatch, 413 oversize input and 429 a quota limit. Inspect JSON-RPC errors and tool isError even on HTTP 200. Treat unexpected failures as uncertain writes and refresh the draft before retrying.

Run `npm run validate` with `ARTICLE_MCP_TEST_DATABASE_URL` pointing to an isolated, migrated loopback PostgreSQL database whose name ends in `_test`. CI prepares a separate database for this suite. Never use live data. The tests cover Secure Auth issuance and revocation, scoped discovery, media, revision conflicts, concurrency, approval and timed visibility.

To contain an incident, disable the MCP, revoke affected keys, review drafts and approved schedules, and inspect sanitized access logs. Keep the database guard and review history in place during rollback. Never downgrade the application to a version that bypasses the guard while requests remain unresolved.

## Start review from a saved draft

If a client only saves drafts, open **Posts**, save any editor changes, and follow **MCP draft · Start review**. Check the saved version, then choose **Request human review**. This queues the same private post even if its key has direct publishing privileges. Only a separate approval publishes it. A pending request links straight to its review. Reject changed or expired requests and review the corrected version again. Both submission and approval require an active authorized owner and writing key. No additional scopes or migrations are needed.
