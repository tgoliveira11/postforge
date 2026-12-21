import { idlePilot } from "@/lib/showcase-idle";
import { getPublicTheme } from "@/themes/registry";
import { getBlogConfig } from "@/modules/public/blog-config";
import {
  getHomePagePosts,
  getHomePageTopics,
} from "@/modules/public/public-posts.service";
import { buildSiteMetadata } from "@/modules/public/seo";

export async function generateMetadata() {
  const config = await getBlogConfig();
  return buildSiteMetadata(config);
}

export default async function HomePage() {
  const { config, featuredPost, recent } = await getHomePagePosts();
  const hasPublishedPosts = Boolean(featuredPost);
  const topics = hasPublishedPosts && !idlePilot() ? await getHomePageTopics() : null;
  const { Layout, Home } = getPublicTheme();

  return (
    <Layout config={config} home>
      <Home config={config} featuredPost={featuredPost} recent={recent} topics={topics} />
    </Layout>
  );
}
