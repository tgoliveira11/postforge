# Official Showcase deployment

The official project tracks `main` from the repository root using Vercel's
GitHub integration. Keep deployment settings and secrets in that project.
To use the [theme](themes.md) on another site, select `POSTFORGE_THEME=showcase`
and leave the deployment flag unset. Sites with a local `vercel.json` should
keep their own config and exclude the optional `vercel.ts` when syncing.

## Production settings

- Set `POSTFORGE_THEME=showcase` and `POSTFORGE_SHOWCASE_DEPLOYMENT=1` in production.
  Set the production branch to `main`, the build command to `npm run build:showcase`
  and the Ignored Build Step to
  `[ "$VERCEL_GIT_COMMIT_REF" != main ] || [ ! -f scripts/check-showcase.mjs ]`.
  The command exits successfully to skip branches other than main or commits
  missing the production check. Keep preview environments separate from live data.
- The build validates configuration names and required policy values before
  running Next.js. It does not seed or migrate a database. Apply any future
  schema changes separately before deploying code that needs them.
- Keep the existing PostgreSQL connection, canonical origin, Secure Auth secrets,
  `ADMIN_EMAIL`, email verification, private storage, [GA4](analytics-events.md)
  and [Publisher MCP](article-mcp.md) settings. Publication requires review.
  See [the check](../scripts/check-showcase.mjs) for the exact requirements.
- Set `UPLOAD_LOCAL_DIR=./showcase/media` to serve four existing public covers
  and their variants from the original storage keys. The files stay outside
  the public directory. New uploads use private Blob storage. A dedicated
  `BLOB_PRIVATE_READ_WRITE_TOKEN` takes precedence. With a linked Vercel token,
  explicitly pin the private store using `POSTFORGE_PRIVATE_STORE_ID`.
- Use [Outpost Server](central-mail.md) for every account message. Set
  `EMAIL_PROVIDER=outpost-server`, `OUTPOST_SERVER_KEY` and `OUTPOST_EVENT_KEY`.
  Clear the canary and legacy drain flags. The hosted build rejects local
  delivery. Do not configure a local mail worker, provider fallback or cron.

## Release verification

Match the production deployment commit to GitHub main. Check the canonical URL,
the four cover responses, RSS, Markdown search, the Publisher guide and the
old category redirects. Verify that login and registration load without GA4,
admin redirects to login and anonymous MCP POST returns 401.
Confirm that both the deployment and project have no Outpost schedule.
The retired cron path must return 404 even with an old bearer credential.
For a regression, roll back only to a verified central-only deployment.
Keep the central keys and provider selected. Never replay local mail. Preserve the
existing database, Blob store, domain aliases and environment settings.

For the optional registration integration test, use a separate freshly migrated
disposable database on 127.0.0.1 ending in `_test`. Set its `DATABASE_URL` and
run `TEST_SHOWCASE_REGISTRATION=1 npm test -- src/lib/email/showcase-registration.test.ts`.
The test uses a mock email transport and writes a test user to that database.
