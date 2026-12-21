import { snapshot } from "@/db/showcase-snapshot";
import { idlePilot } from "@/lib/showcase-idle";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db/get-db";
import { redirects } from "./redirects.schema";
import type { NewRedirect, Redirect } from "./redirects.types";

export async function insertRedirect(values: NewRedirect): Promise<Redirect> {
  const [row] = await db.insert(redirects).values(values).returning();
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
  const result = await db
    .delete(redirects)
    .where(eq(redirects.id, id))
    .returning({ id: redirects.id });
  sources.clear();
  return result.length > 0;
}

const sources = snapshot(async () => {
  const rows = await db.select({ path: redirects.sourcePath }).from(redirects).limit(2049);
  return rows.length > 2048 ? null : new Set(rows.map(row => row.path));
});

// Cache absence only. A redirect that may exist always needs a live target.
export async function publicRedirect(path: string) {
  if (idlePilot()) {
    const index = await sources.read();
    if (index && !index.has(path)) return undefined;
  }
  return findRedirectBySourcePath(path);
}
