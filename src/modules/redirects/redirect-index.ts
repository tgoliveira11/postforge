import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/get-db";
import { digest, parseSnapshot, readSnapshot } from "@/modules/public/catalog";
import { catalogBinding, readObject, companion, saveCompanion, limit } from "@/modules/public/catalog-store";
import { redirects } from "./redirects.schema";

// Installation is independent of the application deploy. Check the actual
// statement trigger before switching writers or building a negative index.
export async function guardedRedirects() {
  if (process.env.READER_CATALOG !== "true") return false;
  const [row] = await db.execute(sql`
    select exists (
      select from pg_catalog.pg_trigger t
      join pg_catalog.pg_proc p on p.oid=t.tgfoid
      join pg_catalog.pg_namespace n on n.oid=p.pronamespace
      where t.tgrelid='public.redirects'::regclass and t.tgname='catalog_guard'
        and t.tgenabled='A' and t.tgtype=62 and t.tgqual is null
        and n.nspname='postforge_reader' and p.proname='require_fence'
    ) as guarded`);
  return row?.guarded === true;
}

const indexSchema = z.object({
  generation:z.string().uuid(), namespace:z.string().uuid(), digest:z.string().length(64),
  hashes:z.array(z.string().regex(/^[0-9a-f]{64}$/)).max(10000),
}).strict();

export function verifyIndex(body:string, generation:string, namespace:string) {
  const index = indexSchema.parse(JSON.parse(body));
  if (index.generation !== generation || index.namespace !== namespace ||
      index.digest !== digest(JSON.stringify([namespace,generation,index.hashes]))) return;
  return new Set(index.hashes);
}

async function loadIndex(generation:string) {
  const target = catalogBinding();
  if (!target) return;
  const {namespace} = target;
  const side = companion(target, "redirects");
  const existing = await readObject(side).catch(() => undefined);
  if (existing) {
    const cached = verifyIndex(existing.body,generation,namespace);
    if (cached) return cached;
  }
  if (!await guardedRedirects()) return;
  const rows = await db.select({path:redirects.sourcePath}).from(redirects).limit(10001);
  if (rows.length > 10000) return;
  const hashes = rows.map(row => digest(row.path));
  const body = JSON.stringify({namespace,generation,hashes,digest:digest(JSON.stringify([namespace,generation,hashes]))});
  if (Buffer.byteLength(body) > limit) return;
  const latest = parseSnapshot((await readObject(target)).body,namespace);
  if (latest?.generation !== generation) return;
  await saveCompanion(side, body, Boolean(existing));
  return new Set(hashes);
}

const inflight = new Map<string,Promise<Set<string> | undefined>>();

// Only exclude absent paths. A hit always resolves the current target in SQL.
export async function absentRedirect(path:string) {
  if (process.env.READER_REDIRECT_INDEX !== "true") return false;
  const snapshot = await readSnapshot();
  if (!snapshot) return false;
  const key = JSON.stringify([process.env.READER_CATALOG_NAMESPACE, snapshot.generation]);
  let task = inflight.get(key);
  if (!task) {
    task = loadIndex(snapshot.generation).catch(() => undefined).finally(() => inflight.delete(key));
    inflight.set(key,task);
  }
  const hashes = await task;
  return hashes ? !hashes.has(digest(path)) : false;
}
