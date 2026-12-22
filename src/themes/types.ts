import type { ComponentType, ReactNode } from "react";
import type { PublicPostCard, PublicArticle } from "@/modules/public/public-posts.repository";
import type { BlogConfig } from "@/modules/public/blog-config";
import type * as posts from "@/modules/public/public-posts.service";

type Data<T extends (...args: never[]) => unknown> = Awaited<ReturnType<T>>;

type Site = { config: BlogConfig };

export type ThemeProps = {
  Layout: Site & { children: ReactNode; home?: boolean };
  Home: Data<typeof posts.getHomePagePosts> & {
    topics: Data<typeof posts.getHomePageTopics> | null;
  };
  Blog: Data<typeof posts.getBlogListingPage>;
  Article: Site & {
    bundle: PublicArticle;
    html: string;
    neighbors: Record<"previous" | "next", Pick<PublicPostCard["post"], "title" | "slug"> | null>;
    related: PublicPostCard[];
  };
  Search: Site & {
    query: string;
    results: Data<typeof posts.searchPublicPostsPage> | null;
    recentPosts: PublicPostCard[];
  };
  Categories: Site & { categories: Data<typeof posts.listPublicCategories> };
  Category: Site & { basePath: string; result: NonNullable<Data<typeof posts.getPublicCategoryPage>> };
  Tags: Site & { tags: Data<typeof posts.listPublicTags> };
  Tag: Site & { basePath: string; result: NonNullable<Data<typeof posts.getPublicTagPage>> };
  Guide: Site & { title: string; guide: { html: string; sections: string[] } };
  NotFound: Site;
};

export type PublicTheme = {
  [K in keyof ThemeProps]: ComponentType<ThemeProps[K]>;
};
