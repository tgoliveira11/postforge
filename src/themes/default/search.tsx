import { PublicPagination } from "@/components/public/public-pagination";
import Link from "@/components/public/public-link";
import { PublicPageHero } from "@/components/public/public-page-hero";
import { PublicPageShell } from "@/components/public/public-page-shell";
import { PublicSectionHeading } from "@/components/public/public-section-heading";
import { PostList } from "@/components/public/post-list";
import { PublicEmptyState } from "@/components/public/public-empty-state";
import { SearchForm } from "@/components/public/search-form";
import { formatSearchResultLabel } from "@/modules/public/search";
import type { PublicTheme } from "../types";

export const Search: PublicTheme["Search"] = ({ query, results, recentPosts }) => {
  return (
    <PublicPageShell>
      <PublicPageHero
        eyebrow="Discover"
        title="Search"
        description="Find published articles by keyword."
      >
        <SearchForm defaultQuery={query} variant="hero" />
      </PublicPageHero>

      {results ? (
        <section aria-labelledby="search-results-heading">
          <h2 id="search-results-heading" className="sr-only">
            Search results
          </h2>
          <p className="mb-6 text-sm text-[var(--muted)]">
            {formatSearchResultLabel(results.totalItems, query)}
          </p>
          {results.totalItems > 0 ? (
            <PostList posts={results.items} />
          ) : (
            <PublicEmptyState
              title="No results found"
              description="Try a different keyword or browse the latest posts."
            >
              <Link
                href="/blog"
                className="text-sm font-medium text-[var(--primary)] hover:underline"
              >
                Browse all posts
              </Link>
            </PublicEmptyState>
          )}
          <PublicPagination basePath="/search" page={results.page} totalPages={results.totalPages} query={{ q: query }} />
        </section>
      ) : (
        <section aria-labelledby="search-guidance-heading">
          <PublicEmptyState
            title="Start searching"
            description="Enter a keyword to search titles, excerpts, and article content."
          />
          {recentPosts.length > 0 ? (
            <div className="mt-10">
              <PublicSectionHeading
                id="search-recent-heading"
                title="Recent posts"
                description="While you decide what to search for, here are the latest articles."
                action={{ href: "/blog", label: "View all posts" }}
              />
              <PostList posts={recentPosts} layout="grid" variant="compact" />
            </div>
          ) : null}
        </section>
      )}
    </PublicPageShell>
  );
};
