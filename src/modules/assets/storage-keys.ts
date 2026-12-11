import { assertSafeStorageKey } from "./assets.validation";

/** Shared storage pathname for post assets across providers. */
export function buildPostAssetStorageKey(postId: string, safeFilename: string): string {
  const storageKey = `posts/${postId}/${safeFilename}`;
  assertSafeStorageKey(storageKey);
  return storageKey;
}

/** Stable editor and public reference. The route authorizes each request. */
export function buildAssetDeliveryUrl(storageKey: string): string {
  assertSafeStorageKey(storageKey);
  return `/api/assets/${storageKey.split("/").map(encodeURIComponent).join("/")}`;
}
