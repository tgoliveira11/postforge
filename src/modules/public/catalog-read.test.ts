import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { digest, readCatalog, readSnapshot } from "./catalog";
import { limit } from "./catalog-store";
import { readSettings } from "./catalog-read";
import { catalogBinding } from "./catalog-store";
import { parseSnapshot } from "./catalog";
import { discoveryRequest } from "./catalog-request";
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
    READER_EDITORIAL_SETTINGS: "true",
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

function settings(signal?: AbortSignal) {
  return readSettings(
    catalogBinding()!,
    (body, ns) => {
      const data = parseSnapshot(body, ns);
      if (!data) throw Error("Invalid revision");
      return data.generation;
    },
    signal,
  );
}
it("keeps embedded settings on the primary with no companion GET", async () => {
  expect((await readCatalog())?.settings).toEqual([]);
  expect(get).toHaveBeenCalledTimes(1);
  expect(get.mock.calls[0][0]).toContain("/reader-catalog/");
});
it("isolates settings and primary retries and accepts the latest validated revision", async () => {
  const generation = randomUUID();
  const seen = new Set<string>();
  get.mockImplementation((url: string) => {
    if (!seen.has(url)) {
      seen.add(url);
      return fail();
    }
    return Response.json(url.includes("/reader-settings/") ? { ...snapshot, generation } : snapshot);
  });
  const [current, ...siblings] = await Promise.all([
    readSnapshot(),
    ...Array.from({ length: 10 }, () => settings()),
  ]);
  expect(current).toMatchObject({ generation: snapshot.generation });
  expect(siblings).toEqual(Array(10).fill(generation));
  expect(get).toHaveBeenCalledTimes(4);
  expect(seen.has(origin + "/reader-settings/" + namespace + ".json?cache=0")).toBe(true);
});
it.each([403, 404, 429, 503])("bounds settings status %i", async (status) => {
  get.mockImplementation(() => fail(status));
  await expect(settings()).rejects.toThrow();
  expect(get).toHaveBeenCalledTimes(status === 503 ? 2 : 1);
});
it("validates settings once and rejects withdrawal, cross-site and corrupt data", async () => {
  expect(await settings()).toBe(snapshot.generation);
  expect(get).toHaveBeenCalledTimes(1);
  for (const patch of [{ namespace: randomUUID() }, { state: "pending" }, { digest: "bad" }]) {
    get
      .mockClear()
      .mockResolvedValueOnce(fail())
      .mockResolvedValueOnce(Response.json({ ...snapshot, ...patch }));
    await expect(settings()).rejects.toThrow();
    expect(get).toHaveBeenCalledTimes(2);
  }
  get.mockClear().mockResolvedValueOnce(new Response("x".repeat(65537)));
  await expect(settings()).rejects.toThrow("Oversized");
  expect(get).toHaveBeenCalledTimes(1);
});
it("shares 800ms across settings attempts and respects cancellation", async () => {
  const timeout = vi.spyOn(AbortSignal, "timeout");
  const c = new AbortController();
  get.mockImplementationOnce(() => {
    setTimeout(() => c.abort(), 5);
    return fail();
  });
  await expect(settings(c.signal)).rejects.toMatchObject({ name: "AbortError" });
  expect(get).toHaveBeenCalledTimes(1);
  get
    .mockClear()
    .mockResolvedValueOnce(fail())
    .mockImplementationOnce(() => new Promise(() => {}));
  await expect(settings()).rejects.toMatchObject({ name: "TimeoutError" });
  expect(timeout).toHaveBeenCalledWith(800);
  expect(get.mock.calls[0][1].signal).toBe(get.mock.calls[1][1].signal);
});

it("requires an explicit consumer setting and never guesses a settings origin", async () => {
  vi.stubEnv("READER_EDITORIAL_SETTINGS", "false");
  await expect(settings()).rejects.toThrow("binding");
  expect(get).not.toHaveBeenCalled();
});
it("shares failures only within one discovery response", async () => {
  get.mockResolvedValueOnce(fail()).mockResolvedValueOnce(fail());
  await discoveryRequest(async () => {
    expect(await readCatalog()).toBeUndefined();
    expect(await readSnapshot()).toBeUndefined();
  });
  expect(get).toHaveBeenCalledTimes(2);
  expect(await discoveryRequest(() => readCatalog())).toEqual(empty);
  expect(get).toHaveBeenCalledTimes(3);
});
