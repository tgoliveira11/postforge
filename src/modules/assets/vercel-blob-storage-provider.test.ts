import { beforeEach, describe, expect, it, vi } from "vitest";

const { putMock, delMock, getMock } = vi.hoisted(() => ({
  putMock: vi.fn(),
  delMock: vi.fn(),
  getMock: vi.fn(),
}));

vi.mock("@vercel/blob", () => ({
  put: putMock,
  del: delMock,
  get: getMock,
}));

import { VercelBlobStorageProvider } from "@/modules/assets/vercel-blob-storage-provider";

describe("VercelBlobStorageProvider", () => {
  beforeEach(() => {
    putMock.mockReset();
    delMock.mockReset();
    getMock.mockReset();
  });

  it("requires a token at construction", () => {
    expect(() => new VercelBlobStorageProvider("")).toThrow(/BLOB_READ_WRITE_TOKEN/);
  });

  it("uploads with public access and returns Blob URL metadata", async () => {
    putMock.mockResolvedValue({
      pathname: "posts/post-1/photo.png",
      url: "https://abc.public.blob.vercel-storage.com/posts/post-1/photo.png",
    });

    const provider = new VercelBlobStorageProvider("test-token");
    const result = await provider.upload({
      storageKey: "posts/post-1/photo.png",
      buffer: Buffer.from("image-bytes"),
      mimeType: "image/png",
    });

    expect(putMock).toHaveBeenCalledWith(
      "posts/post-1/photo.png",
      expect.any(Buffer),
      expect.objectContaining({
        access: "public",
        contentType: "image/png",
        token: "test-token",
        addRandomSuffix: false,
      })
    );
    expect(result).toEqual({
      storageKey: "posts/post-1/photo.png",
      publicUrl: "https://abc.public.blob.vercel-storage.com/posts/post-1/photo.png",
    });
    expect(provider.name).toBe("vercel-blob");
  });

  it("rejects path traversal in storage keys", async () => {
    const provider = new VercelBlobStorageProvider("test-token");
    await expect(
      provider.upload({
        storageKey: "../outside.png",
        buffer: Buffer.from("x"),
        mimeType: "image/png",
      })
    ).rejects.toThrow(/Invalid storage key/);
    expect(putMock).not.toHaveBeenCalled();
  });

  it("deletes blobs by storage key", async () => {
    const provider = new VercelBlobStorageProvider("test-token");
    await provider.delete("posts/post-1/photo.png");
    expect(delMock).toHaveBeenCalledWith("posts/post-1/photo.png", {
      token: "test-token",
    });
  });

  it("passes the configured OIDC store to upload and delete without a static token", async () => {
    const storageKey = "posts/post-1/photo.png";
    putMock.mockResolvedValue({ pathname: storageKey, url: "https://example.com/photo.png" });
    const provider = new VercelBlobStorageProvider({ storeId: "store_demo" });
    await provider.upload({ storageKey, buffer: Buffer.from("image"), mimeType: "image/png" });
    await provider.delete(storageKey);

    expect(putMock).toHaveBeenCalledWith(storageKey, expect.any(Buffer), {
      access: "public",
      addRandomSuffix: false,
      contentType: "image/png",
      storeId: "store_demo",
    });
    expect(delMock).toHaveBeenCalledWith(storageKey, { storeId: "store_demo" });
    expect(() => new VercelBlobStorageProvider({ storeId: "" })).toThrow(/BLOB_STORE_ID/);
  });

  it("returns only the authorized app URL for a private upload and reads without Blob caching", async () => {
    const storageKey = "posts/post-1/photo.png";
    const stream = new ReadableStream<Uint8Array>();
    const provider = new VercelBlobStorageProvider("private-fixture-token", "private");
    putMock.mockResolvedValue({ pathname: storageKey, url: "https://private-origin.invalid/photo.png" });
    getMock.mockResolvedValue({ stream });
    const uploaded = await provider.upload({ storageKey, buffer: Buffer.from("image"), mimeType: "image/png" });
    expect(uploaded.publicUrl).toBe("/api/assets/posts/post-1/photo.png");
    expect(putMock).toHaveBeenCalledWith(storageKey, expect.any(Buffer), expect.objectContaining({
      access: "private",
    }));
    await expect(provider.read(storageKey)).resolves.toBe(stream);
    expect(getMock).toHaveBeenCalledWith(storageKey, { access: "private", token: "private-fixture-token", useCache: false });
  });

  it("fails closed if private credentials are missing or the blob has no stream", async () => {
    expect(() => new VercelBlobStorageProvider({ storeId: "public-store" }, "private")).toThrow(/dedicated/);
    await expect(new VercelBlobStorageProvider("public-token").read("posts/post-1/missing.png"))
      .rejects.toThrow(/only serves private/);
    const privateProvider = new VercelBlobStorageProvider("private-token", "private");
    getMock.mockResolvedValue(null);
    await expect(privateProvider.read("posts/post-1/missing.png")).rejects.toThrow(/not found/);
  });

  it("does not derive public URLs from storage keys", () => {
    const provider = new VercelBlobStorageProvider("test-token");
    expect(() => provider.getPublicUrl("posts/post-1/photo.png")).toThrow(/upload time/);
  });
});
