CREATE TABLE "article_mcp_image_parts" (
	"key_id" uuid PRIMARY KEY NOT NULL,
	"post_id" uuid NOT NULL,
	"upload_id" uuid NOT NULL,
	"version" text NOT NULL,
	"filename" text NOT NULL,
	"data" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "article_mcp_image_parts" ADD CONSTRAINT "article_mcp_image_parts_key_id_api_keys_id_fk" FOREIGN KEY ("key_id") REFERENCES "public"."api_keys"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "article_mcp_image_parts" ADD CONSTRAINT "article_mcp_image_parts_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;