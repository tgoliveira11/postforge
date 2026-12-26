import { randomUUID } from "node:crypto";
import { and, eq, gt, inArray, sql } from "drizzle-orm";
import { db, publisherDb } from "@/db/get-db";
import { assets } from "@/modules/assets/assets.schema";
import { blogSettings } from "@/modules/settings/blog-settings.schema";
import { posts } from "@/modules/posts/posts.schema";
import { catalogBinding, replaceObject } from "./catalog-store";
import { catalogSchema, digest, encodeCatalog, settingKeys } from "./catalog";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
async function lock(tx: Tx) {
  await tx.execute(sql`select pg_advisory_xact_lock(13744683)`);
}

async function generate() {
  const client = publisherDb();
  const repo = await import("./public-posts.repository");
  const [future] = await client.select({ id: posts.id }).from(posts)
    .where(and(eq(posts.status, "published"), gt(posts.publishedAt, new Date()))).limit(1);
  // A future public timestamp may become eligible without another write.
  if (future) return;
  const {cards,tags,categories} = await repo.loadCatalogData(client);
  const settings = await client.select({key:blogSettings.key,value:blogSettings.value}).from(blogSettings)
    .where(inArray(blogSettings.key,[...settingKeys]));
  if (cards.length > 1000) return;
  const media = await client.select({
    id: assets.id, postId: assets.postId, storageKey: assets.storageKey,
    storageProvider: assets.storageProvider, mimeType: assets.mimeType, hash: assets.hash, publicUrl: assets.publicUrl,
  }).from(assets).innerJoin(posts, and(eq(posts.id, assets.postId), eq(posts.coverAssetId, assets.id)))
    .where(sql`not exists (select 1 from assets other where other.storage_key = ${assets.storageKey}
      and other.id <> ${assets.id})`);
  const covers = new Map(cards.map(c => [c.post.id, c.coverAsset]));
  const data = catalogSchema.parse({
    cards, tags, categories, settings,
    media: media.filter(m => {
      const cover = covers.get(m.postId);
      return cover?.id === m.id && cover.publicUrl === "/api/assets/" + m.storageKey &&
        m.storageKey.startsWith("posts/" + m.postId + "/");
    }),
  });
  return JSON.stringify(data);
}

export async function catalogTransaction<T>(write: (tx: Tx) => Promise<T>): Promise<T> {
  if (process.env.READER_CATALOG !== "true") return db.transaction(write);
  const target = catalogBinding();
  if (!target) throw Error("Missing catalog binding");
  const binding = target.url || target.file;
  const generation = randomUUID();
  const header = { schema: 1, namespace: target.namespace, generation };
  const writer = publisherDb();
  const { result, fence } = await writer.transaction(async tx => {
    await lock(tx);
    const [guard] = await tx.execute(sql`
      select count(*)::int as n from pg_trigger where tgname='catalog_guard' and tgenabled='A'
      and tgtype=62 and tgqual is null and tgfoid='postforge_reader.require_fence()'::regprocedure
      and tgrelid in ('public.posts'::regclass,'public.tags'::regclass,'public.categories'::regclass,
        'public.post_tags'::regclass,'public.assets'::regclass,'public.blog_settings'::regclass)`);
    if (guard.n !== 6) throw Error("Missing catalog guards");
    const [current] = await tx.execute(sql`select binding from postforge_reader.catalog`);
    if (current?.binding !== binding) throw Error("Catalog binding mismatch");
    await tx.execute(sql`update postforge_reader.catalog set generation=${generation},writer=pg_current_xact_id()
      where binding=${binding}`);
    const result = await write(tx);
    const fence = await replaceObject(target, JSON.stringify({ ...header, state: "pending" }));
    return { result, fence };
  });
  // Failure after commit must leave readers on SQL, never retry the mutation.
  try {
    const payload = await generate();
    if (!payload) return result;
    const promoted = await writer.transaction(async tx => {
      await lock(tx);
      const [latest] = await tx.execute(sql`select generation from postforge_reader.catalog`);
      if (latest.generation === generation) {
        const body = JSON.stringify({ ...header, state: "ready", payload, digest: digest(payload) });
        await replaceObject(target, encodeCatalog(body), fence);
        return true;
      }
      return false;
    });
    if (promoted && process.env.READER_PREPARE_ON_WRITE === "true") {
      const snapshot = { generation, data: catalogSchema.parse(JSON.parse(payload)) };
      const tasks: Promise<unknown>[] = [
        import("./reader-routes").then(m => m.prepareRoutes(generation)),
      ];
      if (process.env.READER_ARTICLES === "true") {
        tasks.push(import("./article-snapshot").then(m => m.articleRows(snapshot)));
      }
      if (process.env.READER_INLINE_MEDIA === "true") {
        tasks.push(import("./media-index").then(m => m.prepareMedia(snapshot)));
      }
      // Publication already committed. Failed companions only affect read cost.
      const results = await Promise.allSettled(tasks);
      if (results.some(item => item.status === "rejected")) {
        console.warn("Reader companion unavailable. Authoritative fallback remains enabled.");
      }
    }
  } catch {
    console.warn("Catalog refresh failed. Live reads remain enabled.");
  }
  return result;
}

export function catalogWrite<T>(write: (client: Pick<Tx,"insert"|"update"|"delete"|"select">) => Promise<T>) {
  return process.env.READER_CATALOG === "true" ? catalogTransaction(write) : write(db);
}
