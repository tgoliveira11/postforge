import { lookupPublished } from "@/modules/public/reader-contract";
import { articlePage } from "@/modules/public/article-snapshot";
import { responsiveArticleHtml } from "@/modules/public/inline-media";
import { notFound, permanentRedirect } from "next/navigation";
import { getPublicTheme } from "@/themes/registry";
import { PostViewTracker } from "@/components/public/post-view-tracker";
import { getBlogConfig } from "@/modules/public/blog-config";
import { getPostHtmlContent } from "@/modules/public/post-content";
import {
  getPublishedNeighbors,
  listRelatedPublishedPostBundles,
  getPublishedPostBundleBySlug,
} from "@/modules/public/public-posts.service";
import {
  buildArticleBreadcrumbJsonLd,
  buildBlogPostingJsonLd,
  buildPostMetadata,
  resolvePostSeoWithImages,
  stringifyJsonLd,
} from "@/modules/public/seo";
import { publicPostPath } from "@/modules/posts/slug";
import * as redirectsRepo from "@/modules/redirects/redirects.repository";

type PageProps = {
  params: Promise<{ slug: string }>;
};

async function resolveArticle(slug: string) {
  if ((await lookupPublished(slug)).state === "absent") return {};
  const projected = await articlePage(slug);
  return { projected, bundle: projected?.bundle ?? await getPublishedPostBundleBySlug(slug) };
}

export async function generateMetadata({ params }: PageProps) {
  const { slug } = await params;
  const { bundle } = await resolveArticle(slug);
  if (!bundle) return { title: "Post not found" };

  const config = await getBlogConfig();
  const seo = await resolvePostSeoWithImages({ bundle, config });
  return buildPostMetadata(seo, bundle);
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params;
  const { projected, bundle } = await resolveArticle(slug);

  if (!bundle) {
    const lookup = process.env.READER_REDIRECT_INDEX === "true"
      ? redirectsRepo.publicRedirect : redirectsRepo.findRedirectBySourcePath;
    const redirect = await lookup(publicPostPath(slug));
    if (redirect) {
      permanentRedirect(redirect.targetPath);
    }
    notFound();
  }

  const config = await getBlogConfig();
  const [html, neighbors, seo, related] = await Promise.all([
    getPostHtmlContent(bundle.post).then(content => responsiveArticleHtml(content, bundle.post.id, projected?.images)),
    projected?.neighbors ?? getPublishedNeighbors(bundle.post.id),
    resolvePostSeoWithImages({ bundle, config }),
    projected?.related ?? listRelatedPublishedPostBundles(bundle),
  ]);

  const jsonLd = [
    buildBlogPostingJsonLd(bundle, seo),
    buildArticleBreadcrumbJsonLd(bundle, seo),
  ];
  const { Layout, Article } = getPublicTheme();

  return (
    <Layout config={config}>
      <PostViewTracker slug={bundle.post.slug} />
      <Article config={config} bundle={bundle} html={html} neighbors={neighbors} related={related} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: stringifyJsonLd(jsonLd) }}
      />
    </Layout>
  );
}
