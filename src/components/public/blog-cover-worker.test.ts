import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

const origin = "https://example.test";
const index = origin + "/blog";
const cover = "/api/media/v1/768/posts/01234567-89ab-cdef-0123-456789abcdef/cover.png";
const url = origin + cover;
const code = readFileSync("public/blog-cover-worker.js", "utf8");

function worker() {
  const listeners: Record<string, (event: object) => void> = {};
  const valid = {
    url, status: 200,
    headers: new Headers({
      "content-type": "image/webp", "cache-control": "private, no-cache, must-revalidate", etag: '"one"',
    }),
  };
  let now = 0;
  const fetch = vi.fn().mockResolvedValue(valid);
  runInNewContext(code, {
    self: {
      location: { origin },
      addEventListener(name: string, callback: (event: object) => void) { listeners[name] = callback; },
    },
    fetch, performance: { now: () => now }, setTimeout: vi.fn(), clearTimeout: vi.fn(),
  });
  return {
    fetch, valid, advance: (ms: number) => { now += ms; },
    hint(path = cover, from = index, sender = origin) {
      listeners.message({ origin: sender, source: { type: "window", url: from }, data: { cover: path } });
    },
    visit(client = "a", target = index, cache = "default") {
      listeners.fetch({ request: { method: "GET", mode: "navigate", url: target, cache },
        resultingClientId: client, waitUntil: vi.fn() });
    },
    image(client = "a", options = {}) {
      const respondWith = vi.fn();
      listeners.fetch({ clientId: client, respondWith,
        request: { method: "GET", destination: "image", url, cache: "default", headers: new Headers(), ...options } });
      return respondWith.mock.calls[0]?.[0];
    },
  };
}

describe("blog cover navigation preload", () => {
  it("starts a fresh credential-free check per document and never shares or replays responses", async () => {
    const w = worker();
    w.hint();
    w.visit();
    expect(w.fetch).toHaveBeenCalledWith(url, expect.objectContaining({
      credentials: "omit", cache: "no-cache", redirect: "error", mode: "same-origin",
    }));
    expect(w.image("b")).toBeUndefined();
    expect(w.image("a", { url: url.replace("768", "480") })).toBeUndefined();
    expect(w.image("a", { destination: "script" })).toBeUndefined();
    await expect(w.image()).resolves.toBe(w.valid);
    expect(w.image()).toBeUndefined();
    w.visit("b");
    expect(w.fetch).toHaveBeenCalledTimes(2);
    await expect(w.image("b")).resolves.toBe(w.valid);
  });

  it("requires the sender origin even when the window URL matches", () => {
    const w = worker();
    for (const sender of ["https://other.test", "null", ""]) {
      w.hint(cover, index, sender);
      w.visit();
    }
    expect(w.fetch).not.toHaveBeenCalled();
  });

  it("rejects unrelated senders, paths, query strings and stale predictions", () => {
    const w = worker();
    w.hint(cover, origin + "/admin");
    for (const path of [url, "/api/mcp", cover + "?x", cover.replace("768", "300"), cover.replace("cover", "..")]) {
      w.hint(path);
      w.visit();
    }
    w.hint();
    for (const target of [index + "/article", index + "?page=2", origin + "/admin"]) w.visit("a", target);
    w.visit("", index);
    w.visit("a", index, "no-store");
    w.advance(60001);
    w.visit();
    expect(w.fetch).not.toHaveBeenCalled();
  });

  it("bounds speculative work and lets the browser handle explicit validation and late requests", () => {
    const w = worker();
    w.hint();
    for (const client of ["a", "b", "c", "d", "e"]) w.visit(client);
    expect(w.fetch).toHaveBeenCalledTimes(4);
    expect(w.image("a", { headers: new Headers({ Range: "bytes=0-1" }) })).toBeUndefined();
    expect(w.image("b", { cache: "reload" })).toBeUndefined();
    expect(w.image("c", { headers: new Headers({ "If-None-Match": "*" }) })).toBeUndefined();
    w.advance(1501);
    expect(w.image("d")).toBeUndefined();
  });

  it("falls back to the actual request on withdrawal, incompatible responses or network failure", async () => {
    for (const denied of [{ status: 404 }, { status: 200, url, headers: new Headers() }, null]) {
      const w = worker();
      w.hint();
      if (denied) w.fetch.mockResolvedValueOnce(denied);
      else w.fetch.mockRejectedValueOnce(new Error("offline"));
      w.fetch.mockResolvedValueOnce({ status: 404 });
      w.visit();
      await expect(w.image()).resolves.toEqual({ status: 404 });
      expect(w.fetch.mock.calls[1][0]).toMatchObject({ url, destination: "image" });
    }
  });
});
