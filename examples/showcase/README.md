# Run a local Showcase edition

Use a fresh checkout with Node 26, Docker and no production credentials. Run
these commands from the repository root. Keep this terminal open so the same
environment is available for the development server.

```sh
npm ci
export POSTGRES_PASSWORD="$(openssl rand -hex 16)"
docker run --rm -d --name postforge-demo -p 127.0.0.1:55439:5432 \
  -e POSTGRES_USER=postforge_demo -e POSTGRES_DB=postforge_demo_test \
  -e POSTGRES_PASSWORD postgres:16-alpine
export DEMO_DATABASE_URL="postgres://postforge_demo:$POSTGRES_PASSWORD@127.0.0.1:55439/postforge_demo_test"
unset POSTGRES_PASSWORD
export DATABASE_URL="$DEMO_DATABASE_URL"
export NEXTAUTH_SECRET="$(openssl rand -hex 32)"
export TWO_FACTOR_SECRET_ENCRYPTION_KEY="$(openssl rand -hex 32)"
export APP_BASE_URL=http://localhost:3000 NEXTAUTH_URL=http://localhost:3000
export POSTFORGE_THEME=showcase UPLOAD_PROVIDER=local
docker exec postforge-demo pg_isready -h 127.0.0.1 -U postforge_demo -d postforge_demo_test
```

Wait for “accepting connections” (repeat the last command if needed), then
run `npm run db:migrate`. Choose **one** of the following paths.

## Publish through MCP

```sh
export UPLOAD_LOCAL_DIR=./storage/uploads
npm run demo:seed
```

The dedicated Vitest configuration runs the real in-process Publisher MCP
handler with Next.js cache invalidation stubbed. It previews the Markdown in
[articles.json](articles.json), creates taxonomy and drafts, uploads copies
of the four existing covers, submits each article and simulates an editor
approving it. The temporary key is revoked and the placeholder author loses
admin access on completion. No server, external MCP client or live key is
needed. New IDs and publication dates are expected.

## Reproduce the original edition

```sh
export UPLOAD_LOCAL_DIR=./showcase/media
npm run demo:restore
```

This alternative imports [edition.json](edition.json) in one transaction.
It preserves the original publication times, IDs and cover paths. The snapshot
contains published content and media metadata only. The author is a placeholder
without login credentials. Treat this edition as read-only to protect the
versioned covers. Use the MCP option to experiment with edits.

## Read and clean up

Run `npm run content:validate` and `npm run dev`. Open
[the homepage](http://localhost:3000), try the Markdown editor and follow
an article to its cover, category and tag. Check [RSS](http://localhost:3000/rss.xml).

Both commands require the dedicated loopback URL above, reject production
and Vercel environments, and stop when users, articles, assets or terms
already exist. Neither command runs during builds. If publication fails partway,
start over with a fresh disposable container. Never forward this port to another
database. Stop the server and run `docker stop postforge-demo` to discard the
temporary database. Local MCP uploads remain in the ignored storage directory.
Close the terminal to discard its demo environment.

## Optional private storage diagnostic

[check-blob.mjs](check-blob.mjs) is separate from the demo. It writes, reads
and deletes a random marker in a private Vercel Blob store, which can incur
usage charges. Only run against an authorized test store. Supply its
`POSTFORGE_PRIVATE_STORE_ID` and `BLOB_PRIVATE_READ_WRITE_TOKEN` in a secure
environment, then run `CHECK_PRIVATE_MEDIA=1 node examples/showcase/check-blob.mjs`.
