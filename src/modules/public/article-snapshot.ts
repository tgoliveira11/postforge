import { renderMarkdownToHtml } from "@/modules/markdown/markdown-renderer";
import { cache } from "react";
import { gunzipSync } from "node:zlib";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { assets } from "@/modules/assets/assets.schema";
import { db } from "@/db/get-db";
import { posts } from "@/modules/posts/posts.schema";
import { publishedPostFilter } from "@/modules/posts/posts.repository";
import { catalogBinding, readObject, companion, saveCompanion, limit } from "./catalog-store";
import { digest, encodeCatalog, parseSnapshot, readSnapshot } from "./catalog";

type Snapshot = NonNullable<Awaited<ReturnType<typeof readSnapshot>>>;
const text = z.string().nullable();
const articles = z.array(z.object({
  id: z.string().uuid(), slug: z.string(), updatedAt: z.coerce.date(),
  images: z.array(z.object({
    id:z.string().uuid(), publicUrl:z.string(), width:z.number().nullable(), height:z.number().nullable(), altText:text,
  }).strict()).default([]),
  htmlDigest: text, contentMarkdown: z.string(), canonicalUrl: text, seoTitle: text, seoDescription: text,
  ogTitle: text, ogDescription: text, ogAssetId: z.string().uuid().nullable(),
}).strict()).max(1000);
type Rows = z.infer<typeof articles>;

function matches(rows: Rows, snapshot: Snapshot) {
  const byId = new Map(rows.map(row => [row.id, row]));
  return rows.length === snapshot.data.cards.length && snapshot.data.cards.every(({post}) => {
    const row = byId.get(post.id);
    return row?.slug === post.slug && row.updatedAt.getTime() === post.updatedAt.getTime();
  });
}

export function decodeArticles(body: string, snapshot: Snapshot, namespace: string) {
  if (!body.startsWith("gz1:") || Buffer.byteLength(body) > limit) return;
  const raw = gunzipSync(Buffer.from(body.slice(4), "base64"), {maxOutputLength:limit});
  const record = JSON.parse(raw.toString("utf8"));
  if (record.namespace !== namespace || record.generation !== snapshot.generation ||
      record.digest !== digest(record.payload)) return;
  const rows = articles.parse(JSON.parse(record.payload));
  if (matches(rows, snapshot)) return rows;
}

// This single replaceable object never authorizes reads. Every request first
// checks the uncached publication fence, including on a warm process.
async function load(snapshot: Snapshot) {
  const target = catalogBinding();
  if (!target) return;
  const side = companion(target, "articles");
  const { namespace } = target;
  const existing = await readObject(side).catch(() => undefined);
  if (existing) {
    const rows = decodeArticles(existing.body, snapshot, namespace);
    if (rows) return rows;
  }
  const articlesWithCache = await db.select({
    contentHtmlCache: posts.contentHtmlCache,
    id: posts.id, slug: posts.slug, updatedAt: posts.updatedAt,
    contentMarkdown: posts.contentMarkdown, canonicalUrl: posts.canonicalUrl,
    seoTitle: posts.seoTitle, seoDescription: posts.seoDescription,
    ogTitle: posts.ogTitle, ogDescription: posts.ogDescription, ogAssetId: posts.ogAssetId,
  }).from(posts).where(publishedPostFilter()).limit(1001);
  const rows = articles.parse(articlesWithCache.map(({ contentHtmlCache, ...post }) => ({
    ...post, htmlDigest: contentHtmlCache?.trim() ? digest(contentHtmlCache) : null,
  })));
  if (!matches(rows, snapshot)) return;
  const byId = new Map(rows.map(row => [row.id,row]));
  const images = await db.select({
    id:assets.id, postId:assets.postId, publicUrl:assets.publicUrl, width:assets.width, height:assets.height, altText:assets.altText,
  }).from(assets).innerJoin(posts,eq(posts.id,assets.postId)).where(publishedPostFilter()).limit(5001);
  if (images.length > 5000) return;
  for (const {postId, ...image} of images) {
    const row = byId.get(postId);
    if (row && (row.ogAssetId === image.id ||
        (image.publicUrl.startsWith("/api/assets/posts/" + postId + "/") && row.contentMarkdown.includes(image.publicUrl)))) {
      row.images.push(image);
    }
  }
  const payload = JSON.stringify(rows);
  const body = encodeCatalog(JSON.stringify({namespace,generation:snapshot.generation,payload,digest:digest(payload)}));
  const latest = parseSnapshot((await readObject(target)).body, namespace);
  if (latest?.generation !== snapshot.generation) return;
  await saveCompanion(side, body, Boolean(existing));
  return rows;
}

const building = new Map<string, Promise<Rows | undefined>>();
export const articleRows = cache(async (snapshot: Snapshot) => {
  if (process.env.READER_ARTICLES !== "true") return;

  const key = JSON.stringify([process.env.READER_CATALOG_NAMESPACE, snapshot.generation]);
  const pending = building.get(key);
  if (pending) return pending;
  const task = load(snapshot).catch(() => undefined).finally(() => building.delete(key));
  building.set(key, task);
  return task;
});

export const articlePage = cache(async (slug: string) => {
  if (process.env.READER_ARTICLES !== "true") return;
  const snapshot = await readSnapshot();
  if (!snapshot) return;
  const cards = snapshot.data.cards;
  const index = cards.findIndex(card => card.post.slug === slug);
  if (index < 0) return;
  const card = cards[index];
  const row = (await articleRows(snapshot))?.find(item => item.id === card.post.id);
  if (!row) return;

  // Match SQL ordering: same category first, then shared tags, then catalog order.
  const tags = new Set(card.tags.map(t => t.id));
  const related = cards.filter(c => c !== card).map(c => ({
    card: c,
    same: Number(Boolean(card.post.categoryId && c.post.categoryId === card.post.categoryId)),
    shared: c.tags.filter(t => tags.has(t.id)).length,
  })).filter(c => c.same || c.shared)
    .sort((a, b) => b.same - a.same || b.shared - a.shared)
    .slice(0, 3).map(item => item.card);
  // Never place executable HTML in the companion. Older or customized renderers
  // may produce different content, in which case retain the live database path.
  const { images, htmlDigest, ...detail } = row;
  const socialAsset = row.ogAssetId ? images.find(image => image.id === row.ogAssetId) : card.coverAsset;
  if (row.ogAssetId && !socialAsset) return;
  const contentHtmlCache = htmlDigest
    ? await renderMarkdownToHtml(row.contentMarkdown).catch(() => null)
    : null;
  if (htmlDigest && (!contentHtmlCache || digest(contentHtmlCache) !== htmlDigest)) return;
  return {
    images,
    bundle: {
      ...card,
      post: { ...card.post, ...detail, contentHtmlCache },
      socialAsset,
    },
    neighbors: { previous: cards[index - 1]?.post ?? null, next: cards[index + 1]?.post ?? null },
    related,
  };
});
