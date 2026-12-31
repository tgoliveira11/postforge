import "server-only";
import { listAssetsByPostId } from "@/modules/assets/assets.repository";
import { mediaSizes, publicImageCandidates } from "./responsive-media";

/** Enhance sanitized, public HTML only. Preserve original src for feeds and older browsers. */
export async function responsiveArticleHtml(
  html: string,
  postId: string,
  projected?: { publicUrl: string; width: number | null; height: number | null }[],
) {
  if (process.env.RESPONSIVE_MEDIA_ENABLED === "false" || !html.includes("/api/assets/posts/")) return html;
  const { load } = await import("cheerio");
  const $ = load(html, null, false);
  const images = $("img[src]").toArray().filter(element => {
    const image = $(element);
    const src = image.attr("src")!;
    // A different post may not reference its own attachment. Retain the original
    // delivery path for these images instead of requiring a derivative.
    return src.startsWith(`/api/assets/posts/${postId}/`) && !image.closest("picture").length &&
      !image.attr("srcset") && publicImageCandidates(src);
  });
  if (!images.length) return html;
  const needsDimensions = images.some(element => {
    const image = $(element);
    return !image.attr("width") && !image.attr("height");
  });
  const dimensions = new Map((needsDimensions ? projected ?? await listAssetsByPostId(postId) : []).map(asset => [asset.publicUrl, asset]));
  for (const element of images) {
    const image = $(element);
    const src = image.attr("src")!;
    const asset = dimensions.get(src);
    if (asset?.width && asset.height && !image.attr("width") && !image.attr("height")) {
      image.attr({ width: String(asset.width), height: String(asset.height) });
    }
    image.attr({ srcset: publicImageCandidates(src)!, sizes: "auto, " + mediaSizes.article, loading: "lazy", decoding: "async" });
  }
  return $.html();
}
