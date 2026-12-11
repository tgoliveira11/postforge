import { del, get, put } from "@vercel/blob";
import { assertSafeStorageKey } from "@/modules/assets/assets.validation";
import { buildAssetDeliveryUrl } from "./storage-keys";
import type { StorageProvider, StorageUploadInput, StorageUploadResult } from "./storage-provider";

export class VercelBlobStorageProvider implements StorageProvider {
  readonly name: "vercel-blob" | "vercel-blob-private";

  private readonly credentials: { token: string } | { storeId: string };

  constructor(
    credentials: string | { storeId: string },
    private readonly access: "public" | "private" = "public"
  ) {
    this.name = access === "private" ? "vercel-blob-private" : "vercel-blob";
    if (access === "private" && typeof credentials !== "string") {
      throw new Error("Private Blob requires a dedicated store token");
    }
    if (typeof credentials === "string" && credentials.trim()) {
      this.credentials = { token: credentials.trim() };
    } else if (typeof credentials !== "string" && credentials.storeId.trim()) {
      // Resolve the OIDC token in the Blob SDK at request time.
      this.credentials = { storeId: credentials.storeId.trim() };
    } else {
      throw new Error("BLOB_READ_WRITE_TOKEN or BLOB_STORE_ID with Vercel OIDC is required for vercel-blob");
    }
  }

  async upload(input: StorageUploadInput): Promise<StorageUploadResult> {
    assertSafeStorageKey(input.storageKey);

    const blob = await put(input.storageKey, input.buffer, {
      access: this.access,
      contentType: input.mimeType,
      ...this.credentials,
      addRandomSuffix: false,
    });

    return {
      storageKey: blob.pathname,
      publicUrl: this.access === "private" ? buildAssetDeliveryUrl(blob.pathname) : blob.url,
    };
  }

  async read(storageKey: string): Promise<ReadableStream<Uint8Array>> {
    assertSafeStorageKey(storageKey);
    if (this.access !== "private") throw new Error("This route only serves private Blob objects");
    const result = await get(storageKey, { ...this.credentials, access: "private", useCache: false });
    if (!result?.stream) throw new Error("Blob not found");
    return result.stream;
  }

  async delete(storageKey: string): Promise<void> {
    assertSafeStorageKey(storageKey);
    await del(storageKey, this.credentials);
  }

  getPublicUrl(): string {
    throw new Error(
      "Vercel Blob public URLs are assigned at upload time; use the stored asset publicUrl"
    );
  }
}
