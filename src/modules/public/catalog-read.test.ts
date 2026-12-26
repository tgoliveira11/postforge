import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { digest, readCatalog, readSnapshot } from "./catalog";
import { limit } from "./catalog-store";
const namespace = randomUUID(),
  origin = "https://fixture.private.blob.vercel-storage.com";
const empty = { cards: [], tags: [], categories: [], media: [], settings: [] };
const payload = JSON.stringify(empty);
const snapshot = {
  schema: 1,
  namespace,
  generation: randomUUID(),
  state: "ready",
  payload,
  digest: digest(payload),
};
const get = vi.fn();
const fail = (status = 503) => new Response(null, { status });
beforeEach(() => {
  vi.stubEnv("VERCEL", undefined);
  for (const [key, value] of Object.entries({
    READER_CATALOG: "true",
    READER_CATALOG_READS: "true",
    READER_CATALOG_RETRY: "true",
    READER_CATALOG_NAMESPACE: namespace,
    READER_CATALOG_STORE: "private",
    READER_CATALOG_TOKEN: "synthetic",
    READER_CATALOG_ORIGIN: origin,
  }))
    vi.stubEnv(key, value);
  vi.stubGlobal(
    "fetch",
    get.mockReset().mockImplementation(() => Response.json(snapshot)),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
it("fetches once without caching or redirects", async () => {
  expect(await readCatalog()).toEqual(empty);
  expect(get).toHaveBeenCalledExactlyOnceWith(
    origin + "/reader-catalog/" + namespace + ".json?cache=0",
    expect.objectContaining({
      cache: "no-store",
      method: "GET",
      redirect: "error",
      headers: { authorization: "Bearer synthetic" },
    }),
  );
});
it.each([408, 502, 503, 504])("groups simultaneous reads across a %i", async (status) => {
  get.mockResolvedValueOnce(fail(status));
  expect(await Promise.all(Array.from({ length: 20 }, () => readCatalog()))).toEqual(
    Array(20).fill(empty),
  );
  expect(get).toHaveBeenCalledTimes(2);
});
it("caps transport failures and never joins a later generation", async () => {
  get
    .mockRejectedValueOnce(new TypeError("fetch", { cause: { code: "ECONNRESET" } }))
    .mockResolvedValueOnce(fail());
  expect(await readCatalog()).toBeUndefined();
  expect(get).toHaveBeenCalledTimes(2);
  const generation = randomUUID();
  get.mockResolvedValueOnce(fail()).mockResolvedValueOnce(Response.json({ ...snapshot, generation }));
  expect(await readSnapshot()).toMatchObject({ generation, data: empty });
});
it.each([400, 401, 403, 404, 409, 410, 429, 500])("does not retry %i", async (status) => {
  get.mockResolvedValueOnce(fail(status));
  expect(await readCatalog()).toBeUndefined();
  expect(get).toHaveBeenCalledTimes(1);
});
it("does not retry ambiguous errors, malformed or pending data", async () => {
  get.mockRejectedValueOnce(new TypeError("unknown"));
  expect(await readCatalog()).toBeUndefined();
  for (const r of [
    new Response(null, { status: 503, headers: { "retry-after": "5" } }),
    new Response("bad"),
    Response.json({ ...snapshot, state: "pending" }),
    Response.json({ ...snapshot, digest: "bad" }),
    Response.json({ ...snapshot, namespace: randomUUID() }),
    new Response("x".repeat(limit + 1)),
  ]) {
    get.mockClear().mockResolvedValueOnce(r);
    expect(await readCatalog()).toBeUndefined();
    expect(get).toHaveBeenCalledTimes(1);
  }
});
it("rejects withdrawal on retry", async () => {
  get
    .mockResolvedValueOnce(fail())
    .mockResolvedValueOnce(Response.json({ ...snapshot, state: "pending" }));
  expect(await readCatalog()).toBeUndefined();
  expect(get).toHaveBeenCalledTimes(2);
});
it.each([
  "READER_CATALOG_NAMESPACE",
  "READER_CATALOG_TOKEN",
  "APP_BASE_URL",
  "PUBLIC_SITE_LANGUAGE",
  "PUBLIC_SITE_LOCALE",
])("checks %s again before retry", async (key) => {
  get.mockImplementationOnce(() => {
    vi.stubEnv(key, randomUUID());
    return fail();
  });
  expect(await readCatalog()).toBeUndefined();
  expect(get).toHaveBeenCalledTimes(1);
});
it("isolates sibling cancellation", async () => {
  const c = new AbortController();
  const a = readCatalog(c.signal),
    b = readCatalog();
  c.abort();
  await expect(a).rejects.toMatchObject({ name: "AbortError" });
  expect(await b).toEqual(empty);
  expect(get).toHaveBeenCalledTimes(1);
});
it("propagates abort during backoff", async () => {
  const c = new AbortController();
  get.mockImplementationOnce(() => {
    setTimeout(() => c.abort(), 5);
    return fail();
  });
  await expect(readCatalog(c.signal)).rejects.toMatchObject({ name: "AbortError" });
  expect(get).toHaveBeenCalledTimes(1);
});
it("bounds both attempts by a single deadline", async () => {
  get.mockResolvedValueOnce(fail()).mockImplementationOnce(() => new Promise(() => {}));
  expect(await readCatalog()).toBeUndefined();
  expect(get).toHaveBeenCalledTimes(2);
  expect(get.mock.calls[0][1].signal).toBe(get.mock.calls[1][1].signal);
  expect(get.mock.calls[1][1].signal.aborted).toBe(true);
});
