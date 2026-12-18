import { cache } from "react";
import { getPublicTheme } from "@/themes/registry";
import { buildPublicPagePath, normalizePage } from "@/lib/pagination";
import { getBlogListingPage } from "@/modules/public/public-posts.service";
import { buildPublicPageMetadata } from "@/modules/public/seo";

type BlogPageProps = { searchParams: Promise<{ page?: string | string[] }> };
const getListing = cache(getBlogListingPage);

export async function generateMetadata({ searchParams }: BlogPageProps) {
  const { config, page } = await getListing(normalizePage((await searchParams).page));
  return buildPublicPageMetadata(config, {
    title: "Blog",
    description: "Browse all published posts.",
    canonicalPath: buildPublicPagePath("/blog", page),
  });
}

export default async function BlogListingPage({ searchParams }: BlogPageProps) {
  const listing = await getListing(normalizePage((await searchParams).page));
  const { Layout, Blog } = getPublicTheme();

  return (
    <Layout config={listing.config}>
      <Blog {...listing} />
    </Layout>
  );
}
