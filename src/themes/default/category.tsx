import { PublicPagination } from "@/components/public/public-pagination";
import { PublicBackLink } from "@/components/public/public-breadcrumbs";
import { PublicPageHero } from "@/components/public/public-page-hero";
import { PublicPageShell } from "@/components/public/public-page-shell";
import { PostList } from "@/components/public/post-list";
import type { PublicTheme } from "../types";

export const Category: PublicTheme["Category"] = ({ result, basePath }) => {
  return (
    <PublicPageShell>
      <PublicBackLink href="/categories">All categories</PublicBackLink>
      <PublicPageHero
        eyebrow="Category"
        title={result.category.name}
        description={
          result.category.description ?? `Published posts in ${result.category.name}.`
        }
      />
      <section aria-labelledby="category-posts-heading">
        <h2 id="category-posts-heading" className="sr-only">
          Posts in {result.category.name}
        </h2>
        <PostList
          posts={result.result.items}
          emptyMessage="No published posts in this category yet."
        />
        <PublicPagination basePath={basePath} page={result.result.page} totalPages={result.result.totalPages} />
      </section>
    </PublicPageShell>
  );
};
