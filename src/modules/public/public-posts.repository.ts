import { idlePilot } from "@/lib/showcase-idle";
import { cache } from "react";
import { withReaderCache } from "./reader-cache";
import { and, asc, desc, eq, exists, inArray, isNotNull, ne, or, sql, type SQL } from "drizzle-orm";
import { buildPaginatedResult, type PaginatedResult } from "@/lib/pagination";
import { db } from "@/db/get-db";
import { categories } from "@/modules/categories/categories.schema";
import type { Category } from "@/modules/categories/categories.types";
import { assets } from "@/modules/assets/assets.schema";
import type { Asset } from "@/modules/assets/assets.types";
import { postTags, posts } from "@/modules/posts/posts.schema";
import { publishedPostFilter } from "@/modules/posts/posts.repository";
import type { Post } from "@/modules/posts/posts.types";
import { tags } from "@/modules/tags/tags.schema";
import type { Tag } from "@/modules/tags/tags.types";
import { getPublicPostOrderBy } from "./public-post-order";
import { publicPostCursorKey } from "@/modules/posts/public-post-cursor";

export type { PaginatedResult } from "@/lib/pagination";
export type PublicPostBundle = {
  post: Post;
  category: Category | null;
  tags: Tag[];
  coverAsset: Asset | null;
};

export type PublicArticle = PublicPostCard & {
  post: Pick<Post, "contentMarkdown" | "contentHtmlCache" | "canonicalUrl" | "seoTitle" |
    "seoDescription" | "ogTitle" | "ogDescription" | "ogAssetId">;
  socialAsset?: Pick<Asset, "publicUrl" | "altText"> | null;
};

export type PopularTag = Tag & {
  postCount: number;
};

export type PopularCategory = Category & {
  postCount: number;
};

export async function countPublishedPosts(options?: { excludePostId?: string }): Promise<number> {
  const where = options?.excludePostId
    ? and(publishedPostFilter(), ne(posts.id, options.excludePostId))
    : publishedPostFilter();

  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(posts)
    .where(where);
  return Number(row?.count ?? 0);
}

export async function listPublishedPostBundles(
  options: { limit?: number; offset?: number; excludePostId?: string } = {}
): Promise<PublicPostBundle[]> {
  const where = options.excludePostId
    ? and(publishedPostFilter(), ne(posts.id, options.excludePostId))
    : publishedPostFilter();

  const rows = await db
    .select()
    .from(posts)
    .where(where)
    .orderBy(...getPublicPostOrderBy())
    .limit(options.limit ?? 12)
    .offset(options.offset ?? 0);

  return hydrateList(rows);
}

export async function listPublishedPostBundlesPaginated(options: {
  page: number;
  pageSize: number;
  excludePostId?: string;
}): Promise<PaginatedResult<PublicPostBundle>> {
  const offset = (options.page - 1) * options.pageSize;
  const where = options.excludePostId
    ? and(publishedPostFilter(), ne(posts.id, options.excludePostId))
    : publishedPostFilter();

  const [rows, totalItems] = await Promise.all([
    db
      .select()
      .from(posts)
      .where(where)
      .orderBy(...getPublicPostOrderBy())
      .limit(options.pageSize)
      .offset(offset),
    countPublishedPosts({ excludePostId: options.excludePostId }),
  ]);

  const items = await hydrateList(rows);

  return buildPaginatedResult(items, {
    page: options.page,
    pageSize: options.pageSize,
    totalItems,
  });
}

export const getPublishedPostBundleBySlug = cache(async (slug: string): Promise<PublicPostBundle | null> => {
  const [post] = await db
    .select()
    .from(posts)
    .where(and(eq(posts.slug, slug), publishedPostFilter()))
    .limit(1);

  if (!post) return null;
  return hydratePostBundle(post);
});

function searchPredicate(query: string): SQL {
  return and(
    publishedPostFilter(),
    sql`to_tsvector('english', coalesce(${posts.title}, '') || ' ' || coalesce(${posts.excerpt}, '') || ' ' || coalesce(${posts.contentMarkdown}, '')) @@ plainto_tsquery('english', ${query})`
  )!;
}

export async function searchPublishedPostBundles(
  query: string,
  options: { limit?: number; offset?: number } = {}
): Promise<PublicPostBundle[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const rows = await db
    .select()
    .from(posts)
    .where(searchPredicate(trimmed))
    .orderBy(desc(posts.publishedAt))
    .limit(options.limit ?? 12)
    .offset(options.offset ?? 0);

  return hydrateList(rows);
}

