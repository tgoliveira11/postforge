import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PublicLayout } from "@/components/public/public-layout";
import { PublicPageShell } from "@/components/public/public-page-shell";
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
  // Only static markup and generated numeric IDs are added after sanitization.
  const html = rendered
    .replace(/<h2>(.*?)<\/h2>/g, (_, label: string) => {
      sections.push(label.replace(/<[^>]+>/g, ""));
      return `<h2 id="section-${sections.length}">${label}</h2>`;
    })
    .replaceAll("<table>", '<div role="region" aria-label="Scrollable reference table" tabindex="0" class="overflow-x-auto"><table>')
    .replaceAll("</table>", "</table></div>");
  return { html, sections };
}

export default async function PublisherGuide() {
  const [config, guide] = await Promise.all([getBlogConfig(), readGuide()]);
  return (
    <PublicLayout config={config}>
      <PublicPageShell className="mx-auto max-w-4xl">
        <header className="space-y-3">
          <p className="text-sm font-semibold tracking-wide text-[var(--muted)]">MCP documentation</p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
          <nav aria-label="On this page" className="flex flex-wrap gap-x-5 gap-y-2 border-b border-[var(--border)] py-4 text-sm">
            {guide.sections.map((label, index) => (
              <a key={index} href={`#section-${index + 1}`} className="text-[var(--primary)] underline underline-offset-4">
                {label}
              </a>
            ))}
          </nav>
        </header>
        <article
          className="prose prose-article max-w-none [overflow-wrap:anywhere] [&_h2]:scroll-mt-24 [&_ol]:list-decimal [&_ul]:list-disc [&_table]:min-w-[34rem] [&_table]:text-left [&_table]:text-sm [&_th]:bg-[var(--card)] [&_td]:align-top [&_td:first-child]:min-w-44 [&_pre]:whitespace-pre-wrap"
          dangerouslySetInnerHTML={{ __html: guide.html }}
        />
      </PublicPageShell>
    </PublicLayout>
  );
}
