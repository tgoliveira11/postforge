import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { digest, encodeCatalog, readSnapshot } from "./catalog";
import { articlePage, decodeArticles } from "./article-snapshot";
import { resolvePostSeoWithImages } from "./seo";

const store = vi.hoisted(() => ({
  select: vi.fn(), catalogBinding: vi.fn(), readObject: vi.fn(), companion: vi.fn(), saveCompanion: vi.fn(), limit: 65536,
}));
vi.mock("./catalog-store", () => store);
vi.mock("@/db/get-db", () => ({ db: { select: store.select } }));

const namespace = randomUUID();
const generation = randomUUID();
const date = new Date(1);
const topic = { id: randomUUID(), name: "Topic", slug: "topic", createdAt: date, updatedAt: date };
const cards = Array.from({ length: 4 }, (_, i) => ({
  post: {
    id: randomUUID(), title: "Sample " + i, slug: "sample-" + i, updatedAt: date, publishedAt: date,
    excerpt: null, featured: false, pinned: false, readingTimeMinutes: null, coverAssetId: null, categoryId: null,
  },
  tags: i === 0 ? [] : [topic], category: null, coverAsset: null,
}));
const snapshot = { generation, data: { cards, categories: [], tags: [], media: [], settings: [] } };
const rows = cards.map(({ post }) => ({
  id: post.id, slug: post.slug, updatedAt: date, images: [], htmlDigest: null, contentMarkdown: "Visible " + post.slug,
  canonicalUrl: null, seoTitle: null, seoDescription: null, ogTitle: null, ogDescription: null, ogAssetId: null,
}));
function encode(value: unknown) {
  const payload = JSON.stringify(value);
  return encodeCatalog(JSON.stringify({ namespace, generation, payload, digest: digest(payload) }));
}
const catalog = { body: JSON.stringify({
  namespace, generation, schema: 1, state: "ready", payload: JSON.stringify(snapshot.data),
  digest: digest(JSON.stringify(snapshot.data)),
}) };

