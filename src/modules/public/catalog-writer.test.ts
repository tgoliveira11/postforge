import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { catalogTransaction, catalogWrite } from "./catalog-writer";

const mocks = vi.hoisted(() => {
  const tx = { execute: vi.fn() };
  const run = async (callback: (value: typeof tx) => Promise<unknown>) => callback(tx);
  return {
    db: { transaction: vi.fn(run), select: vi.fn() },
    writer: { transaction: vi.fn(run), select: vi.fn() },
    tx, catalogBinding: vi.fn(), replaceObject: vi.fn(), loadCatalogData: vi.fn(),
  };
});
vi.mock("@/db/get-db", () => ({ db: mocks.db, publisherDb: () => mocks.writer }));
vi.mock("./catalog-store", () => mocks);
vi.mock("./public-posts.repository", () => mocks);
vi.mock("./catalog", () => ({
  settingKeys: ["title"], digest: () => "digest", encodeCatalog: (body: string) => body,
  catalogSchema: { parse: (data: unknown) => data },
}));

const companions = vi.hoisted(() => ({ prepareRoutes: vi.fn(), articleRows: vi.fn(), prepareMedia: vi.fn() }));
vi.mock("./reader-routes", () => companions);
vi.mock("./article-snapshot", () => companions);
vi.mock("./media-index", () => companions);

const { db, writer, tx, catalogBinding, replaceObject, loadCatalogData } = mocks;
const write = vi.fn(async () => "saved");
const target = { url: "private://catalog", namespace: "test" };

function prepare({ guards = 6, binding = target.url, stale = false, future = false } = {}) {
  tx.execute.mockResolvedValueOnce([]).mockResolvedValueOnce([{ n: guards }])
    .mockResolvedValueOnce(binding ? [{ binding }] : []).mockResolvedValueOnce([])
    .mockResolvedValueOnce([]).mockImplementationOnce(async () => [
      { generation: stale ? "newer" : JSON.parse(replaceObject.mock.calls[0][1]).generation },
    ]);
  const cover = { id: "a", postId: "1", storageKey: "posts/1/a" };
  const foreign = { id: "b", postId: "2", storageKey: "posts/1/b" };
  loadCatalogData.mockResolvedValue({
    cards: [cover, foreign].map(m => ({
      post: { id: m.postId }, coverAsset: { id: m.id, publicUrl: "/api/assets/" + m.storageKey },
    })), tags: [], categories: [],
  });
  writer.select.mockReturnValueOnce({ from: () => ({ where: () => ({ limit: () => future ? [{}] : [] }) }) })
    .mockReturnValueOnce({ from: () => ({ where: () => [] }) })
    .mockReturnValueOnce({ from: () => ({ innerJoin: () => ({ where: () => [
      cover, foreign, { ...cover, id: "wrong" }, { ...cover, postId: "missing" },
      { ...cover, storageKey: "posts/1/other" },
    ] }) }) });
  return cover;
}

describe("catalog writes", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("READER_CATALOG", "true");
    catalogBinding.mockReturnValue(target);
    replaceObject.mockResolvedValue("fence");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("uses the original client and transaction when disabled", async () => {
    vi.stubEnv("READER_CATALOG", "off");
    expect(await catalogWrite(write)).toBe("saved");
    expect(write).toHaveBeenCalledWith(db);
    expect(await catalogTransaction(write)).toBe("saved");
    expect(db.transaction).toHaveBeenCalledWith(write);
    expect(writer.transaction).not.toHaveBeenCalled();
  });

  it("rejects missing storage before acquiring a lock", async () => {
    catalogBinding.mockReturnValue(null);
    await expect(catalogWrite(write)).rejects.toThrow("Missing catalog binding");
    expect(writer.transaction).not.toHaveBeenCalled();
  });

  it.each([
    [{ guards: 5 }, "Missing catalog guards"],
    [{ binding: "" }, "Catalog binding mismatch"],
    [{ binding: "other" }, "Catalog binding mismatch"],
  ] as const)("rejects invalid prerequisites %o", async (options, message) => {
    prepare(options);
    await expect(catalogTransaction(write)).rejects.toThrow(message);
    expect(replaceObject).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });

  it("requires a successful pending write before commit", async () => {
    prepare();
    replaceObject.mockRejectedValueOnce(Error("offline"));
    await expect(catalogWrite(write)).rejects.toThrow("offline");
    expect(write).toHaveBeenCalledWith(tx);
  });

  it("promotes only matching covers using the pending fence", async () => {
    const cover = prepare();
    expect(await catalogWrite(write)).toBe("saved");
    expect(write).toHaveBeenCalledWith(tx);
    const pending = JSON.parse(replaceObject.mock.calls[0][1]);
    expect(pending.state).toBe("pending");
    const [location, body, fence] = replaceObject.mock.calls[1];
    expect(location).toEqual(target);
    expect(fence).toBe("fence");
    const ready = JSON.parse(body);
    expect(ready).toMatchObject({ ...pending, state: "ready", digest: "digest" });
    expect(JSON.parse(ready.payload).media).toEqual([cover]);
  });

  it.each([true, false])("prepares enabled companions after promotion without replay (media=%s)", async enabled => {
    prepare();
    vi.stubEnv("READER_PREPARE_ON_WRITE", "true");
    vi.stubEnv("READER_ARTICLES", String(enabled));
    vi.stubEnv("READER_INLINE_MEDIA", String(enabled));
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    if (enabled) companions.prepareMedia.mockRejectedValueOnce(Error("offline"));
    expect(await catalogTransaction(write)).toBe("saved");
    const { generation } = JSON.parse(replaceObject.mock.calls[1][1]);
    expect(companions.prepareRoutes).toHaveBeenCalledWith(generation);
    expect(companions.articleRows).toHaveBeenCalledTimes(Number(enabled));
    expect(companions.prepareMedia).toHaveBeenCalledTimes(Number(enabled));
    expect(warning).toHaveBeenCalledTimes(Number(enabled));
    expect(write).toHaveBeenCalledOnce();
  });

  it("never promotes a superseded generation", async () => {
    catalogBinding.mockReturnValue({ file: "catalog", namespace: "test" });
    prepare({ binding: "catalog", stale: true });
    expect(await catalogTransaction(write)).toBe("saved");
    expect(writer.transaction).toHaveBeenCalledTimes(2);
    expect(replaceObject).toHaveBeenCalledTimes(1);
  });

  it.each([true, false])("keeps future or oversized catalogs pending (future=%s)", async future => {
    prepare({ future });
    loadCatalogData.mockResolvedValue({ cards: Array(1001) });
    expect(await catalogWrite(write)).toBe("saved");
    expect(writer.select).toHaveBeenCalledTimes(future ? 1 : 2);
    expect(replaceObject).toHaveBeenCalledTimes(1);
  });

  it("does not retry committed writes after failed promotion", async () => {
    prepare();
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    replaceObject.mockResolvedValueOnce("fence").mockRejectedValueOnce(Error("offline"));
    expect(await catalogTransaction(write)).toBe("saved");
    expect(write).toHaveBeenCalledTimes(1);
    expect(replaceObject).toHaveBeenCalledTimes(2);
    expect(warning).toHaveBeenCalledOnce();
  });
});