export async function listPublishedPostBundlesByCategorySlug(
  categorySlug: string,
  options: { limit?: number; offset?: number } = {}
): Promise<{ category: Category; posts: PublicPostBundle[] } | null> {
  const [category] = await db
    .select()
    .from(categories)
    .where(eq(categories.slug, categorySlug))
    .limit(1);

  if (!category) return null;

  const rows = await db
    .select()
    .from(posts)
    .where(and(eq(posts.categoryId, category.id), publishedPostFilter()))
    .orderBy(...getPublicPostOrderBy())
    .limit(options.limit ?? 12)
    .offset(options.offset ?? 0);

  const bundles = await hydrateList(rows);
  return { category, posts: bundles };
}

export async function listPublishedPostBundlesByTagSlug(
  tagSlug: string,
  options: { limit?: number; offset?: number } = {}
): Promise<{ tag: Tag; posts: PublicPostBundle[] } | null> {
  const [tag] = await db.select().from(tags).where(eq(tags.slug, tagSlug)).limit(1);
  if (!tag) return null;

  const rows = await db
    .select({ post: posts })
    .from(postTags)
    .innerJoin(posts, eq(postTags.postId, posts.id))
    .where(and(eq(postTags.tagId, tag.id), publishedPostFilter()))
    .orderBy(...getPublicPostOrderBy())
    .limit(options.limit ?? 12)
    .offset(options.offset ?? 0);

  const bundles = await hydrateList(rows.map(row => row.post));
  return { tag, posts: bundles };
}

type PublicPageOptions = { page: number; pageSize: number };

async function paginatePublicPosts(
  where: SQL,
  order: SQL[],
  options: PublicPageOptions,
): Promise<PaginatedResult<PublicPostBundle>> {
  const [count] = await db.select({ total: sql<number>`count(*)::int` }).from(posts).where(where);
  const result = buildPaginatedResult<PublicPostBundle>([], { ...options, totalItems: count?.total ?? 0 });
  if (result.totalItems === 0) return result;

  const rows = await db.select().from(posts).where(where).orderBy(...order)
    .limit(result.pageSize).offset((result.page - 1) * result.pageSize);
  return { ...result, items: await hydrateList(rows) };
}

export function searchPublicPostsPage(query: string, options: PublicPageOptions) {
  const trimmed = query.trim();
  if (!trimmed) return Promise.resolve(buildPaginatedResult<PublicPostBundle>([], { ...options, totalItems: 0 }));
  return paginatePublicPosts(searchPredicate(trimmed), [desc(posts.publishedAt), asc(posts.id)], options);
}

export async function getPublicCategoryPage(slug: string, options: PublicPageOptions) {
  const [category] = await db.select().from(categories).where(eq(categories.slug, slug)).limit(1);
  if (!category) return null;
  const where = and(eq(posts.categoryId, category.id), publishedPostFilter())!;
  return { category, result: await paginatePublicPosts(where, getPublicPostOrderBy(), options) };
}

export async function getPublicTagPage(slug: string, options: PublicPageOptions) {
  const [tag] = await db.select().from(tags).where(eq(tags.slug, slug)).limit(1);
  if (!tag) return null;
  const tagMatch = db.select({ tagId: postTags.tagId }).from(postTags)
    .where(and(eq(postTags.postId, posts.id), eq(postTags.tagId, tag.id)));
  const where = and(publishedPostFilter(), exists(tagMatch))!;
  return { tag, result: await paginatePublicPosts(where, getPublicPostOrderBy(), options) };
}

export async function listPublicTags(client = db): Promise<PopularTag[]> {
  return client
    .select({
      id: tags.id,
      name: tags.name,
      slug: tags.slug,
      createdAt: tags.createdAt,
      updatedAt: tags.updatedAt,
      postCount: sql<number>`count(distinct ${posts.id})::int`,
    })
    .from(tags)
    .innerJoin(postTags, eq(tags.id, postTags.tagId))
    .innerJoin(posts, eq(postTags.postId, posts.id))
    .where(publishedPostFilter())
    .groupBy(tags.id, tags.name, tags.slug, tags.createdAt, tags.updatedAt)
    .orderBy(desc(sql`count(distinct ${posts.id})`), asc(tags.name));
}

export async function listPopularTags(limit: number): Promise<PopularTag[]> {
  const rows = await listPublicTags();
  return rows.slice(0, limit);
}

export async function listPublicCategories(client = db): Promise<PopularCategory[]> {
  return client
    .select({
      id: categories.id,
      name: categories.name,
      slug: categories.slug,
      description: categories.description,
      createdAt: categories.createdAt,
      updatedAt: categories.updatedAt,
      postCount: sql<number>`count(distinct ${posts.id})::int`,
    })
    .from(categories)
    .innerJoin(posts, eq(categories.id, posts.categoryId))
    .where(publishedPostFilter())
    .groupBy(
      categories.id,
      categories.name,
      categories.slug,
      categories.description,
      categories.createdAt,
      categories.updatedAt
    )
    .orderBy(desc(sql`count(distinct ${posts.id})`), asc(categories.name));
}

