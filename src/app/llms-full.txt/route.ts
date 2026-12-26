import { discoveryRequest } from "@/modules/public/catalog-request";
import { readSnapshot } from "@/modules/public/catalog";
import { articleRows } from "@/modules/public/article-snapshot";
import { idlePilot } from "@/lib/showcase-idle";
import { getBlogConfig } from "@/modules/public/blog-config";
import {
  listPublicCategories,
  listPublicTags,
  listPublishedPostsForFeed,
} from "@/modules/public/public-posts.service";
import { buildLlmsFullTxt } from "@/modules/public/ai-discovery";

export async function GET(request?: Request) {
  return discoveryRequest(render, request?.signal);
}

async function render() {
  const config = await getBlogConfig();
  const snapshot = process.env.READER_DISCOVERY === "true" ? await readSnapshot() : undefined;
  const rows = snapshot && await articleRows(snapshot);
  const byId = new Map(rows?.map(row => [row.id, row.contentMarkdown]));
  const [posts, tags, categories] = snapshot && rows ? [
    snapshot.data.cards.slice(0, 500).map(card => ({
      ...card, post: { ...card.post, status: "published" as const, contentMarkdown: byId.get(card.post.id)! },
    })),
    snapshot.data.tags,
    snapshot.data.categories,
  ] as const : await Promise.all([
    listPublishedPostsForFeed(500),
    listPublicTags(),
    listPublicCategories(),
  ]);

  return new Response(buildLlmsFullTxt({ config, posts, tags, categories }), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": idlePilot() || process.env.READER_CATALOG === "true" ? "no-store" : "public, s-maxage=3600, stale-while-revalidate=600",
    },
  });
}
