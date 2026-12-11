import { del, put } from "@vercel/blob";
import { assertSafeStorageKey } from "@/modules/assets/assets.validation";
import type { StorageProvider, StorageUploadInput, StorageUploadResult } from "./storage-provider";

export class VercelBlobStorageProvider implements StorageProvider {
  readonly name = "vercel-blob";

  private readonly credentials: { token: string } | { storeId: string };

  constructor(credentials: string | { storeId: string }) {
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
      access: "public",
      contentType: input.mimeType,
      ...this.credentials,
      addRandomSuffix: false,
    });

    return {
      storageKey: blob.pathname,
      publicUrl: blob.url,
    };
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
