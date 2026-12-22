import { beforeEach, describe, expect, it, vi } from "vitest";
import { ForbiddenError } from "@/lib/errors";

const { findAssetDeliveryRecord, requireAdminApiSession, read, getBlob } = vi.hoisted(() => ({
  findAssetDeliveryRecord: vi.fn(),
  requireAdminApiSession: vi.fn(),
  read: vi.fn(),
  getBlob: vi.fn(),
}));

const readCatalog = vi.hoisted(() => vi.fn());
vi.mock("@/modules/public/catalog", () => ({ readCatalog }));
vi.mock("@/modules/assets/assets.repository", () => ({ findAssetDeliveryRecord }));
vi.mock("@/modules/admin/authorization", () => ({ requireAdminApiSession }));
vi.mock("@vercel/blob", () => ({ get: getBlob, put: vi.fn(), del: vi.fn() }));
vi.mock("@/modules/assets/local-storage-provider", () => ({
  LocalStorageProvider: class {
    readonly name = "local";
    read = read;
  },
}));

import { GET } from "@/app/api/assets/[...path]/route";

const postId = "00000000-0000-4000-8000-000000000001";
const path = ["posts", postId, "photo.png"];
const asset = { mimeType: "image/png", storageProvider: "local", storageKey: path.join("/") };

function requestAsset(segments = path) {
  return GET(new Request("http://localhost/api/assets"), {
    params: Promise.resolve({ path: segments }),
  });
}

describe("assets route authorization", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    requireAdminApiSession.mockRejectedValue(new ForbiddenError("Admin access required"));
    read.mockResolvedValue(Buffer.from("bytes"));
  });

  it("rejects invalid paths and files without registered asset metadata", async () => {
    expect((await requestAsset(["..", "secret.txt"])).status).toBe(404);
    expect(findAssetDeliveryRecord).not.toHaveBeenCalled();
    expect((await requestAsset()).status).toBe(404);
    expect(read).not.toHaveBeenCalled();
  });

  it("rejects anonymous requests for draft assets before attempting storage I/O", async () => {
    findAssetDeliveryRecord.mockResolvedValue({ asset, published: false });
    const response = await requestAsset();
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(read).not.toHaveBeenCalled();
    expect(getBlob).not.toHaveBeenCalled();
  });

  it("serves drafts to an authorized admin without caching", async () => {
    findAssetDeliveryRecord.mockResolvedValue({ asset, published: false });
    requireAdminApiSession.mockResolvedValue({ user: { id: "admin" } });
    const response = await requestAsset();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(await response.text()).toBe("bytes");
  });

  it("rechecks active references even while the owning post stays published", async () => {
    findAssetDeliveryRecord.mockResolvedValue({ asset, published: true, referenced: false });
    expect((await requestAsset()).status).toBe(404);
    expect(read).not.toHaveBeenCalled();
    requireAdminApiSession.mockResolvedValue({ user: { id: "admin" } });
    expect((await requestAsset()).status).toBe(200);
  });

  it("requires a current catalog cover matching the requested file and its owner", async () => {
    vi.stubEnv("READER_CATALOG", "true");
    try {
      const media = { ...asset, id: "cover", postId, publicUrl: "/api/assets/" + asset.storageKey };
      const card = { post: { id: postId, coverAssetId: media.id }, coverAsset: media };
      readCatalog.mockResolvedValueOnce({ media: [media], cards: [card] })
        .mockResolvedValueOnce({ media: [media], cards: [{ ...card, post: { id: "other", coverAssetId: media.id } }] })
        .mockResolvedValueOnce(undefined);
      expect((await requestAsset()).status).toBe(200);
      expect(findAssetDeliveryRecord).not.toHaveBeenCalled();
      expect((await requestAsset()).status).toBe(404);
      expect((await requestAsset()).status).toBe(404);
      expect(findAssetDeliveryRecord).toHaveBeenCalledTimes(2);
      expect(read).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("serves published local assets without authentication and checks status on each request", async () => {
    findAssetDeliveryRecord
      .mockResolvedValueOnce({ asset, published: true, referenced: true })
      .mockResolvedValueOnce({ asset, published: false });

    const published = await requestAsset();
    expect(published.status).toBe(200);
    expect(published.headers.get("cache-control")).toBe("private, no-store");
    expect(requireAdminApiSession).not.toHaveBeenCalled();
    expect((await requestAsset()).status).toBe(404);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("serves published private Blob assets without exposing their backing URL", async () => {
    vi.stubEnv("BLOB_PRIVATE_READ_WRITE_TOKEN", "mock-private-token");
    vi.stubEnv("VERCEL_OIDC_TOKEN", "");
    try {
      findAssetDeliveryRecord.mockResolvedValue({
        asset: { ...asset, storageProvider: "vercel-blob-private", publicUrl: "/api/assets/" + path.join("/") },
        published: true, referenced: true,
      });
      getBlob.mockResolvedValue({ stream: new Response("blob bytes").body });
      const response = await requestAsset();
      expect(response.status).toBe(200);
      expect(response.headers.get("location")).toBeNull();
      expect(await response.text()).toBe("blob bytes");
      expect(getBlob).toHaveBeenCalledWith(path.join("/"), {
        access: "private",
        useCache: false,
        token: "mock-private-token",
      });
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
