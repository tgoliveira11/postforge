import { expect, it, vi } from "vitest";
import { reviewArticle, writeAsActor } from "./workflow";
import { updatePostById } from "@/modules/posts/posts.repository";
import { syncPostTags } from "@/modules/posts/post-tags.repository";
import { deleteCategoryById } from "@/modules/categories/categories.repository";
import { deleteTagById } from "@/modules/tags/tags.repository";

const { unavailable } = vi.hoisted(() => ({ unavailable: new Error("Catalog unavailable") }));
vi.mock("@/modules/public/catalog-writer", () => ({
  catalogWrite: vi.fn().mockRejectedValue(unavailable),
  catalogTransaction: vi.fn().mockRejectedValue(unavailable),
}));
vi.mock("@/db/get-db", () => ({ db: {} }));

it("propagates failed catalog invalidation without retrying an unguarded editorial write", async () => {
  const callback = vi.fn();
  const actor = { keyId: "key", userId: "author", scopes: ["articles:write"] };
  await expect(writeAsActor(actor, callback)).rejects.toBe(unavailable);
  expect(callback).not.toHaveBeenCalled();
  await expect(reviewArticle("admin", "post", "version", "approve")).rejects.toBe(unavailable);
  await expect(updatePostById("post", { status: "published" })).rejects.toBe(unavailable);
  await expect(syncPostTags("post", [])).rejects.toBe(unavailable);
  await expect(deleteCategoryById("category")).rejects.toBe(unavailable);
  await expect(deleteTagById("tag")).rejects.toBe(unavailable);
});
