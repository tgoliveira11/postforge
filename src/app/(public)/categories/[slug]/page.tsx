import { cache } from "react";
import { buildPublicPagePath, normalizePage } from "@/lib/pagination";
import { readPublicPostsPageSize } from "@/lib/env";
import { notFound, redirect } from "next/navigation";
import { getPublicTheme } from "@/themes/registry";
import { getBlogConfig } from "@/modules/public/blog-config";
import { getPublicCategoryPage } from "@/modules/public/public-posts.service";
import { buildPublicPageMetadata } from "@/modules/public/seo";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};
const getPage = cache((slug: string, page: number) => getPublicCategoryPage(slug, {
  page, pageSize: readPublicPostsPageSize(),
}));

export async function generateMetadata({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const page = normalizePage((await searchParams).page);
  const result = await getPage(slug, page);
  if (!result) return { title: "Category not found" };
  const config = await getBlogConfig();
  return buildPublicPageMetadata(config, {
    title: `Category: ${result.category.name}`,
    description: result.category.description ?? `Posts in ${result.category.name}.`,
    canonicalPath: buildPublicPagePath(`/categories/${result.category.slug}`, result.result.page),
  });
}

export default async function CategoryDetailPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const page = normalizePage((await searchParams).page);
  const result = await getPage(slug, page);
  if (!result) notFound();
  const basePath = `/categories/${result.category.slug}`;
  if (page !== result.result.page) redirect(buildPublicPagePath(basePath, result.result.page));

  const config = await getBlogConfig();
  const { Layout, Category } = getPublicTheme();

  return (
    <Layout config={config}>
      <Category config={config} result={result} basePath={basePath} />
    </Layout>
  );
}
