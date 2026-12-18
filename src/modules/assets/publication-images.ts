import { load } from "cheerio";
import { ValidationError } from "@/lib/errors";
import { renderMarkdownToHtml } from "@/modules/markdown/markdown-renderer";
import type { Post } from "@/modules/posts/posts.types";
import { listAssetsByPostId } from "./assets.repository";
import { getAssetStorageProvider } from "./assets.service";
import type { Asset } from "./assets.types";
import { requireVariants } from "./derivatives";

export const IMAGE_POLICY_ERROR = "Image optimization required. Upload cover, social and inline images to this post as supported still images, then retry.";

type Publication = Pick<Post, "id" | "contentMarkdown" | "coverAssetId" | "ogAssetId">;

/** Inspect the rendered images, including reference-style Markdown, without fetching arbitrary URLs. */
export async function requirePublicationImages(post: Publication, snapshot?: Asset[], html?: string, previous?: Publication) {
  if (process.env.REQUIRE_OPTIMIZED_IMAGES === "false") return;
  const unchanged = previous?.contentMarkdown === post.contentMarkdown;
  const rendered = unchanged ? "" : html ?? await renderMarkdownToHtml(post.contentMarkdown);
  const $ = load(rendered, null, false);
  const urls = new Set($("img").toArray().map(image => $(image).attr("src") ?? ""));
  const ids = new Set([post.coverAssetId, post.ogAssetId].filter(Boolean));
  if (previous) {
    ids.delete(previous.coverAssetId);
    ids.delete(previous.ogAssetId);
    if (urls.size) {
      const old = load(await renderMarkdownToHtml(previous.contentMarkdown), null, false);
      for (const image of old("img").toArray()) urls.delete(old(image).attr("src") ?? "");
    }
  }
  if (!urls.size && !ids.size) return;

  const assets = snapshot ?? await listAssetsByPostId(post.id);
  const required = new Map<string, Asset>();
  for (const asset of assets) {
    if (asset.postId !== post.id || !asset.publicUrl.startsWith(`/api/assets/posts/${post.id}/`)) continue;
    const selected = ids.delete(asset.id);
    if (urls.delete(asset.publicUrl) || selected) required.set(asset.id, asset);
  }
  if (ids.size || urls.size) throw new ValidationError(IMAGE_POLICY_ERROR);
  for (const asset of required.values()) {
    try {
      const provider = getAssetStorageProvider(asset.storageProvider);
      if (!provider) throw new Error();
      await requireVariants(asset, provider);
    } catch {
      throw new ValidationError(IMAGE_POLICY_ERROR);
    }
  }
}
