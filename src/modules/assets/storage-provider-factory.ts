import {
  readBlobReadWriteToken,
  readBlobStoreId,
  readEnv,
  readUploadProvider,
  type UploadProviderName,
} from "@/lib/env";
import { LocalStorageProvider } from "./local-storage-provider";
import type { StorageProvider } from "./storage-provider";
import { VercelBlobStorageProvider } from "./vercel-blob-storage-provider";

export function resolveUploadProviderName(
  raw = readUploadProvider()
): UploadProviderName {
  const value = (raw ?? "local").toLowerCase();
  if (value === "local" || value === "vercel-blob" || value === "vercel-blob-private") {
    return value;
  }
  throw new Error(
    `Unsupported UPLOAD_PROVIDER "${raw}". Expected "local", "vercel-blob", or "vercel-blob-private".`
  );
}

export function createStorageProvider(providerName?: UploadProviderName): StorageProvider {
  const name = providerName ?? resolveUploadProviderName();

  if (name === "local") {
    return new LocalStorageProvider();
  }

  if (name === "vercel-blob-private") {
    const privateToken = readEnv("BLOB_PRIVATE_READ_WRITE_TOKEN");
    if (!privateToken) throw new Error("BLOB_PRIVATE_READ_WRITE_TOKEN is required for vercel-blob-private");
    return new VercelBlobStorageProvider(privateToken, "private");
  }

  const token = readBlobReadWriteToken();
  if (token) return new VercelBlobStorageProvider(token);

  const storeId = readBlobStoreId();
  if (storeId) return new VercelBlobStorageProvider({ storeId });

  throw new Error("BLOB_READ_WRITE_TOKEN or BLOB_STORE_ID with Vercel OIDC is required for vercel-blob");
}