export async function listPopularCategories(limit: number): Promise<PopularCategory[]> {
  const rows = await listPublicCategories();
  return rows.slice(0, limit);
}

export async function listAllTags(): Promise<Tag[]> {
  return db.select().from(tags).orderBy(asc(tags.name));
}

export async function listAllCategories(): Promise<Category[]> {
  return db.select().from(categories).orderBy(asc(categories.name));
}

export async function getPublishedNeighbors(
  currentPostId: string
): Promise<{ previous: Post | null; next: Post | null }> {
  const now = new Date();
  const [rank, publishedEpoch, updatedEpoch, id] = publicPostCursorKey(posts);
  const [current] = await db.select({
    rank: sql<string>`${rank}::text`,
    publishedEpoch: sql<string>`${publishedEpoch}::text`,
    updatedEpoch: sql<string>`${updatedEpoch}::text`,
    id: posts.id,
  }).from(posts).where(and(eq(posts.id, currentPostId), publishedPostFilter(now))).limit(1);
  if (!current) return { previous: null, next: null };

  const key = sql`(${rank}, ${publishedEpoch}, ${updatedEpoch}, ${id})`;
  const cursor = sql`(${current.rank}::bigint, ${current.publishedEpoch}::numeric,
    ${current.updatedEpoch}::numeric, ${current.id}::uuid)`;

  const neighbor = (previous: boolean) => {
    const order = previous ? desc : asc;
    return db
      .select()
      .from(posts)
      .where(and(publishedPostFilter(now), previous ? sql`${key} < ${cursor}` : sql`${key} > ${cursor}`))
      .orderBy(order(rank), order(publishedEpoch), order(updatedEpoch), order(id))
      .limit(1);
  };

  const [[previous], [next]] = await Promise.all([neighbor(true), neighbor(false)]);
  return { previous: previous ?? null, next: next ?? null };
}

export async function listRelatedPublishedPostBundles(
  bundle: PublicPostCard,
  limit = 3,
): Promise<PublicPostBundle[]> {
  const tagIds = bundle.tags.map(({ id }) => id);
  const categoryId = bundle.post.categoryId;
  const count = Math.min(12, Math.floor(limit));
  if (!Number.isFinite(count) || count <= 0 || (!categoryId && tagIds.length === 0)) return [];

  const sameCategory = categoryId ? eq(posts.categoryId, categoryId) : sql`false`;
  const sharedTags = tagIds.length > 0
    ? sql<number>`(
        select count(*) from ${postTags}
        where ${postTags.postId} = ${posts.id} and ${inArray(postTags.tagId, tagIds)}
      )`
    : sql<number>`0`;
  const categoryRank = sql`case when ${sameCategory} then 1 else 0 end`;
  const rows = await db.select().from(posts)
    .where(and(
      publishedPostFilter(),
      ne(posts.id, bundle.post.id),
      or(sameCategory, sql`${sharedTags} > 0`),
    ))
    .orderBy(desc(categoryRank), desc(sharedTags), ...getPublicPostOrderBy())
    .limit(count);

  return hydrateList(rows);
}

export async function listPublishedPostsForFeed(limit = 50): Promise<PublicPostBundle[]> {
  const rows = await db
    .select()
    .from(posts)
    .where(publishedPostFilter())
    .orderBy(...getPublicPostOrderBy())
    .limit(limit);

  return hydrateList(rows);
}

export async function listPublishedSlugs(): Promise<Array<{ slug: string; updatedAt: Date }>> {
  return db
    .select({ slug: posts.slug, updatedAt: posts.updatedAt })
    .from(posts)
    .where(publishedPostFilter())
    .orderBy(desc(posts.publishedAt));
}

export async function listPublishedPostsWithPublicOrder(): Promise<Post[]> {
  return db
    .select()
    .from(posts)
    .where(and(publishedPostFilter(), isNotNull(posts.publicOrder)))
    .orderBy(asc(posts.publicOrder), desc(posts.publishedAt));
}

function hydratePostBundle(post: Post) {
  return withReaderCache(post, loadPostBundle);
}

async function loadPostBundle(post: Post): Promise<PublicPostBundle> {
  const [categoryRow, tagRows, coverAsset] = await Promise.all([
    post.categoryId
      ? db.select().from(categories).where(eq(categories.id, post.categoryId)).limit(1)
      : Promise.resolve([]),
    db
      .select({ tag: tags })
      .from(postTags)
      .innerJoin(tags, eq(postTags.tagId, tags.id))
      .where(eq(postTags.postId, post.id))
      .orderBy(asc(tags.name)),
    post.coverAssetId
      ? db.select().from(assets).where(eq(assets.id, post.coverAssetId)).limit(1)
      : Promise.resolve([]),
  ]);

  return {
    post,
    category: categoryRow[0] ?? null,
    tags: tagRows.map((row) => row.tag),
    coverAsset: coverAsset[0] ?? null,
  };
}

