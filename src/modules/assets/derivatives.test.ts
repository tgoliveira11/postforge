import { createHash } from "node:crypto";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import type { Asset } from "./assets.types";
import { deleteVariants, ensureVariants, makeVariant, requireVariants, variantKey, VARIANT_WIDTHS } from "./derivatives";
import type { StorageProvider } from "./storage-provider";

const asset = { id: randomUUID(), hash: "a".repeat(64), storageProvider: "vercel-blob-private" } as Asset;
const png = (width: number) => sharp({
  create: { width, height: width / 2, channels: 3, background: "red" },
}).png().toBuffer();

function store(name = asset.storageProvider) {
  return { name, delete: vi.fn(), upload: vi.fn(), getPublicUrl: vi.fn() } satisfies StorageProvider;
}

describe("private WebP derivatives", () => {
  it("separates source versions, assets and widths without relying on filenames", () => {
    const key = variantKey(asset, 480);
    expect(key).toBe(`derivatives/webp-v1/${asset.id}/${asset.hash}/480.webp`);
    expect(variantKey({ ...asset, hash: null }, 480)).not.toBe(key);
    expect(variantKey({ ...asset, id: randomUUID() }, 480)).not.toBe(key);
    expect(variantKey(asset, 768)).not.toBe(key);
    expect(() => variantKey(asset, 100)).toThrow();
    expect(() => variantKey({ ...asset, hash: "../secret" }, 480)).toThrow();
  });

  it("encodes the allowed widths in aspect ratio without enlarging the original", async () => {
    const source = await png(900);
    const provider = store();
    await ensureVariants(provider, asset, source);
    expect(provider.upload).toHaveBeenCalledTimes(4);
    for (const [i, width] of VARIANT_WIDTHS.entries()) {
      const [file] = provider.upload.mock.calls[i];
      expect(file.storageKey).toBe(variantKey(asset, width));
      expect(file.mimeType).toBe("image/webp");
      const expected = Math.min(width, 900);
      expect(await sharp(file.buffer).metadata()).toMatchObject({ format: "webp", width: expected, height: expected / 2 });
    }
    await deleteVariants(provider, asset);
    for (const width of VARIANT_WIDTHS) expect(provider.delete).toHaveBeenCalledWith(variantKey(asset, width));
  });

  it("skips unsupported, corrupt, oversized and animated inputs", async () => {
    const animated = await sharp(Buffer.from([255, 0, 0, 0, 0, 255]), {
      raw: { width: 1, height: 2, pageHeight: 1, channels: 3 },
    }).gif({ delay: [100, 100] }).toBuffer();
    for (const source of [animated, Buffer.from("<svg/>"), Buffer.from("ffd8ff", "hex"),
      Buffer.alloc(0), Buffer.alloc(16 * 1024 * 1024 + 1), Buffer.from("89504e470d0a1a0a6163544c", "hex")]) {
      expect(await makeVariant(source, 480)).toBeNull();
    }
    expect(await makeVariant(await png(10), 250)).toBeNull();
    const provider = store();
    await ensureVariants(provider, asset, animated);
    expect(provider.upload).not.toHaveBeenCalled();
  });

  it("does not use public or mismatched stores, and continues after partial errors", async () => {
    const source = await png(10);
    const provider = store("vercel-blob");
    const legacy = { ...asset, storageProvider: provider.name };
    await ensureVariants(provider, legacy, source);
    await deleteVariants(provider, legacy);
    await ensureVariants(provider, asset, source);
    expect(provider.upload).not.toHaveBeenCalled();
    expect(provider.delete).not.toHaveBeenCalled();
    const local = store("local");
    local.upload.mockRejectedValueOnce(new Error("temporarily unavailable"));
    await expect(ensureVariants(local, { ...asset, storageProvider: "local" }, source)).rejects.toThrow(AggregateError);
    expect(local.upload).toHaveBeenCalledTimes(4);
  });
});

describe("publication derivative checks", () => {
  async function fixture() {
    const source = await png(20);
    const original = { ...asset, storageKey: "posts/test/photo.png", hash: createHash("sha256").update(source).digest("hex") };
    const data = new Map([[original.storageKey, source]]);
    const provider = {
      ...store(),
      read: vi.fn(async (key: string): Promise<Buffer | ReadableStream<Uint8Array>> => {
        const bytes = data.get(key);
        if (!bytes) throw new Error("Not found");
        return bytes;
      }),
    };
    provider.upload.mockImplementation(async ({storageKey, buffer}) => {
      data.set(storageKey, buffer);
      return {storageKey, publicUrl: ""};
    });
    return { source, original, data, provider };
  }

  it("repairs only missing sizes and reads back each encoded object", async () => {
    const { original, provider, data, source } = await fixture();
    provider.read.mockResolvedValueOnce(new ReadableStream({
      start(controller) { controller.enqueue(source); controller.close(); },
    }));
    await requireVariants(original, provider);
    expect(provider.upload).toHaveBeenCalledTimes(4);
    provider.upload.mockClear();
    await requireVariants(original, provider);
    expect(provider.upload).not.toHaveBeenCalled();
    data.delete(variantKey(original, 768));
    await requireVariants(original, provider);
    expect(provider.upload).toHaveBeenCalledTimes(1);
    expect(provider.upload.mock.calls[0][0].storageKey).toBe(variantKey(original, 768));
  });

  it("rejects invalid, mismatched, unreadable and wrongly sized objects", async () => {
    const { original, provider, data, source } = await fixture();
    await expect(requireVariants(original, store("local"))).rejects.toThrow("Private");
    await expect(requireVariants(original, store())).rejects.toThrow("readable");
    await expect(requireVariants({ ...original, hash: "changed" }, provider)).rejects.toThrow("checksum");
    provider.upload.mockRejectedValueOnce(new Error("write failure"));
    await expect(requireVariants(original, provider)).rejects.toThrow("Not found");
    data.set(variantKey(original, 480), source);
    await expect(requireVariants(original, provider)).rejects.toThrow("Invalid image derivative");
    data.set(variantKey(original, 480), await sharp(await png(50)).webp().toBuffer());
    await expect(requireVariants(original, provider)).rejects.toThrow("Invalid image derivative");
    data.set(original.storageKey, Buffer.from("invalid"));
    await expect(requireVariants({...original, hash: null}, provider)).rejects.toThrow("Unsupported");
    const oversized = Buffer.alloc(16 * 1024 * 1024 + 1);
    provider.read.mockResolvedValueOnce(oversized);
    await expect(requireVariants(original, provider)).rejects.toThrow("size limit");
    provider.read.mockResolvedValueOnce(new ReadableStream({
      start(controller) { controller.enqueue(oversized); },
    }));
    await expect(requireVariants(original, provider)).rejects.toThrow("size limit");
  });
});
