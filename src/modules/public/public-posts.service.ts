import { cache } from "react";
import { idlePilot } from "@/lib/showcase-idle";
import * as repo from "./public-posts.repository";
import { getBlogConfig } from "./blog-config";
import {
  readHomePopularCategoriesLimit,
  readHomeRecentPostsLimit,
  readPublicPostsPageSize,
} from "@/lib/env";
import { missingTopic } from "./reader-routes";
import { readCatalog } from "./catalog";
import { buildPaginatedResult, normalizePage } from "@/lib/pagination";
import { HOME_TOPICS_TAG_LIMIT, splitHomePosts } from "./public-display";

export async function getHomePagePosts() {
  const config = await getBlogConfig();
  const recentLimit = readHomeRecentPostsLimit();
  const catalog = await readCatalog();
  const bundles = catalog?.cards.slice(0, recentLimit + 5) ?? (idlePilot()
    ? await repo.listShowcaseCards(recentLimit + 5)
    : await repo.listPublishedPostBundles({ limit: recentLimit + 5 }));
  const { featuredPost, recent } = splitHomePosts(bundles, recentLimit);

  return {
    config,
    featuredPost,
    recent,
  };
}

export async function getBlogListingPage(page: number) {
  const pageSize = readPublicPostsPageSize();
  const options = { page: normalizePage(page), pageSize };
  const [config, paginated] = await Promise.all([
    getBlogConfig(),
    readCatalog().then(catalog => catalog
      ? paginate(catalog.cards, options)
      : repo.listPublishedPostBundlesPaginated(options)),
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
  const catalog = await readCatalog();
  if (catalog) return {
    popularTags: catalog.tags.slice(0, HOME_TOPICS_TAG_LIMIT),
    popularCategories: catalog.categories.slice(0, readHomePopularCategoriesLimit()),
  };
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

type PageOptions = { page: number; pageSize: number };

function paginate(cards: repo.PublicPostCard[], options: PageOptions) {
  const result = buildPaginatedResult<repo.PublicPostCard>([], { ...options, totalItems: cards.length });
  const start = (result.page - 1) * result.pageSize;
  return { ...result, items: cards.slice(start, start + result.pageSize) };
}

// Only public fallback reads can share work within a React render. Writers and
// transaction-specific repository reads must always see their own snapshot.
const requestTags = cache(() => repo.listPublicTags());
const requestCategories = cache(() => repo.listPublicCategories());

export async function listPublicTags() {
  return (await readCatalog())?.tags ?? (process.env.READER_REQUEST_TAXONOMY === "true" ? requestTags() : repo.listPublicTags());
}

export async function listPublicCategories() {
  return (await readCatalog())?.categories ?? (process.env.READER_REQUEST_TAXONOMY === "true" ? requestCategories() : repo.listPublicCategories());
}

// Topics without published posts are omitted from the catalog but can still exist.
export async function getPublicCategoryPage(slug: string, options: PageOptions) {
  const catalog = await readCatalog();
  const category = catalog?.categories.find(item => item.slug === slug);
  if (catalog && !category && await missingTopic("categories", slug)) return null;
  if (!catalog || !category) return repo.getPublicCategoryPage(slug, options);
  const cards = catalog.cards.filter(card => card.category?.id === category.id);
  return { category, result: paginate(cards, options) };
}

export async function getPublicTagPage(slug: string, options: PageOptions) {
  const catalog = await readCatalog();
  const tag = catalog?.tags.find(item => item.slug === slug);
  if (catalog && !tag && await missingTopic("tags", slug)) return null;
  if (!catalog || !tag) return repo.getPublicTagPage(slug, options);
  const cards = catalog.cards.filter(card => card.tags.some(item => item.id === tag.id));
  return { tag, result: paginate(cards, options) };
}
