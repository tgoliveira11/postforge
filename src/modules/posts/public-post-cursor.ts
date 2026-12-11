import { sql, type SQLWrapper } from "drizzle-orm";

type PublicOrderColumns = Record<"publicOrder" | "publishedAt" | "updatedAt" | "id", SQLWrapper>;

/** Ascending tuple for published posts, equivalent to public listing order. */
export function publicPostCursorKey(table: PublicOrderColumns) {
  return [
    sql`coalesce(${table.publicOrder}::bigint, 2147483648)`,
    sql`(-extract(epoch from ${table.publishedAt} at time zone 'UTC'))`,
    sql`(-extract(epoch from ${table.updatedAt} at time zone 'UTC'))`,
    table.id,
  ] as const;
}
