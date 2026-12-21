import { idlePilot } from "@/lib/showcase-idle";
import * as repo from "./public-posts.repository";
import { getBlogConfig } from "./blog-config";
import {
  readHomePopularCategoriesLimit,
  readHomeRecentPostsLimit,
  readPublicPostsPageSize,
} from "@/lib/env";
import { normalizePage } from "@/lib/pagination";
import { HOME_TOPICS_TAG_LIMIT, splitHomePosts } from "./public-display";

export async function getHomePagePosts() {
  const config = await getBlogConfig();
  const recentLimit = readHomeRecentPostsLimit();
  const bundles = idlePilot()
    ? await repo.listShowcaseCards(recentLimit + 5)
    : await repo.listPublishedPostBundles({ limit: recentLimit + 5 });
  const { featuredPost, recent } = splitHomePosts(bundles, recentLimit);

  return {
    config,
    featuredPost,
    recent,
  };
}

export async function getBlogListingPage(page: number) {
  const pageSize = readPublicPostsPageSize();
  const [config, paginated] = await Promise.all([
    getBlogConfig(),
    repo.listPublishedPostBundlesPaginated({ page: normalizePage(page), pageSize }),
  ]);

  return {
    config,
    posts: paginated.items,
    page: paginated.page,
    pageSize: paginated.pageSize,
    total: paginated.totalItems,
    totalPages: paginated.totalPages,
    hasPreviousPage: paginated.hasPreviousPage,
    hasNextPage: paginated.hasNextPage,
  };
}

export async function getHomePageTopics() {
  const [popularTags, popularCategories] = await Promise.all([
    repo.listPopularTags(HOME_TOPICS_TAG_LIMIT),
    repo.listPopularCategories(readHomePopularCategoriesLimit()),
  ]);

  return {
    popularTags,
    popularCategories,
  };
}

export {
  getPublishedPostBundleBySlug,
  searchPublishedPostBundles,
  listPublishedPostBundles,
  listPublishedPostBundlesPaginated,
  listPublishedPostBundlesByCategorySlug,
  listPublishedPostBundlesByTagSlug,
  listPublicTags,
  listPublicCategories,
  getPublicCategoryPage,
  getPublicTagPage,
  searchPublicPostsPage,
  listPopularTags,
  listPopularCategories,
  listAllTags,
  listAllCategories,
  getPublishedNeighbors,
  listRelatedPublishedPostBundles,
  listPublishedPostsForFeed,
  listPublishedSlugs,
  countPublishedPosts,
  listPublishedPostsWithPublicOrder,
} from "./public-posts.repository";

export type { PublicPostBundle, PaginatedResult, PopularTag, PopularCategory } from "./public-posts.repository";
