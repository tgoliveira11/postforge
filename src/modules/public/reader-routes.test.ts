import { randomUUID } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import * as catalog from "./catalog";
import * as store from "./catalog-store";
import { decodeRoutes, lookupAlias, missingTopic, prepareRoutes } from "./reader-routes";

const mocks = vi.hoisted(() => ({ guarded: vi.fn(), limit: vi.fn() }));
vi.mock("@/modules/redirects/redirect-index", () => ({ guardedRedirects: mocks.guarded }));
vi.mock("@/db/get-db", () => ({
  publisherDb: () => ({ select: () => ({ from: () => ({ limit: mocks.limit }) }) }),
}));

const namespace = randomUUID();
const generation = randomUUID();
const target = { namespace, file: "fixture", url: "" };
const data = { cards: [], settings: [], media: [], tags: [], categories: [] };

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

it("only trusts a current complete route projection, including empty topics", async () => {
  expect(await lookupAlias("/old")).toBeUndefined();
  vi.stubEnv("READER_PREPARE_ON_WRITE", "true");
  vi.stubEnv("READER_REDIRECT_INDEX", "true");
  const primary = vi.spyOn(catalog, "readSnapshot").mockResolvedValue({ generation, data });
  vi.spyOn(store, "catalogBinding").mockReturnValue(target);
  vi.spyOn(catalog, "parseSnapshot").mockReturnValue({ generation, data });
  const read = vi.spyOn(store, "readObject").mockResolvedValue({ body: "", etag: "" });
  const save = vi.spyOn(store, "saveCompanion").mockResolvedValue("saved");
  mocks.guarded.mockResolvedValue(true);
  mocks.limit
    .mockResolvedValueOnce([{ slug: "empty" }])
    .mockResolvedValueOnce([{ slug: "guides" }])
    .mockResolvedValueOnce([
      { path: "/old", to: "/blog/new" },
      { path: "/unsafe", to: "//other.example" },
    ]);
  await prepareRoutes(generation);
  const body = save.mock.calls[0][1];
  expect(body).not.toContain("empty");
  expect(body).not.toContain("other.example");
  expect(decodeRoutes(body, randomUUID(), generation)).toBeUndefined();
  expect(decodeRoutes(body, namespace, randomUUID())).toBeUndefined();
  expect(decodeRoutes(body.replace("/blog/new", "/blog/bad"), namespace, generation)).toBeUndefined();
  read.mockResolvedValue({ body, etag: "" });
  expect(await lookupAlias("/old")).toEqual({ targetPath: "/blog/new" });
  expect(await lookupAlias("/unsafe")).toBeUndefined();
  expect(await lookupAlias("/absent")).toBeNull();
  expect(await missingTopic("tags", "empty")).toBe(false);
  expect(await missingTopic("categories", "absent")).toBe(true);
  primary.mockResolvedValueOnce(undefined).mockResolvedValueOnce({ generation: randomUUID(), data });
  expect(await lookupAlias("/old")).toBeUndefined();
  expect(await missingTopic("tags", "absent")).toBe(false);
  read.mockRejectedValueOnce(Error("offline"));
  expect(await lookupAlias("/old")).toBeUndefined();
});

it("never projects unguarded aliases or promotes a superseded index", async () => {
  vi.stubEnv("READER_PREPARE_ON_WRITE", "true");
  vi.stubEnv("READER_REDIRECT_INDEX", "true");
  vi.spyOn(store, "catalogBinding").mockReturnValue(target);
  vi.spyOn(catalog, "parseSnapshot")
    .mockReturnValueOnce(undefined)
    .mockReturnValue({ generation, data });
  vi.spyOn(catalog, "readSnapshot").mockResolvedValue({ generation, data });
  const read = vi.spyOn(store, "readObject").mockResolvedValue({ body: "", etag: "" });
  const save = vi.spyOn(store, "saveCompanion").mockResolvedValue("saved");
  mocks.guarded.mockResolvedValue(false);
  mocks.limit.mockResolvedValue([]);
  await prepareRoutes(generation);
  expect(save).not.toHaveBeenCalled();
  await prepareRoutes(generation);
  read.mockResolvedValue({ body: save.mock.calls[0][1], etag: "" });
  expect(await lookupAlias("/old")).toBeUndefined();
  expect(mocks.limit).toHaveBeenCalledTimes(4);
});
