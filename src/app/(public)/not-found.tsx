import { getPublicTheme } from "@/themes/registry";
import { getBlogConfig } from "@/modules/public/blog-config";

export default async function PublicNotFound() {
  const config = await getBlogConfig();
  const { Layout, NotFound } = getPublicTheme();

  return (
    <Layout config={config}>
      <NotFound config={config} />
    </Layout>
  );
}
