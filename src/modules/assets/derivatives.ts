import { createHash } from "node:crypto";
import sharp from "sharp";
import type { Asset } from "./assets.types";
import type { StorageProvider } from "./storage-provider";

export const VARIANT_WIDTHS = [480, 768, 1200] as const;
export const VARIANTS = [...VARIANT_WIDTHS, "social"] as const;
type Size = number | "social";
const mimeType = (width: Size) => width === "social" ? "image/jpeg" : "image/webp";
const allowedWidths = new Set<number>(VARIANT_WIDTHS);

// Bump the namespace whenever encoding or sizing changes. Never reuse a public
// upload path or put a user-controlled filename in a derived object key.
export function variantKey(asset: Pick<Asset, "id" | "hash">, width: Size): string {
  const digest = asset.hash ?? "legacy";
  if ((width !== "social" && !allowedWidths.has(width)) || !/^[a-z0-9-]+$/i.test(asset.id) || !/^[a-z0-9_-]+$/i.test(digest)) {
    throw new Error("Invalid image derivative key");
  }
  return `derivatives/webp-v1/${asset.id}/${digest}/${width === "social" ? "social.jpg" : width + ".webp"}`;
}

const maxBytes = 16 * 1024 * 1024;
const decoder = { limitInputPixels: 16_000_000, failOn: "warning" } as const;

export async function stillImage(source: Buffer) {
  if (!source.length || source.length > maxBytes) return null;
  // Never pass arbitrary markup to libvips. Some decoders expose APNG as a
  // single frame, so inspect the animation control chunk before conversion.
  const signature = source.subarray(0, 12).toString("hex");
  if (!/^(ffd8ff|89504e470d0a1a0a|47494638(?:37|39)61|52494646.{8}57454250)/.test(signature)) return null;
  if (signature.startsWith("89504e47")) {
    for (let offset = 8; offset + 8 <= source.length; offset += 12 + source.readUInt32BE(offset)) {
      const type = source.toString("ascii", offset + 4, offset + 8);
      if (type === "acTL") return null;
      if (type === "IDAT") break;
    }
  }
  const metadata = await sharp(source, decoder).metadata();
  return (metadata.pages ?? 1) === 1 ? metadata.autoOrient : null;
}

async function encode(source: Buffer, width: Size) {
  if (width === "social") return sharp(source, decoder).autoOrient().flatten({ background: "#fff" })
    .resize({ width: 1200, withoutEnlargement: true }).jpeg({ quality: 84 }).timeout({ seconds: 5 }).toBuffer();
  return sharp(source, decoder).autoOrient().resize({ width, withoutEnlargement: true })
    .webp({ quality: 80 }).timeout({ seconds: 5 }).toBuffer();
}

export async function makeVariant(source: Buffer, width: Size): Promise<Buffer | null> {
  try {
    if ((width !== "social" && !allowedWidths.has(width)) || !(await stillImage(source))) return null;
    return await encode(source, width);
  } catch {
    // Oversized, corrupt or unsupported originals must still be deliverable.
    return null;
  }
}

function eligible(provider: StorageProvider, asset: Asset) {
  return provider.name === asset.storageProvider &&
    (provider.name === "local" || provider.name === "vercel-blob-private");
}

export async function ensureVariants(provider: StorageProvider, asset: Asset, source: Buffer): Promise<void> {
  if (!eligible(provider, asset) || !(await stillImage(source))) return;
  // Bound decoder concurrency per upload. One failed write must not prevent
  // the other widths from being populated or the original from being used.
  const failures: unknown[] = [];
  for (const width of VARIANTS) {
    try {
      const buffer = await encode(source, width);
      await provider.upload({ storageKey: variantKey(asset, width), buffer, mimeType: mimeType(width) });
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length) throw new AggregateError(failures, "Image derivative upload failed");
}

export async function deleteVariants(provider: StorageProvider, asset: Asset): Promise<void> {
  if (!eligible(provider, asset)) return;
  await Promise.all(VARIANTS.map(async width => provider.delete(variantKey(asset, width))));
}

export async function readBounded(provider: StorageProvider, key: string): Promise<Buffer> {
  if (!provider.read) throw new Error("Image storage is not readable");
  const value = await provider.read(key);
  if (Buffer.isBuffer(value)) {
    if (value.length > maxBytes) throw new Error("Image exceeds size limit");
    return value;
  }
  const reader = value.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) return Buffer.concat(chunks, total);
      total += chunk.value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error("Image exceeds size limit");
      }
      chunks.push(chunk.value);
    }
  } finally {
    reader.releaseLock();
  }
}

/** Publication requires readable objects, not just successful PUT responses. */
export async function requireVariants(asset: Asset, provider: StorageProvider): Promise<void> {
  if (!eligible(provider, asset)) throw new Error("Private image storage required");
  const source = await readBounded(provider, asset.storageKey);
  if (asset.hash && createHash("sha256").update(source).digest("hex") !== asset.hash) {
    throw new Error("Image checksum mismatch");
  }
  const dimensions = await stillImage(source);
  if (!dimensions) throw new Error("Unsupported or animated image");
  for (const width of VARIANTS) {
    const key = variantKey(asset, width);
    let buffer: Buffer;
    try {
      buffer = await readBounded(provider, key);
    } catch {
      const replacement = await encode(source, width);
      // A concurrent publisher may have filled this immutable slot first.
      await provider.upload({ storageKey: key, buffer: replacement, mimeType: mimeType(width) }).catch(() => undefined);
      buffer = await readBounded(provider, key);
    }
    if (width !== "social" && buffer.toString("ascii", 8, 12) !== "WEBP") throw new Error("Invalid image derivative");
    const image = sharp(buffer, decoder);
    const metadata = await image.metadata();
    const expectedWidth = Math.min(width === "social" ? 1200 : width, dimensions.width);
    const expectedHeight = Math.max(1, Math.round(dimensions.height * expectedWidth / dimensions.width));
    if (metadata.format !== (width === "social" ? "jpeg" : "webp") || (metadata.pages ?? 1) !== 1 ||
        metadata.width !== expectedWidth || Math.abs(metadata.height - expectedHeight) > 1) {
      throw new Error("Invalid image derivative");
    }
    // Metadata alone accepts some truncated files. Force a complete decode.
    await image.timeout({ seconds: 5 }).raw().toBuffer();
  }
}
