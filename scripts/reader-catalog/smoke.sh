#!/usr/bin/env bash
set -euo pipefail
container=$1
owner=$2
export DATABASE_URL="${DATABASE_URL%/*}/reader_catalog_test"
[[ "$DATABASE_URL" == *@127.0.0.1:*/reader_catalog_test ]]
docker exec "$container" createdb -U "$owner" reader_catalog_test
sql() {
  docker exec -i "$container" psql -v ON_ERROR_STOP=1 -U "$owner" -d reader_catalog_test "$@"
}
npm run db:migrate
sql < scripts/fixtures/public-http-smoke.sql
sql <<'SQL'
CREATE ROLE postforge_runtime LOGIN PASSWORD 'fixture';
CREATE ROLE postforge_writer LOGIN PASSWORD 'fixture';
SQL
export READER_CATALOG=true READER_CATALOG_STORE=fixture
export READER_CATALOG_NAMESPACE
READER_CATALOG_NAMESPACE=$(node -p 'crypto.randomUUID()')
export READER_WRITER_URL="postgres://postforge_writer:fixture@${DATABASE_URL#*@}"
export DATABASE_URL="postgres://postforge_runtime:fixture@${DATABASE_URL#*@}"
operator() { ./node_modules/.bin/tsx scripts/reader-catalog/operator.ts "$@"; }
binding=$(operator init)
trap 'rm -f -- "$binding" "$binding.articles" "$binding.redirects" "$binding.media" "$binding.routes"' EXIT
sql -v binding="$binding" < scripts/reader-catalog/install.sql
if sql -c 'UPDATE posts SET title=title WHERE false'; then exit 1; fi
sql < scripts/reader-catalog/guard-redirects.sql
if sql -c 'DELETE FROM public.redirects WHERE false'; then exit 1; fi
export READER_PREPARE_ON_WRITE=true READER_ARTICLES=true READER_REDIRECT_INDEX=true
export READER_DISCOVERY=true READER_INLINE_MEDIA=true READER_REJECT_PROBES=true ANALYTICS_SKIP_CRAWLERS=true
operator refresh
operator settings blogTitle "Reader fixture"
export READER_CATALOG_READS=true
if [[ "${PF_FIXTURE_MEASURE:-}" == 1 ]]; then
  PUBLIC_POSTS_PAGE_SIZE=2 node e2e/reader-catalog.mjs
fi
./node_modules/.bin/tsx scripts/reader-catalog/check-http.ts
./node_modules/.bin/tsx scripts/reader-catalog/check.ts
operator refresh
operator fence
sql < scripts/reader-catalog/unguard-redirects.sql
sql -c "SET ROLE postforge_runtime; DELETE FROM public.redirects WHERE false"
sql < scripts/reader-catalog/remove.sql
