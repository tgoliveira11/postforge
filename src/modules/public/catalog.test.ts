import { randomUUID } from "node:crypto";
import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { digest, encodeCatalog, parseCatalog, readCatalog } from "./catalog";
import { limit } from "./catalog-store";

const store = vi.hoisted(() => ({ catalogBinding: vi.fn(), readObject: vi.fn(), limit: 4096 }));
vi.mock("./catalog-store", () => store);

const namespace = randomUUID();
const empty = { cards: [], categories: [], tags: [], media: [], settings: [] };

function envelope(data: unknown = empty) {
  const payload = JSON.stringify(data);
  return { schema: 1, namespace, generation: randomUUID(), state: "ready", payload, digest: digest(payload) };
}

describe("catalog validation", () => {
  it("validates both compressed and raw payloads, namespace and digest", () => {
    const record = envelope();
    const body = JSON.stringify(record);
    expect(parseCatalog(body, namespace)).toEqual(empty);
    expect(parseCatalog(encodeCatalog(body), namespace)).toEqual(empty);
    expect(parseCatalog(body, randomUUID())).toBeUndefined();
    expect(parseCatalog(JSON.stringify({ ...record, payload: "{}" }), namespace)).toBeUndefined();
  });

  it("bounds input and decompressed sizes", () => {
    const large = "é".repeat(limit);
    expect(() => encodeCatalog(large)).toThrow("Oversized catalog");
    expect(parseCatalog(large, namespace)).toBeUndefined();
    expect(() => parseCatalog("gz1:" + gzipSync(large).toString("base64"), namespace)).toThrow();
  });

  it("rejects future posts, unlisted settings and additional fields", () => {
    const post = {
      id: randomUUID(), title: "Sample", slug: "sample", excerpt: null,
      publishedAt: new Date(Date.now() + 60000), updatedAt: new Date(), featured: false,
      pinned: false, categoryId: null, coverAssetId: null, readingTimeMinutes: null,
    };
    const card = { post, tags: [], category: null, coverAsset: null };
    const parse = (data: object) => parseCatalog(JSON.stringify(envelope({ ...empty, ...data })), namespace);
    expect(parse({ cards: [card] })).toBeUndefined();
    post.publishedAt = new Date(0);
    expect(parse({ cards: [card] })?.cards).toEqual([card]);
    expect(() => parse({ settings: [{ key: "secret", value: "value" }] })).toThrow();
    expect(() => parse({ cards: [{ ...card, post: { ...post, contentMarkdown: "private" } }] })).toThrow();
  });
});

describe("catalog read controls", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("READER_CATALOG", "true");
    vi.stubEnv("READER_CATALOG_READS", "true");
    vi.stubEnv("READER_CATALOG_METRICS", undefined);
    store.catalogBinding.mockReturnValue({ namespace });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("skips origin reads unless both controls and the binding are present", async () => {
    vi.stubEnv("READER_CATALOG", "false");
    expect(await readCatalog()).toBeUndefined();
    vi.stubEnv("READER_CATALOG", "true");
    vi.stubEnv("READER_CATALOG_READS", "false");
    expect(await readCatalog()).toBeUndefined();
    expect(store.catalogBinding).not.toHaveBeenCalled();
    vi.stubEnv("READER_CATALOG_READS", "true");
    store.catalogBinding.mockReturnValue(undefined);
    expect(await readCatalog()).toBeUndefined();
    expect(store.readObject).not.toHaveBeenCalled();
  });

  it("falls back without logging by default and never retains the previous hit", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    store.readObject.mockResolvedValueOnce({ body: JSON.stringify(envelope()) })
      .mockResolvedValueOnce({ body: '{"state":"pending"}' });
    expect(await readCatalog()).toEqual(empty);
    expect(await readCatalog()).toBeUndefined();
    expect(log).not.toHaveBeenCalled();
  });

  it("reports only counts and outcomes for hits, invalid records and errors", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    vi.stubEnv("READER_CATALOG_METRICS", "true");
    const body = JSON.stringify(envelope());
    const invalid = JSON.stringify({ ...envelope(), namespace: randomUUID() });
    store.readObject.mockResolvedValueOnce({ body }).mockResolvedValueOnce({ body: invalid })
      .mockRejectedValueOnce(new Error("secret"));
    expect(await readCatalog()).toEqual(empty);
    expect(await readCatalog()).toBeUndefined();
    expect(await readCatalog()).toBeUndefined();
    expect(log.mock.calls.map(([entry]) => JSON.parse(entry))).toEqual([
      { event: "reader.catalog", state: "hit", bytes: Buffer.byteLength(body) },
      { event: "reader.catalog", state: "fallback", bytes: Buffer.byteLength(invalid) },
      { event: "reader.catalog", state: "fallback" },
    ]);
  });
});
