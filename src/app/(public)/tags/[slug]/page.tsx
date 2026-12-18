import { cache } from "react";
import { buildPublicPagePath, normalizePage } from "@/lib/pagination";
import { readPublicPostsPageSize } from "@/lib/env";
import { notFound, redirect } from "next/navigation";
import { getPublicTheme } from "@/themes/registry";
import { getBlogConfig } from "@/modules/public/blog-config";
import { getPublicTagPage } from "@/modules/public/public-posts.service";
import { buildPublicPageMetadata } from "@/modules/public/seo";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};
const getPage = cache((slug: string, page: number) => getPublicTagPage(slug, {
  page, pageSize: readPublicPostsPageSize(),
}));

export async function generateMetadata({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const page = normalizePage((await searchParams).page);
  const result = await getPage(slug, page);
  if (!result) return { title: "Tag not found" };
  const config = await getBlogConfig();
  return buildPublicPageMetadata(config, {
    title: `Tag: ${result.tag.name}`,
    description: `Posts tagged with #${result.tag.name}.`,
    canonicalPath: buildPublicPagePath(`/tags/${result.tag.slug}`, result.result.page),
  });
}

export default async function TagDetailPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const page = normalizePage((await searchParams).page);
  const result = await getPage(slug, page);
  if (!result) notFound();
  const basePath = `/tags/${result.tag.slug}`;
  if (page !== result.result.page) redirect(buildPublicPagePath(basePath, result.result.page));

  const config = await getBlogConfig();
  const { Layout, Tag } = getPublicTheme();

  return (
    <Layout config={config}>
      <Tag config={config} result={result} basePath={basePath} />
    </Layout>
  );
}
