import { discoveryRequest } from "@/modules/public/catalog-request";
import { readCatalog } from "@/modules/public/catalog";
import { idlePilot } from "@/lib/showcase-idle";
import { getBlogConfig } from "@/modules/public/blog-config";
import {
  listPublicCategories,
  listPublicTags,
  listPublishedPostsForFeed,
} from "@/modules/public/public-posts.service";
import { buildLlmsTxt } from "@/modules/public/ai-discovery";

export async function GET(request?: Request) {
  return discoveryRequest(render, request?.signal);
}

async function render() {
  const config = await getBlogConfig();
  const catalog = process.env.READER_DISCOVERY === "true" ? await readCatalog() : undefined;
  const [posts, tags, categories] = catalog ? [
    catalog.cards.slice(0, 500).map(card => ({ ...card, post: { ...card.post, status: "published" as const } })),
    catalog.tags,
    catalog.categories,
  ] as const : await Promise.all([
    listPublishedPostsForFeed(500),
    listPublicTags(),
    listPublicCategories(),
  ]);

  return new Response(buildLlmsTxt({ config, posts, tags, categories }), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": idlePilot() || process.env.READER_CATALOG === "true" ? "no-store" : "public, s-maxage=3600, stale-while-revalidate=600",
    },
  });
}
