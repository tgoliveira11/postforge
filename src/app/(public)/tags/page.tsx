import { getPublicTheme } from "@/themes/registry";
import { getBlogConfig } from "@/modules/public/blog-config";
import { listPublicTags } from "@/modules/public/public-posts.service";
import { buildPublicPageMetadata } from "@/modules/public/seo";

export async function generateMetadata() {
  const config = await getBlogConfig();
  return buildPublicPageMetadata(config, {
    title: "Tags",
    description: "Explore posts by topic.",
    canonicalPath: "/tags",
  });
}

export default async function TagsIndexPage() {
  const config = await getBlogConfig();
  const tags = await listPublicTags();
  const { Layout, Tags } = getPublicTheme();

  return (
    <Layout config={config}>
      <Tags config={config} tags={tags} />
    </Layout>
  );
}