describe("guarded article projection", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    for (const key of ["READER_CATALOG", "READER_CATALOG_READS", "READER_ARTICLES"]) vi.stubEnv(key, "true");
    store.catalogBinding.mockReturnValue({ namespace });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("requires namespace, digest, generation and the exact published card set", () => {
    const body = encode(rows);
    expect(decodeArticles(body, snapshot, namespace)).toEqual(rows);
    expect(decodeArticles(body, snapshot, randomUUID())).toBeUndefined();
    expect(decodeArticles(body, { ...snapshot, generation: randomUUID() }, namespace)).toBeUndefined();
    expect(decodeArticles(encode(rows.slice(1)), snapshot, namespace)).toBeUndefined();
    expect(decodeArticles(encode(rows.map(r => ({ ...r, slug: "wrong" }))), snapshot, namespace)).toBeUndefined();
    expect(decodeArticles(encode(rows.map(r => ({ ...r, updatedAt: new Date() }))), snapshot, namespace)).toBeUndefined();
    expect(decodeArticles("uncompressed", snapshot, namespace)).toBeUndefined();
    expect(() => decodeArticles(encode(rows.map(r => ({ ...r, createdBy: "private" }))), snapshot, namespace)).toThrow();
  });

  it("retains ordering, drops unrelated stories and checks the fence on the next request", async () => {
    store.readObject.mockResolvedValueOnce(catalog).mockResolvedValueOnce({ body: encode(rows) })
      .mockResolvedValueOnce({ body: '{"state":"pending"}' });
    const page = await articlePage("sample-2");
    expect(page?.bundle.post.contentMarkdown).toBe("Visible sample-2");
    expect(page?.neighbors).toEqual({ previous: cards[1].post, next: cards[3].post });
    expect(page?.related).toEqual([cards[1], cards[3]]);
    expect(await articlePage("sample-2")).toBeUndefined();
  });

  it("resolves projected social metadata without database access", async () => {
    const id = randomUUID();
    const publicUrl = "/api/assets/posts/" + rows[0].id + "/cover.png";
    const images = [{ id, publicUrl, width: null, height: null, altText: "Cover" }];
    store.readObject.mockResolvedValueOnce(catalog).mockResolvedValueOnce({
      body: encode([{ ...rows[0], images, ogAssetId: id }, ...rows.slice(1)]),
    });
    const page = await articlePage("sample-0");
    const seo = await resolvePostSeoWithImages({
      bundle: page!.bundle, config: {
        baseUrl: "https://example.test", title: "Blog", description: "Sample",
        rssEnabled: true, analyticsEnabled: false, defaultSeoImage: null, postsPerPage: 5,
      },
    });
    expect(seo.ogImageAlt).toBe("Cover");
    expect(page?.neighbors.previous).toBeNull();
    expect(page?.related).toEqual([]);
  });

  it("uses sanitized Markdown only when it matches the live renderer", async () => {
    const html = "<p>Visible sample-0</p>";
    for (const expected of [html, "<div>Different</div>"]) {
      store.readObject.mockResolvedValueOnce(catalog).mockResolvedValueOnce({
        body: encode([{ ...rows[0], htmlDigest: digest(expected) }, ...rows.slice(1)]),
      });
      const page = await articlePage("sample-0");
      expect(page?.bundle.post.contentHtmlCache).toEqual(expected === html ? html : undefined);
    }
  });

  it("rebuilds the companion only for an unchanged generation", async () => {
    const published = rows.map(({ id, slug, updatedAt, contentMarkdown }, index) => ({
      id, slug, updatedAt, contentMarkdown, contentHtmlCache: index === 0 ? "<p>Visible sample-0</p>" : null,
      canonicalUrl: null, seoTitle: null, seoDescription: null, ogTitle: null, ogDescription: null, ogAssetId: null,
    }));
    const image = { id: randomUUID(), postId: rows[0].id, publicUrl: "/api/assets/posts/" + rows[0].id + "/asset.png",
      width: null, height: null, altText: null };
    function select(result: unknown[]) {
      const query = { limit: async () => result };
      const where = () => query;
      store.select.mockReturnValueOnce({ from: () => ({ where, innerJoin: () => ({ where }) }) });
    }
    for (const current of [true, false]) {
      select(published);
      select([image]);
      const latest = current ? catalog : { body: JSON.stringify({ ...JSON.parse(catalog.body), generation: randomUUID() }) };
      store.readObject.mockResolvedValueOnce(catalog).mockRejectedValueOnce(Error("missing")).mockResolvedValueOnce(latest);
      const page = await articlePage("sample-0");
      expect(Boolean(page)).toBe(current);
    }
    expect(store.saveCompanion).toHaveBeenCalledTimes(1);
    const body = store.saveCompanion.mock.calls[0][1];
    expect(decodeArticles(body, snapshot, namespace)?.[0].images).toEqual([]);
    select([]);
    store.readObject.mockResolvedValueOnce(catalog).mockRejectedValueOnce(Error("missing"));
    expect(await articlePage("sample-0")).toBeUndefined();
  });

  it("falls back for bad companions, missing slugs and disabled reads", async () => {
    store.readObject.mockResolvedValueOnce(catalog).mockResolvedValueOnce({ body: "gz1:bad" })
      .mockResolvedValueOnce(catalog);
    expect(await articlePage("sample-0")).toBeUndefined();
    expect(await articlePage("unknown")).toBeUndefined();
    vi.stubEnv("READER_ARTICLES", undefined);
    expect(await articlePage("sample-0")).toBeUndefined();
    vi.stubEnv("READER_CATALOG_READS", "false");
    expect(await readSnapshot()).toBeUndefined();
    expect(store.readObject).toHaveBeenCalledTimes(3);
  });
});
