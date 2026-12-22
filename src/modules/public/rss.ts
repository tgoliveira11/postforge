import type { BlogConfig } from "./blog-config";
import type { PublicPostCard, PublicPostBundle } from "./public-posts.repository";
import { publicPostPath } from "@/modules/posts/slug";

function escapeXml(value: string): string {
  return value
    .replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function buildRssXml(config: BlogConfig, bundles: (PublicPostCard & { post: Pick<PublicPostBundle["post"], "status"> })[]): string {
  const baseUrl = config.baseUrl.replace(/\/$/, "");
  const items = bundles
    .filter(({ post }) => post.status === "published")
    .map((bundle) => {
      const link = `${baseUrl}${publicPostPath(bundle.post.slug)}`;
      const description = bundle.post.excerpt ?? "";
      const publishedAt = bundle.post.publishedAt;
      const pubDate = publishedAt && Number.isFinite(publishedAt.getTime())
        ? `<pubDate>${publishedAt.toUTCString()}</pubDate>`
        : "";
      const categories = [
        bundle.category ? `<category>${escapeXml(bundle.category.name)}</category>` : "",
        ...bundle.tags.map((tag) => `<category>${escapeXml(tag.name)}</category>`),
      ].join("");

      return `<item>
  <title>${escapeXml(bundle.post.title)}</title>
  <link>${escapeXml(link)}</link>
  <guid isPermaLink="true">${escapeXml(link)}</guid>
  ${pubDate}
  <description>${escapeXml(description)}</description>
  ${categories}
</item>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(config.title)}</title>
    <link>${escapeXml(baseUrl)}</link>
    <description>${escapeXml(config.description)}</description>
    <atom:link href="${escapeXml(`${baseUrl}/rss.xml`)}" rel="self" type="application/rss+xml" />
    <language>${escapeXml(config.language?.trim() || "en")}</language>
    ${items}
  </channel>
</rss>`;
}
