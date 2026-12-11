import assert from "node:assert/strict";
import { load } from "cheerio";

const args = process.argv.slice(2);
const seeded = args.includes("--seeded");
const targets = args.filter((arg) => arg !== "--seeded");
assert(targets.length <= 1, "Usage: npm run smoke:public -- [loopback URL] [--seeded]");

const base = new URL(targets[0] ?? "http://127.0.0.1:3011");
assert(
  base.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname) &&
  !base.username && !base.password && base.pathname === "/" && !base.search && !base.hash,
  "Smoke tests require a loopback HTTP origin.",
);

const draft = "smoke-private-draft";
const publicPages = ["/", "/blog", "/categories", "/tags", "/search"];
const article = "/blog/smoke-three";

async function request(route: string, status = 200) {
  const url = new URL(route, base);
  assert.equal(url.origin, base.origin, route);
  const response = await fetch(url, {
    redirect: "manual",
    signal: AbortSignal.timeout(15_000),
    headers: { "User-Agent": "PostForgeSmoke" },
  });
  assert.equal(response.status, status, route);
  const body = await response.text();
  if (seeded && status === 200) {
    assert(!body.includes(draft), `${route} exposes the draft slug`);
    assert(!body.includes("Draft body marker."), `${route} exposes the draft body`);
  }
  return { response, body };
}

async function html(route: string, canonicalPath = route) {
  const { body, response } = await request(route);
  assert.match(response.headers.get("content-type") ?? "", /text\/html/);
  const document = load(body);
  const canonical = document('link[rel="canonical"]').attr("href");
  assert(canonical, `${route} missing canonical`);
  assert.equal(new URL(canonical, base).href, new URL(canonicalPath, base).href, route);
  assert(document("main h1").length, `${route} missing main heading`);
  if (seeded) assert(!body.includes("googletagmanager.com/gtag/js"), route);
  return document;
}

async function main() {
  for (const route of publicPages) {
    const document = await html(route);
    if (route === "/search") {
      assert.match(document('meta[name="robots"]').attr("content") ?? "", /noindex/);
    }
  }

  const robots = (await request("/robots.txt")).body;
  assert(robots.split(/\r?\n/).includes(`Sitemap: ${base.origin}/sitemap.xml`));
  const sitemap = load((await request("/sitemap.xml")).body, { xmlMode: true });
  const locations = sitemap("loc").map((_, loc) => new URL(sitemap(loc).text())).get();
  assert(locations.every((url) => url.origin === base.origin));
  const paths = locations.map((url) => url.pathname);
  for (const path of publicPages.filter((page) => page !== "/search")) {
    assert.equal(paths.filter((entry) => entry === path).length, 1, path);
  }
  assert(!paths.includes("/search"));
  assert(!paths.includes("/admin"));

  for (const route of ["/llms.txt", "/llms-full.txt"]) {
    const { response, body } = await request(route);
    assert.match(response.headers.get("content-type") ?? "", /text\/plain/);
    assert(body.includes(`${base.origin}/blog`), route);
    if (seeded) assert(body.includes(`${base.origin}${article}`), route);
  }

  const { response: admin } = await request("/admin", 307);
  assert.equal(new URL(admin.headers.get("location") ?? "", base).pathname, "/login");

  if (seeded) {
    const { body: healthBody } = await request("/api/auth/package-health");
    const health = JSON.parse(healthBody);
    assert.equal(health.package, "@tgoliveira/secure-auth");
    assert.equal(health.ok, true);
    assert.equal(health.database?.ready, true);
    assert(paths.includes(article));
    const { body: feed } = await request("/rss.xml");
    const rss = load(feed, { xmlMode: true });
    assert.equal(rss("item").length, 3);
    assert.equal(rss("item > guid").first().text(), `${base.origin}${article}`);

    const post = await html(article);
    const jsonLd = post('script[type="application/ld+json"]').toArray()
      .flatMap((node) => JSON.parse(post(node).text()));
    assert(jsonLd.some((entry) => entry["@type"] === "BlogPosting" && entry.url === base.origin + article));
    const related = post('section[aria-labelledby="related-articles"]');
    const recommendations = related.find('a[href^="/blog/"]')
      .map((_, a) => post(a).attr("href")).get();
    assert.deepEqual([...new Set(recommendations)], ["/blog/smoke-two", "/blog/smoke-one"]);
    const archiveFirst = await html("/blog");
    assert(archiveFirst('a[data-analytics-article-link="post_card"]').length > 0);
    assert(archiveFirst('main a[href="/blog?page=2"]').length > 0);

    const archiveSecond = await html("/blog?page=2");
    assert(archiveSecond('main a[href="/blog/smoke-one"]').length > 0);
    assert.equal(archiveSecond(`main a[href="${article}"]`).length, 0);
    for (const route of ["/categories/smoke-guides", "/tags/smoke-topic"]) {
      const listing = await html(route);
      assert(listing(`main a[href="${article}"]`).length > 0, route);
    }
    for (const route of ["/categories/smoke-guides", "/tags/smoke-topic", "/search?q=smoke"]) {
      const second = new URL(route, base);
      second.searchParams.set("page", "2");
      const secondPath = second.pathname + second.search;
      const isSearch = second.pathname === "/search";
      const first = await html(route, isSearch ? "/search" : route);
      assert(first(`main a[href="${secondPath}"]`).length > 0, route);
      const listing = await html(secondPath, isSearch ? "/search" : secondPath);
      assert(listing('main a[href="/blog/smoke-one"]').length > 0, route);
      assert.equal(listing(`main a[href="${article}"]`).length, 0, route);
      second.searchParams.set("page", "99999");
      const { response } = await request(second.pathname + second.search, 307);
      const destination = new URL(response.headers.get("location") ?? "", base);
      assert.equal(destination.pathname + destination.search, secondPath);
    }

    const { response: legacy } = await request("/smoke-legacy", 308);
    assert.equal(new URL(legacy.headers.get("location") ?? "", base).pathname, article);
    await request(`/blog/${draft}`, 404);
  }

  console.log(`Public HTTP smoke passed (${seeded ? "seeded" : "baseline"}).`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
