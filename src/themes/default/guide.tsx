import { PublicPageShell } from "@/components/public/public-page-shell";
import type { PublicTheme } from "../types";

export const Guide: PublicTheme["Guide"] = ({ title, guide }) => {
  return (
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
  );
};
