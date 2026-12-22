import { afterEach, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { digest } from "@/modules/public/catalog";
import * as store from "@/modules/public/catalog-store";
import { absentRedirect, verifyIndex } from "./redirect-index";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });
const namespace = randomUUID();
const generation = randomUUID();
const hashes = [digest("/known")];
const body = JSON.stringify({
  generation, namespace, hashes, digest:digest(JSON.stringify([namespace,generation,hashes])),
});

it("rejects changed, foreign or obsolete redirect inventories", () => {
  expect(verifyIndex(body,generation,namespace)).toEqual(new Set(hashes));
  expect(verifyIndex(body,randomUUID(),namespace)).toBeUndefined();
  expect(verifyIndex(body,generation,randomUUID())).toBeUndefined();
  expect(verifyIndex(body.replace(hashes[0],digest("/wrong")),generation,namespace)).toBeUndefined();
});

it("only skips absent paths with a matching live generation", async () => {
  vi.stubEnv("READER_CATALOG_NAMESPACE",namespace);
  vi.stubEnv("READER_CATALOG","true");
  vi.stubEnv("READER_REDIRECT_INDEX","true");
  vi.stubEnv("READER_CATALOG_READS","true");
  vi.stubEnv("READER_CATALOG_STORE","fixture");
  vi.stubEnv("VERCEL",undefined);
  vi.stubEnv("DATABASE_URL","postgres://127.0.0.1/reader_catalog_test");
  const payload=JSON.stringify({settings:[],cards:[],media:[],tags:[],categories:[]});
  const primary=JSON.stringify({schema:1,state:"ready",generation,namespace,payload,digest:digest(payload)});
  const read=vi.spyOn(store,"readObject").mockImplementation(async target => ({
    body: target.file.endsWith(".redirects") ? body : primary, etag:"fixture",
  }));
  expect(await absentRedirect("/known")).toBe(false);
  expect(await absentRedirect("/missing")).toBe(true);
  read.mockResolvedValueOnce({body:'{"state":"pending"}',etag:"next"});
  expect(await absentRedirect("/missing")).toBe(false);
  vi.stubEnv("READER_REDIRECT_INDEX","off");
  expect(await absentRedirect("/missing")).toBe(false);
});

vi.mock("@/db/get-db", () => ({ db: { execute: vi.fn(), select: vi.fn() } }));

it("only builds an absence index under the SQL fence and the same generation", async () => {
  const { db } = await import("@/db/get-db");
  vi.stubEnv("READER_CATALOG_NAMESPACE", namespace);
  vi.stubEnv("READER_CATALOG", "true");
  vi.stubEnv("READER_CATALOG_READS", "true");
  vi.stubEnv("READER_REDIRECT_INDEX", "true");
  vi.stubEnv("READER_CATALOG_STORE", "fixture");
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("DATABASE_URL", "postgres://127.0.0.1/reader_catalog_test");
  const payload = JSON.stringify({ cards: [], settings: [], media: [], tags: [], categories: [] });
  const primary = JSON.stringify({ schema: 1, state: "ready", generation, namespace, payload, digest: digest(payload) });
  let obsolete = false;
  vi.spyOn(store, "readObject").mockImplementation(async target => {
    if (target.file.endsWith(".redirects")) throw Error("Missing");
    return { body: obsolete ? primary.replace(generation,randomUUID()) : primary, etag: "fixture" };
  });
  const save = vi.spyOn(store, "saveCompanion").mockResolvedValue("fixture");
  vi.mocked(db.execute).mockResolvedValueOnce([{ guarded: false }] as never)
    .mockResolvedValue([{ guarded: true }] as never);
  const limit = vi.fn().mockResolvedValueOnce(Array(10001).fill({ path: "/known" }))
    .mockResolvedValueOnce([{ path: "/known" }])
    .mockImplementationOnce(async () => { obsolete = true; return []; });
  vi.mocked(db.select).mockReturnValue({ from: () => ({ limit }) } as never);
  expect(await absentRedirect("/missing")).toBe(false);
  expect(db.select).not.toHaveBeenCalled();
  expect(await absentRedirect("/missing")).toBe(false);
  expect(await absentRedirect("/missing")).toBe(true);
  expect(await absentRedirect("/missing")).toBe(false);
  expect(save).toHaveBeenCalledTimes(1);
});
