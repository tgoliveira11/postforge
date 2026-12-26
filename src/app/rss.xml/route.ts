import { discoveryRequest } from "@/modules/public/catalog-request";
import { readCatalog } from "@/modules/public/catalog";
import { idlePilot } from "@/lib/showcase-idle";
import { NextResponse } from "next/server";
import { getBlogConfig } from "@/modules/public/blog-config";
import { buildRssXml } from "@/modules/public/rss";
import { listPublishedPostsForFeed } from "@/modules/public/public-posts.service";

export async function GET(request?: Request) {
  return discoveryRequest(render, request?.signal);
}

async function render() {
  const config = await getBlogConfig();

  if (!config.rssEnabled) {
    return new NextResponse("RSS feed disabled", { status: 404 });
  }

  const catalog = process.env.READER_DISCOVERY === "true" ? await readCatalog() : undefined;
  const bundles = catalog?.cards.slice(0, 50).map(card => ({
    ...card, post: { ...card.post, status: "published" as const },
  })) ?? await listPublishedPostsForFeed(50);
  const xml = buildRssXml(config, bundles);

  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": idlePilot() || process.env.READER_CATALOG === "true" ? "no-store" : "public, s-maxage=3600, stale-while-revalidate=600",
    },
  });
}
