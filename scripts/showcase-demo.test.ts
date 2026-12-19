import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { demoUrl } from "../examples/showcase/database";
import articles from "../examples/showcase/articles.json";
import edition from "../examples/showcase/edition.json";

const url =
  "postgres://postforge_demo:example@127.0.0.1:55439/postforge_demo_test";

it("requires an explicit, dedicated loopback URL and refuses hosted builds", () => {
  expect(demoUrl({ DEMO_DATABASE_URL: url })).toBe(url);
  for (const env of [
    { DATABASE_URL: url },
    { DEMO_DATABASE_URL: url, NODE_ENV: "production" },
    { DEMO_DATABASE_URL: url, VERCEL: "1" },
    { DEMO_DATABASE_URL: url, VERCEL_ENV: "preview" },
    { DEMO_DATABASE_URL: url, POSTFORGE_SHOWCASE_DEPLOYMENT: "1" },
    ...[
      url.replace("127.0.0.1", "example.org"),
      url.replace("55439", "5432"),
      url.replace("demo_test", "live"),
      url.replace("postforge_demo:", "postgres:"),
      url + "?host=example.org",
      url + "#fragment",
    ].map((DEMO_DATABASE_URL) => ({ DEMO_DATABASE_URL })),
  ])
    expect(() => demoUrl(env)).toThrow(/disposable local/);
});

it("keeps the original public edition, source articles and local covers together", () => {
  expect(articles).toHaveLength(4);
  expect(edition.posts).toHaveLength(4);
  expect(edition.assets).toHaveLength(4);
  for (const [slug, title, category, tag, excerpt, markdown] of articles) {
    const post = edition.posts.find((row) => row.slug === slug)!;
    expect(post).toMatchObject({
      title,
      excerpt,
      content_markdown: markdown,
      status: "published",
    });
    expect(
      edition.categories.find((row) => row.id === post.category_id)?.name,
    ).toBe(category);
    const term = edition.post_tags.find((row) => row.post_id === post.id);
    expect(edition.tags.find((row) => row.id === term?.tag_id)?.name).toBe(tag);
    const image = edition.assets.find((row) => row.id === post.cover_asset_id)!;
    expect(image.original_filename).toBe(slug + ".webp");
    expect(image.storage_key).toMatch(/^posts\/[a-f0-9-]+\/[a-z0-9-]+\.webp$/);
    const bytes = readFileSync("showcase/media/" + image.storage_key);
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(image.hash);
  }
});
