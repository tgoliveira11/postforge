import { idlePilot } from "@/lib/showcase-idle";
import type { PublicPostBundle } from "./public-posts.repository";

type Related = Omit<PublicPostBundle, "post">;
type Post = PublicPostBundle["post"];
const entries = new Map<string, { until: number; related: Related }>();

export function invalidateReaderCache() {
  entries.clear();
}

// The live query always chooses the visible posts and their current content.
// Only reuse presentation metadata for that exact revision on a warm instance.
export async function withReaderCache(post: Post, load: (post: Post) => Promise<PublicPostBundle>) {
  if (process.env.READER_CATALOG === "true" || process.env.READER_CACHE_ENABLED === "false") return load(post);
  const key = JSON.stringify([post.id, post.updatedAt, post.categoryId, post.coverAssetId]);
  const hit = entries.get(key);
  if (hit && hit.until > Date.now()) return { post, ...hit.related };
  const started = Date.now();
  const bundle = await load(post);
  if (entries.size >= 128) entries.delete(entries.keys().next().value!);
  const { category, tags, coverAsset } = bundle;
  entries.set(key, { until: idlePilot() ? started + 4000 : Date.now() + 30_000, related: { category, tags, coverAsset } });
  return bundle;
}
