import { apiKeys, users } from "@tgoliveira/secure-auth/drizzle/schema";
import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { posts } from "@/modules/posts/posts.schema";

export const articleMcpReviews = pgTable("article_mcp_reviews", {
  postId: uuid("post_id").primaryKey().references(() => posts.id, { onDelete: "cascade" }),
  keyId: uuid("key_id").notNull().references(() => apiKeys.id, { onDelete: "restrict" }),
  state: text("state", { enum: ["draft", "pending", "rejected", "approved"] }).notNull().default("draft"),
  // A new token for every change also invalidates withdrawn requests with identical content.
  revision: uuid("revision").defaultRandom().notNull(),
  submittedDigest: text("submitted_digest"),
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
  requestedAt: timestamp("requested_at", { withTimezone: true }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "restrict" }),
}, (table) => [
  index("article_mcp_reviews_key_idx").on(table.keyId),
  index("article_mcp_reviews_queue_idx").on(table.state, table.requestedAt),
]);

// Bound incomplete uploads to one private fragment per credential.
export const articleImageParts = pgTable("article_mcp_image_parts", {
  keyId: uuid("key_id").primaryKey().references(() => apiKeys.id, { onDelete: "cascade" }),
  postId: uuid("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
  uploadId: uuid("upload_id").notNull(),
  version: text("version").notNull(),
  filename: text("filename").notNull(),
  data: text("data").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
