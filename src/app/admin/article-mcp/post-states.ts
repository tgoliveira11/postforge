import { reviewStates } from "@/modules/article-mcp/workflow";
import type { ReviewState } from "@/components/admin/posts/article-review-link";
import { articleMcpEnabled } from "./access";

// One bounded query for the admin page. Do not serialize credentials or digests.
export async function postReviewStates(ids: string[]): Promise<Record<string, ReviewState>> {
  const rows = await reviewStates(ids);
  const result: Record<string, ReviewState> = {};
  for (const { id, state } of rows) {
    if (state !== "approved") result[id] = articleMcpEnabled() ? state : "disabled";
  }
  return result;
}
