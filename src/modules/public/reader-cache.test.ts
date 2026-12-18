import { afterEach, expect, it, vi } from "vitest";
import { invalidateReaderCache, withReaderCache } from "./reader-cache";
import type { PublicPostBundle } from "./public-posts.repository";

afterEach(() => { invalidateReaderCache(); vi.useRealTimers(); vi.unstubAllEnvs(); });
it("uses fresh post content, expires metadata and respects explicit invalidation", async () => {
  vi.useFakeTimers();
  const post = { id: "one", updatedAt: new Date(), title: "Before" } as PublicPostBundle["post"];
  const load = vi.fn(async (p: typeof post) => ({ post: p, category: null, tags: [], coverAsset: null }));
  await withReaderCache(post, load);
  expect((await withReaderCache({...post, title:"After"}, load)).post.title).toBe("After");
  expect(load).toHaveBeenCalledTimes(1);
  await withReaderCache({...post, coverAssetId:"two"}, load);
  vi.advanceTimersByTime(31_000);
  await withReaderCache(post, load);
  invalidateReaderCache();
  await withReaderCache(post, load);
  vi.stubEnv("READER_CACHE_ENABLED", "false");
  await withReaderCache(post, load);
  expect(load).toHaveBeenCalledTimes(5);
});
