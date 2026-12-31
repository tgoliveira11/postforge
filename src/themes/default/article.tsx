import { ArticleImageViewer } from "@/components/public/article-image-viewer";
import { PostList } from "@/components/public/post-list";
import { ArticleHeader } from "@/components/public/article-header";
import { ArticleNavigation } from "@/components/public/article-navigation";
import { PublicBackLink } from "@/components/public/public-breadcrumbs";
import type { PublicTheme } from "../types";

export const Article: PublicTheme["Article"] = ({ bundle, html, neighbors, related }) => {
  return (
    <>
      <article className="mx-auto max-w-3xl">
        <div className="mb-8">
          <PublicBackLink href="/blog">Back to blog</PublicBackLink>
        </div>

        <ArticleHeader bundle={bundle} />

        <div
          data-article-content
          className="prose prose-article mt-10 max-w-none"
          dangerouslySetInnerHTML={{ __html: html }}
        />

        <ArticleImageViewer revision={bundle.post.id} />
        <ArticleNavigation previous={neighbors.previous} next={neighbors.next} />
      </article>
      {related.length > 0 ? (
        <section className="mx-auto mt-12 max-w-3xl" aria-labelledby="related-articles">
          <h2 id="related-articles" className="mb-4 text-2xl font-semibold">Related articles</h2>
          <PostList posts={related} layout="grid" variant="compact" />
        </section>
      ) : null}
    </>
  );
};
