import { load } from "cheerio";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { getPublicTheme } from "@/themes/registry";
import { renderMarkdownToHtml } from "@/modules/markdown/markdown-renderer";
import { getBlogConfig } from "@/modules/public/blog-config";
import { buildPublicPageMetadata } from "@/modules/public/seo";

const title = "PostForge Publisher";
const canonicalPath = "/mcp/postforge-publisher";

export async function generateMetadata() {
  return buildPublicPageMetadata(await getBlogConfig(), {
    title: title + " MCP documentation",
    description: "Connect an MCP client to PostForge, configure API key scopes, draft Markdown articles and request immediate or scheduled publication.",
    canonicalPath,
  });
}

async function readGuide() {
  const markdown = await readFile(join(process.cwd(), "docs/article-mcp.md"), "utf8");
  const rendered = await renderMarkdownToHtml(markdown.replace(/^# [^\n]*\n/, ""));
  const sections: string[] = [];
  const $ = load(rendered, null, false);
  $("h2").each((index, heading) => {
    sections.push($(heading).text());
    $(heading).attr("id", "section-" + (index + 1));
  });
  $("table").wrap('<div role="region" aria-label="Scrollable reference table" tabindex="0" class="overflow-x-auto"></div>');
  return { html: $.html(), sections };
}

export default async function PublisherGuide() {
  const [config, guide] = await Promise.all([getBlogConfig(), readGuide()]);
  const { Layout, Guide } = getPublicTheme();

  return (
    <Layout config={config}>
      <Guide config={config} title={title} guide={guide} />
    </Layout>
  );
}
