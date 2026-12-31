import Link from "@/components/admin/admin-link";

export type ReviewState = "draft" | "rejected" | "pending" | "disabled";

export function ArticleReviewLink({ id, state, blocked }: { id: string; state: ReviewState; blocked?: boolean }) {
  if (state === "disabled") return <span>Article MCP review is unavailable.</span>;
  if (blocked) return <span>Save your changes before opening Article MCP review.</span>;
  return (
    <Link href={`/admin/article-mcp/${id}`} className="text-sm font-medium text-[var(--primary)] underline">
      {state === "pending" ? "Pending · Open review" : state === "rejected" ? "Rejected · Review again" : "MCP draft · Start review"}
    </Link>
  );
}
