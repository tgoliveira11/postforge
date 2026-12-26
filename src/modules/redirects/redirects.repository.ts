import { lookupAlias } from "@/modules/public/reader-routes";
import { catalogWrite } from "@/modules/public/catalog-writer";
import { absentRedirect, guardedRedirects } from "./redirect-index";
import { snapshot } from "@/db/showcase-snapshot";
import { idlePilot } from "@/lib/showcase-idle";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db/get-db";
import { redirects } from "./redirects.schema";
import type { NewRedirect, Redirect } from "./redirects.types";

export async function insertRedirect(values: NewRedirect): Promise<Redirect> {
  const write = (client: Pick<typeof db, "insert">) => client.insert(redirects).values(values).returning();
  const [row] = await guardedRedirects() ? await catalogWrite(write) : await write(db);
  sources.clear();
  return row;
}

export async function findRedirectBySourcePath(sourcePath: string): Promise<Redirect | undefined> {
  const [row] = await db
    .select()
    .from(redirects)
    .where(eq(redirects.sourcePath, sourcePath))
    .limit(1);
  return row;
}

export async function listRedirects(): Promise<Redirect[]> {
  return db.select().from(redirects).orderBy(asc(redirects.sourcePath));
}

export async function deleteRedirectById(id: string): Promise<boolean> {
  const write = (client: Pick<typeof db, "delete">) => client
    .delete(redirects)
    .where(eq(redirects.id, id))
    .returning({ id: redirects.id });
  const result = await guardedRedirects() ? await catalogWrite(write) : await write(db);
  sources.clear();
  return result.length > 0;
}

const sources = snapshot(async () => {
  const rows = await db.select({ path: redirects.sourcePath }).from(redirects).limit(2049);
  return rows.length > 2048 ? null : new Set(rows.map(row => row.path));
});

export async function publicRedirect(path: string) {
  if (process.env.READER_REDIRECT_INDEX === "true") {
    const projected = await lookupAlias(path);
    if (projected !== undefined) return projected ?? undefined;
    if (await absentRedirect(path)) return undefined;
    return findRedirectBySourcePath(path);
  }
  if (idlePilot()) {
    const index = await sources.read();
    if (index && !index.has(path)) return undefined;
  }
  return findRedirectBySourcePath(path);
}
