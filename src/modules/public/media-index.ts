import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/get-db";
import { assets } from "@/modules/assets/assets.schema";
import { isAllowedImageMimeType } from "@/modules/assets/assets.validation";
import { posts } from "@/modules/posts/posts.schema";
import { publishedPostFilter } from "@/modules/posts/posts.repository";
import { digest, media, parseSnapshot, type readSnapshot } from "./catalog";
import { catalogBinding, companion, readObject, saveCompanion } from "./catalog-store";

type Snapshot = NonNullable<Awaited<ReturnType<typeof readSnapshot>>>;
const records = z.array(media).max(5000);
type Entries = z.infer<typeof records>;
const schema = z.object({
  namespace:z.string().uuid(), generation:z.string().uuid(),
  digest:z.string().length(64), entries:records,
}).strict();

async function activeImageSources(html:string) {
  const { load } = await import("cheerio");
  const $ = load(html,null,false);
  return new Set($("img[src]").toArray().map(node => $(node).attr("src")));
}

export function validMediaIndex(body:string, namespace:string, generation:string) {
  const value = schema.parse(JSON.parse(body));
  if (value.namespace !== namespace || value.generation !== generation ||
      digest(JSON.stringify([namespace,generation,value.entries])) !== value.digest) return;
  if (new Set(value.entries.map(item => item.storageKey)).size !== value.entries.length) return;
  return value.entries;
}

// The side object is only a candidate list. Each HTTP request first checks the
// primary publication fence, even when a matching ETag or warm bytes exist.
export async function prepareMedia(snapshot:Snapshot) {
  const target = catalogBinding();
  if (!target) return;
  const {namespace} = target;
  const {generation} = snapshot;
  const side = companion(target,"media");
  const existing = await readObject(side).catch(() => undefined);
  if (existing) {
    const current = validMediaIndex(existing.body,namespace,generation);
    if (current) return current;
  }
  const published = await db.select({
    id:posts.id, html:posts.contentHtmlCache, markdown:posts.contentMarkdown, og:posts.ogAssetId,
  }).from(posts).where(publishedPostFilter()).limit(1001);
  const owners = new Map(published.map(post => [post.id,post]));
  if (owners.size !== snapshot.data.cards.length || snapshot.data.cards.some(c => !owners.has(c.post.id))) return;
  const rows = await db.select({
    id:assets.id, postId:assets.postId, storageKey:assets.storageKey,
    storageProvider:assets.storageProvider, mimeType:assets.mimeType, hash:assets.hash,
    publicUrl:assets.publicUrl,
  }).from(assets).innerJoin(posts,eq(posts.id,assets.postId)).where(sql`
    ${publishedPostFilter()} and not exists
    (select 1 from assets other where other.storage_key = ${assets.storageKey} and other.id <> ${assets.id})
  `).limit(5001);
  if (rows.length > 5000) return;
  const sources = new Map<string,Awaited<ReturnType<typeof activeImageSources>>>();
  const entries:Entries = [];
  for (const item of rows) {
    const { publicUrl } = item;
    const owner = owners.get(item.postId);
    if (!owner || !item.storageKey.startsWith("posts/"+owner.id+"/") ||
        publicUrl !== "/api/assets/"+item.storageKey || !isAllowedImageMimeType(item.mimeType) ||
        !["local","vercel-blob-private"].includes(item.storageProvider)) continue;
    if (!sources.has(owner.id)) {
      const html = owner.html?.trim() ? owner.html : await (await import("@/modules/markdown/markdown-renderer")).renderMarkdownToHtml(owner.markdown);
      sources.set(owner.id,await activeImageSources(html));
    }
    if (owner.og === item.id || sources.get(owner.id)?.has(publicUrl)) entries.push(item);
  }
  const checked = records.parse(entries);
  const body = JSON.stringify({namespace,generation,entries:checked,
    digest:digest(JSON.stringify([namespace,generation,checked]))});
  const latest = parseSnapshot((await readObject(target)).body,namespace);
  if (latest?.generation !== generation) return;
  await saveCompanion(side,body,Boolean(existing));
  return checked;
}

const inflight = new Map<string,Promise<Entries | undefined>>();
export async function referencedMedia(snapshot:Snapshot, postId:string, storageKey:string) {
  if (process.env.READER_INLINE_MEDIA !== "true" || !storageKey.startsWith("posts/"+postId+"/") ||
      !snapshot.data.cards.some(card => card.post.id === postId)) return;
  const key = process.env.READER_CATALOG_NAMESPACE + ":" + snapshot.generation;
  let task = inflight.get(key);
  if (!task) {
    task = prepareMedia(snapshot).catch(() => undefined).finally(() => inflight.delete(key));
    inflight.set(key,task);
  }
  return (await task)?.find(item => item.storageKey === storageKey && item.postId === postId);
}
