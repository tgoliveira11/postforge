import { BlogListingSummary } from "@/components/public/blog-listing-summary";
import { PublicPageHero } from "@/components/public/public-page-hero";
import { PublicPageShell } from "@/components/public/public-page-shell";
import { PostList } from "@/components/public/post-list";
import { PublicPagination } from "@/components/public/public-pagination";
import { SearchForm } from "@/components/public/search-form";
import type { PublicTheme } from "../types";

export const Blog: PublicTheme["Blog"] = ({ posts, page, totalPages, total }) => {
  return (
    <PublicPageShell>
      <PublicPageHero
        eyebrow="Archive"
        title="Blog"
        description="Browse all published posts."
      >
        <SearchForm variant="hero" />
      </PublicPageHero>

      <section aria-labelledby="blog-posts-heading">
        <h2 id="blog-posts-heading" className="sr-only">
          All posts
        </h2>
        <BlogListingSummary totalPublishedPosts={total} />
        <PostList
          posts={posts}
          emptyMessage="Published posts will appear here once they are available."
        />
        <PublicPagination basePath="/blog" page={page} totalPages={totalPages} />
      </section>
    </PublicPageShell>
  );
};
