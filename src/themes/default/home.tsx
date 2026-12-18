import { PublicEmptyState } from "@/components/public/public-empty-state";
import { FeaturedPostCard } from "@/components/public/featured-post-card";
import { HomeHero } from "@/components/public/home-hero";
import { RecentPostsSection } from "@/components/public/recent-posts-section";
import { TopicsSection } from "@/components/public/topics-section";
import type { PublicTheme } from "../types";

export const Home: PublicTheme["Home"] = ({ config, featuredPost, recent, topics }) => {
  return (
    <div className="space-y-14">
      <HomeHero config={config} />

      {featuredPost ? (
        <section aria-labelledby="featured-post-heading">
          <h2 id="featured-post-heading" className="sr-only">
            Featured post
          </h2>
          <FeaturedPostCard bundle={featuredPost} />
        </section>
      ) : (
        <PublicEmptyState
          title="No posts published yet"
          description="Published posts will appear here once they are available."
        />
      )}

      {featuredPost ? <RecentPostsSection posts={recent} /> : null}

      {featuredPost && topics ? (
        <TopicsSection categories={topics.popularCategories} tags={topics.popularTags} />
      ) : null}
    </div>
  );
};
