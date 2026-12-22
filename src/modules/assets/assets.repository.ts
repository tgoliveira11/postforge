import { catalogWrite } from "@/modules/public/catalog-writer";
import { and, desc, eq, isNotNull, lte, sql } from "drizzle-orm";
import { posts } from "@/modules/posts/posts.schema";
import { db } from "@/db/get-db";
import { assets } from "./assets.schema";
import type { Asset, CreateAssetMetadataInput, NewAsset } from "./assets.types";

export async function insertAsset(values: NewAsset): Promise<Asset> {
  return catalogWrite(async db => {
    const [row] = await db.insert(assets).values(values).returning();
    return row;
  });
}

export async function updateAssetById(
  id: string,
  values: Partial<NewAsset>
): Promise<Asset | undefined> {
  return catalogWrite(async db => {
    const [row] = await db
      .update(assets)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(assets.id, id))
      .returning();
    return row;
  });
}

export async function findAssetById(id: string): Promise<Asset | undefined> {
  const [row] = await db.select().from(assets).where(eq(assets.id, id)).limit(1);
  return row;
}

export async function listAssetsByPostId(postId: string): Promise<Asset[]> {
  return db
    .select()
    .from(assets)
    .where(eq(assets.postId, postId))
    .orderBy(desc(assets.createdAt));
}

export async function deleteAssetById(id: string): Promise<Asset | undefined> {
  return catalogWrite(async db => {
    const [row] = await db.delete(assets).where(eq(assets.id, id)).returning();
    return row;
  });
}

export async function createAssetMetadataRecord(
  input: CreateAssetMetadataInput
): Promise<Asset> {
  return insertAsset({
    postId: input.postId,
    storageProvider: input.storageProvider,
    storageKey: input.storageKey,
    publicUrl: input.publicUrl,
    originalFilename: input.originalFilename,
    safeFilename: input.safeFilename,
    mimeType: input.mimeType,
    fileSizeBytes: input.fileSizeBytes,
    width: input.width ?? null,
    height: input.height ?? null,
    altText: input.altText ?? null,
    caption: input.caption ?? null,
    hash: input.hash ?? null,
    createdBy: input.createdBy,
  });
}

export async function findAssetDeliveryRecord(storageKey: string, postId?: string) {
  const published = and(
    eq(posts.status, "published"), isNotNull(posts.publishedAt), lte(posts.publishedAt, new Date())
  )!;
  const [record, duplicate] = await db
    .select({
      asset: assets,
      referenced: sql<boolean>`coalesce(${posts.coverAssetId} = ${assets.id}
        or ${posts.ogAssetId} = ${assets.id}, false)`,
      published,
      // Historical rows can render Markdown without an HTML cache. Only bring
      // back a body for an eligible inline candidate, in the same SQL snapshot.
      legacy: sql<string | null>`case when ${published}
        and ${posts.coverAssetId} is distinct from ${assets.id}
        and ${posts.ogAssetId} is distinct from ${assets.id}
        and coalesce(${posts.contentHtmlCache}, '') ~ '^[[:space:]]*$'
        then ${posts.contentMarkdown} end`,
      inlineHtml: sql<string | null>`case when ${published}
        and ${posts.coverAssetId} is distinct from ${assets.id}
        and ${posts.ogAssetId} is distinct from ${assets.id}
        and length(${assets.publicUrl}) > 0 and strpos(${posts.contentHtmlCache}, ${assets.publicUrl}) > 0
        then ${posts.contentHtmlCache} end`,
    })
    .from(assets)
    .innerJoin(posts, eq(assets.postId, posts.id))
    .where(and(postId ? eq(assets.postId, postId) : undefined, eq(assets.storageKey, storageKey)))
    .limit(2);
  if (!record || duplicate) return;
  const { legacy, inlineHtml, ...delivery } = record;
  if ((legacy || inlineHtml) && delivery.published && delivery.asset.publicUrl) {
    const { renderMarkdownToHtml } = await import("@/modules/markdown/markdown-renderer");
    const { load } = await import("cheerio");
    const html = load(inlineHtml || await renderMarkdownToHtml(legacy ?? ""), null, false);
    delivery.referenced = html("img").toArray().some(image => html(image).attr("src") === delivery.asset.publicUrl);
  }
  return delivery;
}
