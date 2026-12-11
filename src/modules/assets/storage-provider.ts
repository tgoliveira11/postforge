export type StorageUploadInput = {
  storageKey: string;
  buffer: Buffer;
  mimeType: string;
};

export type StorageUploadResult = {
  storageKey: string;
  publicUrl: string;
};

export interface StorageProvider {
  readonly name: string;
  upload(input: StorageUploadInput): Promise<StorageUploadResult>;
  read?(storageKey: string): Promise<Buffer | ReadableStream<Uint8Array>>;
  delete(storageKey: string): Promise<void>;
  getPublicUrl(storageKey: string): string;
}
