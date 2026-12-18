import { getPublicTheme } from "@/themes/registry";
import { getBlogConfig } from "@/modules/public/blog-config";
import { listPublicCategories } from "@/modules/public/public-posts.service";
import { buildPublicPageMetadata } from "@/modules/public/seo";

export async function generateMetadata() {
  const config = await getBlogConfig();
  return buildPublicPageMetadata(config, {
    title: "Categories",
    description: "Browse posts by category.",
    canonicalPath: "/categories",
  });
}

export default async function CategoriesIndexPage() {
  const config = await getBlogConfig();
  const categories = await listPublicCategories();
  const { Layout, Categories } = getPublicTheme();

  return (
    <Layout config={config}>
      <Categories config={config} categories={categories} />
    </Layout>
  );
}
