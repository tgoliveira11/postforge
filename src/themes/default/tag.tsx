import { PublicPagination } from "@/components/public/public-pagination";
import { PublicBackLink } from "@/components/public/public-breadcrumbs";
import { PublicPageHero } from "@/components/public/public-page-hero";
import { PublicPageShell } from "@/components/public/public-page-shell";
import { PostList } from "@/components/public/post-list";
import type { PublicTheme } from "../types";

export const Tag: PublicTheme["Tag"] = ({ result, basePath }) => {
  return (
    <PublicPageShell>
      <PublicBackLink href="/tags">All tags</PublicBackLink>
      <PublicPageHero
        eyebrow="Tag"
        title={`#${result.tag.name}`}
        description={`Posts tagged with #${result.tag.name}.`}
      />
      <section aria-labelledby="tag-posts-heading">
        <h2 id="tag-posts-heading" className="sr-only">
          Posts for #{result.tag.name}
        </h2>
        <PostList
          posts={result.result.items}
          emptyMessage="No published posts for this tag yet."
        />
        <PublicPagination basePath={basePath} page={result.result.page} totalPages={result.result.totalPages} />
      </section>
    </PublicPageShell>
  );
};
