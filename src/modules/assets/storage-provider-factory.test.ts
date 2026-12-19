import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LocalStorageProvider } from "@/modules/assets/local-storage-provider";
import {
  createStorageProvider,
  resolveUploadProviderName,
} from "@/modules/assets/storage-provider-factory";
import { VercelBlobStorageProvider } from "@/modules/assets/vercel-blob-storage-provider";

describe("storage provider factory", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("defaults to local provider", () => {
    delete process.env.UPLOAD_PROVIDER;
    const provider = createStorageProvider();
    expect(provider).toBeInstanceOf(LocalStorageProvider);
    expect(provider.name).toBe("local");
  });

  it("returns LocalStorageProvider for UPLOAD_PROVIDER=local", () => {
    process.env.UPLOAD_PROVIDER = "local";
    delete process.env.BLOB_READ_WRITE_TOKEN;
    const provider = createStorageProvider("local");
    expect(provider).toBeInstanceOf(LocalStorageProvider);
  });

  it("returns VercelBlobStorageProvider for UPLOAD_PROVIDER=vercel-blob", () => {
    process.env.BLOB_READ_WRITE_TOKEN = "test-token";
    const provider = createStorageProvider("vercel-blob");
    expect(provider).toBeInstanceOf(VercelBlobStorageProvider);
    expect(provider.name).toBe("vercel-blob");
  });

  it("accepts a Blob store ID for request-scoped OIDC", () => {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    process.env.BLOB_STORE_ID = "store_demo";
    expect(createStorageProvider("vercel-blob")).toBeInstanceOf(VercelBlobStorageProvider);
  });

  it("requires credentials only for vercel-blob", () => {
    delete process.env.BLOB_STORE_ID;
    delete process.env.BLOB_READ_WRITE_TOKEN;
    expect(() => createStorageProvider("vercel-blob")).toThrow(/BLOB_READ_WRITE_TOKEN/);
    expect(() => createStorageProvider("local")).not.toThrow();
  });

  it("requires the dedicated private token and does not use public credentials", () => {
    process.env.BLOB_READ_WRITE_TOKEN = "public-fixture-token";
    delete process.env.BLOB_PRIVATE_READ_WRITE_TOKEN;
    expect(() => createStorageProvider("vercel-blob-private")).toThrow(/BLOB_PRIVATE_READ_WRITE_TOKEN/);
    process.env.BLOB_PRIVATE_READ_WRITE_TOKEN = "private-fixture-token";
    process.env.UPLOAD_PROVIDER = "vercel-blob-private";
    expect(createStorageProvider().name).toBe("vercel-blob-private");
  });

  it("only accepts a linked token for the explicitly selected private store", () => {
    delete process.env.BLOB_PRIVATE_READ_WRITE_TOKEN;
    process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_demo_fixture";
    process.env.POSTFORGE_PRIVATE_STORE_ID = "store_other";
    expect(() => createStorageProvider("vercel-blob-private")).toThrow(/BLOB_PRIVATE/);
    process.env.POSTFORGE_PRIVATE_STORE_ID = "store_demo";
    expect(createStorageProvider("vercel-blob-private").name).toBe("vercel-blob-private");
  });

  it("rejects unknown UPLOAD_PROVIDER values", () => {
    expect(() => resolveUploadProviderName("s3")).toThrow(/Unsupported UPLOAD_PROVIDER/);
  });
});