export async function findAssetById(assetId: string): Promise<Asset | null> {
  const [asset] = await db.select().from(assets).where(eq(assets.id, assetId)).limit(1);
  return asset ?? null;
}

// Showcase cards render the category and cover, but never tags or topic lists.
export async function listShowcaseCards(limit: number): Promise<PublicPostBundle[]> {
  const rows = await db
    .select({ post: posts, category: categories, coverAsset: assets })
    .from(posts)
    .leftJoin(categories, eq(categories.id, posts.categoryId))
    .leftJoin(assets, eq(assets.id, posts.coverAssetId))
    .where(publishedPostFilter())
    .orderBy(...getPublicPostOrderBy())
    .limit(limit);
  return rows.map(row => ({ ...row, tags: [] }));
}

// Group cache misses within one result set only. Never share a post list across requests.
function hydrateList(rows: Post[]) {
  if (!idlePilot() || rows.length < 2) return Promise.all(rows.map(hydratePostBundle));
  const missing: Post[] = [];
  let batch: ReturnType<typeof loadRelations> | undefined;
  return Promise.all(rows.map(post => withReaderCache(post, async current => {
    missing.push(current);
    // withReaderCache calls its loader synchronously on a miss.
    batch ??= Promise.resolve().then(() => loadRelations(missing));
    const { byCategory, byAsset, byPost } = await batch;
    return {
      post: current,
      category: byCategory.get(current.categoryId ?? "") ?? null,
      coverAsset: byAsset.get(current.coverAssetId ?? "") ?? null,
      tags: byPost.get(current.id) ?? [],
    };
  })));
}

async function loadRelations(rows: Pick<Post, "id" | "categoryId" | "coverAssetId">[], client = db) {
  const categoryIds = [...new Set(rows.flatMap(p => p.categoryId ? [p.categoryId] : []))];
  const assetIds = [...new Set(rows.flatMap(p => p.coverAssetId ? [p.coverAssetId] : []))];
  const [categoryRows, assetRows, tagRows] = await Promise.all([
    categoryIds.length ? client.select().from(categories).where(inArray(categories.id, categoryIds)) : [],
    assetIds.length ? client.select().from(assets).where(inArray(assets.id, assetIds)) : [],
    client.select({ postId: postTags.postId, tag: tags }).from(postTags)
      .innerJoin(tags, eq(postTags.tagId, tags.id))
      .where(inArray(postTags.postId, rows.map(p => p.id)))
      .orderBy(asc(tags.name)),
  ]);
  const byPost = new Map<string, Tag[]>();
  for (const { postId, tag } of tagRows) {
    const list = byPost.get(postId) ?? [];
    list.push(tag);
    byPost.set(postId, list);
  }
  return {
    byPost,
    byCategory: new Map(categoryRows.map(row => [row.id, row])),
    byAsset: new Map(assetRows.map(row => [row.id, row])),
  };
}

export type PublicPostCard = {
  post: Pick<Post, "id" | "title" | "slug" | "excerpt" | "publishedAt" | "updatedAt" |
    "featured" | "pinned" | "categoryId" | "coverAssetId" | "readingTimeMinutes">;
  category: Category | null;
  tags: Tag[];
  coverAsset: Pick<Asset, "id" | "postId" | "publicUrl" | "altText" | "width" | "height"> | null;
};

// The writer must bypass request and reader caches, including cached relations.
export async function loadCatalogData(client = db) {
  const rows = await client.select({
    id: posts.id, title: posts.title, slug: posts.slug, excerpt: posts.excerpt,
    publishedAt: posts.publishedAt, updatedAt: posts.updatedAt, featured: posts.featured,
    pinned: posts.pinned, categoryId: posts.categoryId, coverAssetId: posts.coverAssetId,
    readingTimeMinutes: posts.readingTimeMinutes,
  }).from(posts).where(publishedPostFilter()).orderBy(...getPublicPostOrderBy()).limit(1001);
  if (rows.length > 1000) throw new Error("Reader catalog exceeds 1000 posts");
  const [relations, publicTags, publicCategories] = await Promise.all([
    loadRelations(rows, client), listPublicTags(client), listPublicCategories(client),
  ]);
  const cards = rows.map(post => {
    const asset = relations.byAsset.get(post.coverAssetId ?? "");
    return {
      post,
      category: relations.byCategory.get(post.categoryId ?? "") ?? null,
      tags: relations.byPost.get(post.id) ?? [],
      coverAsset: asset?.postId === post.id ? {
        id: asset.id, postId: asset.postId, publicUrl: asset.publicUrl,
        altText: asset.altText, width: asset.width, height: asset.height,
      } : null,
    } satisfies PublicPostCard;
  });
  return { cards, tags: publicTags, categories: publicCategories };
}
