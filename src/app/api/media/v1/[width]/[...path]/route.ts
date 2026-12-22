import { createHash } from "node:crypto";
import { getAssetDeliveryRecord, getAssetStorageProvider } from "@/modules/assets/assets.service";
import { readBounded, makeVariant, variantKey, VARIANTS } from "@/modules/assets/derivatives";
import type { Asset } from "@/modules/assets/assets.types";
import type { StorageProvider } from "@/modules/assets/storage-provider";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
type Context = { params: Promise<{ width: string; path: string[] }> };
type ImageResult = { data: Buffer; source: "stored" | "generated" | "original" };
const pending = new Map<string, Promise<ImageResult>>();
const hot = new Map<string, Buffer>();
let bytes = 0;

function remember(key: string, buffer: Buffer) {
  if (buffer.length > 1024 * 1024 || hot.has(key)) return;
  hot.set(key, buffer);
  bytes += buffer.length;
  while (bytes > 12 * 1024 * 1024 || hot.size > 128) {
    const oldest = hot.keys().next().value!;
    bytes -= hot.get(oldest)!.length;
    hot.delete(oldest);
  }
}

async function load(provider: StorageProvider, asset: Pick<Asset, "storageKey">, key: string, width: number | "social"): Promise<ImageResult> {
  try {
    return { data: await readBounded(provider, key), source: "stored" };
  } catch {
    // Existing posts predate derivatives. Generate only the requested, fixed size.
    const source = await readBounded(provider, asset.storageKey);
    const data = await makeVariant(source, width).catch(() => null);
    if (!data) return { data: source, source: "original" };
    // A competing instance can win the immutable put. Never overwrite the source.
    await provider.upload({ storageKey: key, buffer: data, mimeType: width === "social" ? "image/jpeg" : "image/webp" }).catch(() => undefined);
    return { data, source: "generated" };
  }
}

function missing() {
  return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(request: Request, context: Context) {
  try {
    const { width: raw, path } = await context.params;
    const width = VARIANTS.find(w => String(w) === raw);
    if (!width || path.length !== 3 || path[0] !== "posts" || path.some(p => !p || p.includes("/")) ||
        !/^(?:\?dpl=dpl_[a-zA-Z0-9_-]+)?$/.test(new URL(request.url).search)) return missing();

    // Never cache the decision. Even a conditional GET must check the live publication time,
    // owning post and active reference before consulting validators or cached bytes.
    const record = await getAssetDeliveryRecord(path);
    if (!record?.published || !record.referenced || record.asset.postId !== path[1]) return missing();
    const { asset } = record;
    const provider = getAssetStorageProvider(asset.storageProvider);
    if (!provider?.read || provider.name !== asset.storageProvider) return missing();
    const key = variantKey(asset, width);
    const etag = 'W/"' + createHash("sha256").update(key).digest("hex") + '"';
    const headers = new Headers({
      "Cache-Control": "private, no-cache, must-revalidate",
      "X-Content-Type-Options": "nosniff",
      "ETag": etag,
    });
    const mark = (source: string) => {
      headers.set("X-Media-Cache", source);
      headers.set("Server-Timing", `media;desc="${source}"`);
    };
    if (process.env.RESPONSIVE_MEDIA_ENABLED === "false") {
      headers.set("Cache-Control", "private, no-store");
      mark("original");
      headers.delete("ETag");
      headers.set("Content-Type", asset.mimeType);
      return new Response(new Uint8Array(await readBounded(provider, asset.storageKey)), { headers });
    }
    if (request.headers.get("if-none-match")?.split(",").some(tag => tag.trim() === etag)) {
      mark("revalidated");
      return new Response(null, { status: 304, headers });
    }
    const cached = hot.get(key);
    let data: Buffer;
    if (cached) {
      data = cached;
      mark("memory");
    } else {
      let work = pending.get(key);
      if (!work) {
        work = load(provider, asset, key, width).finally(() => pending.delete(key));
        pending.set(key, work);
      }
      const result = await work;
      data = result.data;
      mark(result.source);
      if (result.source === "original") {
        headers.set("Content-Type", asset.mimeType);
        headers.delete("ETag");
        headers.set("Cache-Control", "private, no-store");
      } else remember(key, data);
    }
    if (!headers.has("Content-Type")) headers.set("Content-Type", width === "social" ? "image/jpeg" : "image/webp");
    return new Response(new Uint8Array(data), { headers });
  } catch {
    return missing();
  }
}
