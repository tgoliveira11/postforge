CREATE TABLE "article_mcp_reviews" (
	"post_id" uuid PRIMARY KEY NOT NULL,
	"key_id" uuid NOT NULL,
	"state" text DEFAULT 'draft' NOT NULL,
	"revision" uuid DEFAULT gen_random_uuid() NOT NULL,
	"submitted_digest" text,
	"scheduled_at" timestamp with time zone,
	"requested_at" timestamp with time zone,
	"reviewed_at" timestamp with time zone,
	"reviewed_by" uuid
);
--> statement-breakpoint
ALTER TABLE "article_mcp_reviews" ADD CONSTRAINT "article_mcp_reviews_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "article_mcp_reviews" ADD CONSTRAINT "article_mcp_reviews_key_id_api_keys_id_fk" FOREIGN KEY ("key_id") REFERENCES "public"."api_keys"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "article_mcp_reviews" ADD CONSTRAINT "article_mcp_reviews_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "article_mcp_reviews_key_idx" ON "article_mcp_reviews" USING btree ("key_id");--> statement-breakpoint
CREATE INDEX "article_mcp_reviews_queue_idx" ON "article_mcp_reviews" USING btree ("state","requested_at");