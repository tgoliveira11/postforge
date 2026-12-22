import { renderMarkdownToHtml } from "@/modules/markdown/markdown-renderer";
import type { Post } from "@/modules/posts/posts.types";

export async function getPostHtmlContent(post: Pick<Post, "contentHtmlCache" | "contentMarkdown">): Promise<string> {
  if (post.contentHtmlCache?.trim()) {
    return post.contentHtmlCache;
  }
  return renderMarkdownToHtml(post.contentMarkdown);
}
