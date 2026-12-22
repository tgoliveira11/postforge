import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { catalogBinding, companion, saveCompanion, initializeObject, limit, readObject, replaceObject } from "./catalog-store";

const blob = vi.hoisted(() => ({ get: vi.fn(), head: vi.fn(), put: vi.fn() }));
vi.mock("@vercel/blob", () => blob);

const namespace = randomUUID();
const origin = "https://test.private.blob.vercel-storage.com";
const path = "reader-catalog/" + namespace + ".json";
const url = origin + "/" + path;
const target = { namespace, url, file: "" };

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("READER_CATALOG", "true");
  vi.stubEnv("READER_CATALOG_NAMESPACE", namespace);
  vi.stubEnv("READER_CATALOG_STORE", "private");
  vi.stubEnv("READER_CATALOG_ORIGIN", origin);
  vi.stubEnv("READER_CATALOG_TOKEN", "synthetic");
});
afterEach(() => { vi.unstubAllEnvs(); });

describe("catalog isolation", () => {
  it("requires explicit opt-in and isolates previews", () => {
    expect(catalogBinding()).toEqual(target);
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(catalogBinding).toThrow("Preview isolation");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(catalogBinding()).toEqual(target);
    vi.stubEnv("READER_CATALOG", undefined);
    expect(catalogBinding()).toBeUndefined();
  });

  it("requires a private origin and dedicated credentials", async () => {
    vi.stubEnv("READER_CATALOG_TOKEN", undefined);
    await expect(readObject(target)).rejects.toThrow("Missing dedicated");
    expect(blob.get).not.toHaveBeenCalled();
    vi.stubEnv("READER_CATALOG_STORE", "public");
    expect(catalogBinding).toThrow("Invalid private");
    vi.stubEnv("READER_CATALOG_STORE", "private");
    for (const value of [undefined, origin + ".example.org", origin + "/other"]) {
      vi.stubEnv("READER_CATALOG_ORIGIN", value);
      expect(catalogBinding).toThrow("Invalid private");
    }
  });

  it("restricts local files to the dedicated loopback fixture", async () => {
    vi.stubEnv("READER_CATALOG_STORE", "fixture");
    for (const address of [undefined, "postgres://example.org/reader_catalog_test", "postgres://127.0.0.1/other"]) {
      vi.stubEnv("DATABASE_URL", address);
      expect(catalogBinding).toThrow();
    }
    vi.stubEnv("DATABASE_URL", "postgres://127.0.0.1/reader_catalog_test");
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(catalogBinding).toThrow("Loopback");
    vi.stubEnv("VERCEL", undefined);
    const local = catalogBinding()!;
    await initializeObject(local);
    try {
      await expect(initializeObject(local)).rejects.toMatchObject({ code: "EEXIST" });
      expect(JSON.parse((await readObject(local)).body)).toEqual({ state: "pending", namespace });
      await replaceObject(local, "one");
      await expect(replaceObject(local, "two", "one")).resolves.toBe("two");
      await expect(replaceObject(local, "old", "one")).rejects.toThrow("Superseded");
      expect((await readObject(local)).body).toBe("two");
    } finally {
      await unlink(local.file);
    }
  });
});

describe("private origin", () => {
  it("bypasses caches and accepts only host case differences", async () => {
    blob.get.mockResolvedValue({ blob: { url: origin.toUpperCase() + "/" + path, size: 2, etag: "v1" },
      stream: new Response("ok").body });
    await expect(readObject(target)).resolves.toEqual({ body: "ok", etag: "v1" });
    expect(blob.get).toHaveBeenCalledWith(url, expect.objectContaining({
      token: "synthetic", access: "private", useCache: false,
    }));
  });

  it("rejects missing or invalid responses and cancels unusable streams", async () => {
    for (const response of [null, { stream: null }]) {
      blob.get.mockResolvedValue(response);
      await expect(readObject(target)).rejects.toThrow("Invalid catalog origin");
    }
    for (const metadata of [{ url: url + "x" }, { url, size: limit + 1 }]) {
      const cancel = vi.fn();
      blob.get.mockResolvedValue({ blob: metadata, stream: { cancel } });
      await expect(readObject(target)).rejects.toThrow("Invalid catalog origin");
      expect(cancel).toHaveBeenCalledOnce();
    }
  });

  it("initializes without overwriting and checks the returned destination", async () => {
    blob.put.mockResolvedValueOnce({ url }).mockResolvedValueOnce({ url: url + "x" });
    await initializeObject(target);
    expect(blob.put).toHaveBeenCalledWith(path, JSON.stringify({ state: "pending", namespace }),
      expect.objectContaining({ access: "private", allowOverwrite: false, addRandomSuffix: false }));
    await expect(initializeObject(target)).rejects.toThrow("Unexpected catalog target");
  });

  it("requires a strong fence before any replacement", async () => {
    await expect(replaceObject(target, "x".repeat(limit + 1))).rejects.toThrow("budget");
    blob.head.mockResolvedValueOnce({ url: url + "x" }).mockResolvedValueOnce({ url });
    await expect(replaceObject(target, "x")).rejects.toThrow("Unexpected catalog origin");
    await expect(replaceObject(target, "x")).rejects.toThrow("Missing strong");
    await expect(replaceObject(target, "x", 'W/"v1"')).rejects.toThrow("Missing strong");
    expect(blob.put).not.toHaveBeenCalled();
  });

  it("chains strong validators and rejects mismatched or incomplete confirmations", async () => {
    blob.head.mockResolvedValue({ url, etag: "first" });
    blob.put.mockResolvedValueOnce({ url, etag: "second" })
      .mockResolvedValueOnce({ url: url + "x" }).mockResolvedValueOnce({ url });
    await expect(replaceObject(target, "new")).resolves.toBe("second");
    expect(blob.put).toHaveBeenCalledWith(path, "new", expect.objectContaining({
      ifMatch: "first", access: "private", allowOverwrite: true, addRandomSuffix: false,
    }));
    for (let i = 0; i < 2; i++) {
      await expect(replaceObject(target, "next", "second")).rejects.toThrow("Unexpected catalog target");
    }
    expect(blob.head).toHaveBeenCalledOnce();
    expect(blob.put).toHaveBeenLastCalledWith(path, "next", expect.objectContaining({ ifMatch: "second" }));
  });
});

it("isolates secondary objects and requires an exact private destination", async () => {
  const side = companion(target,"media");
  expect(side.url).toBe(url.replace("reader-catalog","reader-media"));
  expect(() => companion(side,"articles")).toThrow("Unexpected");
  blob.put.mockResolvedValueOnce({url:side.url,etag:"new"}).mockResolvedValueOnce({url});
  await expect(saveCompanion(side,"bytes",false)).resolves.toBe("new");
  expect(blob.put).toHaveBeenCalledWith(path.replace("reader-catalog","reader-media"),"bytes",expect.objectContaining({
    access:"private",addRandomSuffix:false,allowOverwrite:false,
  }));
  await expect(saveCompanion(side,"bytes",false)).rejects.toThrow("origin");
  await expect(saveCompanion(side,"x".repeat(limit+1),false)).rejects.toThrow("budget");
  blob.head.mockResolvedValueOnce({url:side.url,etag:"existing"});
  blob.put.mockResolvedValueOnce({url:side.url,etag:"next"});
  await expect(saveCompanion(side,"next",true)).resolves.toBe("next");
  expect(blob.put).toHaveBeenLastCalledWith(path.replace("reader-catalog","reader-media"),"next",expect.objectContaining({ifMatch:"existing"}));
});
