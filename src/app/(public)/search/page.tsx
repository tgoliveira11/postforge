import { readCatalog } from "@/modules/public/catalog";
import { redirect } from "next/navigation";
import { readPublicPostsPageSize } from "@/lib/env";
import { buildPublicPagePath, normalizePage } from "@/lib/pagination";
import { getPublicTheme } from "@/themes/registry";
import { getBlogConfig } from "@/modules/public/blog-config";
import {
  listPublishedPostBundles,
  searchPublicPostsPage,
} from "@/modules/public/public-posts.service";
import {
  hasSearchQuery,
  normalizeSearchQuery,
} from "@/modules/public/search";
import { buildPublicPageMetadata } from "@/modules/public/seo";

export async function generateMetadata() {
  const config = await getBlogConfig();
  const metadata = buildPublicPageMetadata(config, {
    title: "Search",
    description: "Search published articles.",
    canonicalPath: "/search",
  });
  return { ...metadata, robots: { index: false, follow: true } };
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; page?: string | string[] }>;
}) {
  const params = await searchParams;
  const query = normalizeSearchQuery(Array.isArray(params.q) ? params.q[0] : params.q);
  const page = normalizePage(params.page);
  const searching = hasSearchQuery(query);
  const settings = getBlogConfig();
  if (!searching || process.env.READER_PARALLEL_SEARCH !== "true") await settings;
  const [config, results] = await Promise.all([
    settings,
    searching ? searchPublicPostsPage(query, { page, pageSize: readPublicPostsPageSize() }) : null,
  ]);
  const recentPosts = searching ? [] :
    (await readCatalog())?.cards.slice(0, 6) ?? await listPublishedPostBundles({ limit: 6 });
  if (page !== (results?.page ?? 1)) {
    redirect(buildPublicPagePath("/search", results?.page ?? 1, query ? { q: query } : undefined));
  }
  const { Layout, Search } = getPublicTheme();

  return (
    <Layout config={config}>
      <Search config={config} query={query} results={results} recentPosts={recentPosts} />
    </Layout>
  );
}
