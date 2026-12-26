import { cache } from "react";
import { z } from "zod";
import { digest, parseSnapshot, readSnapshot } from "./catalog";
import { catalogBinding, companion, readObject, saveCompanion } from "./catalog-store";

const hash = z.string().regex(/^[0-9a-f]{64}$/);
const internal = /^\/(?:[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\/?)?$/;
const routes = z
  .object({
    namespace: z.string().uuid(),
    generation: z.string().uuid(),
    tags: z.array(hash).max(10000),
    categories: z.array(hash).max(10000),
    aliases: z
      .array(z.tuple([hash, z.string().max(2048).nullable()]))
      .max(10000)
      .nullable(),
  })
  .strict();
const envelope = z.object({ payload: z.string(), digest: hash }).strict();

export function decodeRoutes(body: string, namespace: string, generation: string) {
  const record = envelope.parse(JSON.parse(body));
  if (digest(record.payload) !== record.digest) return;
  const data = routes.parse(JSON.parse(record.payload));
  if (data.namespace === namespace && data.generation === generation) return data;
}

const current = cache(async () => {
  if (process.env.READER_PREPARE_ON_WRITE !== "true") return;
  try {
    const snapshot = await readSnapshot();
    const target = catalogBinding();
    if (!snapshot || !target) return;
    const stored = await readObject(companion(target, "routes"));
    return decodeRoutes(stored.body, target.namespace, snapshot.generation);
  } catch {
    return;
  }
});

export async function missingTopic(kind: "tags" | "categories", slug: string) {
  const index = await current();
  return !!index && !index[kind].includes(digest(slug));
}

// undefined means unknown, null means proven absent. Only simple internal
// paths are projected. Complex destinations keep the repository semantics.
export async function lookupAlias(path: string) {
  const aliases = (await current())?.aliases;
  if (!aliases) return;
  const key = digest(path);
  const entry = aliases.find(([source]) => source === key);
  if (!entry) return null;
  if (entry[1] && internal.test(entry[1])) return { targetPath: entry[1] };
}

export async function prepareRoutes(generation: string) {
  const target = catalogBinding();
  if (!target) return;
  const { namespace } = target;
  const { publisherDb } = await import("@/db/get-db");
  const { tags } = await import("@/modules/tags/tags.schema");
  const { categories } = await import("@/modules/categories/categories.schema");
  const { redirects } = await import("@/modules/redirects/redirects.schema");
  const { guardedRedirects } = await import("@/modules/redirects/redirect-index");
  const client = publisherDb();
  const tagRows = await client.select({ slug: tags.slug }).from(tags).limit(10001);
  const categoryRows = await client.select({ slug: categories.slug }).from(categories).limit(10001);
  const rows =
    process.env.READER_REDIRECT_INDEX === "true" && (await guardedRedirects())
      ? await client
          .select({ path: redirects.sourcePath, to: redirects.targetPath })
          .from(redirects)
          .limit(10001)
      : null;
  const payload = JSON.stringify(
    routes.parse({
      namespace,
      generation,
      tags: tagRows.map((row) => digest(row.slug)),
      categories: categoryRows.map((row) => digest(row.slug)),
      aliases: rows?.map((row) => [digest(row.path), internal.test(row.to) ? row.to : null]) ?? null,
    }),
  );
  const side = companion(target, "routes");
  const existing = await readObject(side).catch(() => undefined);
  const latest = parseSnapshot((await readObject(target)).body, namespace);
  if (latest?.generation !== generation) return;
  await saveCompanion(side, JSON.stringify({ payload, digest: digest(payload) }), !!existing);
}
