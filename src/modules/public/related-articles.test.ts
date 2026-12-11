import { afterEach, describe, expect, it, vi } from "vitest";

const select = vi.hoisted(() => vi.fn());
vi.mock("@/db/get-db", () => ({ db: { select } }));

import { listRelatedPublishedPostBundles, type PublicPostBundle } from "./public-posts.repository";

const bundle = { post: { id: "current", categoryId: null }, tags: [] } as unknown as PublicPostBundle;

afterEach(() => select.mockReset());

describe("related article query", () => {
  it("skips empty taxonomy and invalid limits", async () => {
    await expect(listRelatedPublishedPostBundles(bundle)).resolves.toEqual([]);
    await expect(listRelatedPublishedPostBundles(bundle, NaN)).resolves.toEqual([]);
    await expect(listRelatedPublishedPostBundles(bundle, 0)).resolves.toEqual([]);
    expect(select).not.toHaveBeenCalled();
  });

  it("queries category-only and tag-only recommendations with a bounded limit", async () => {
    const limit = vi.fn().mockResolvedValue([]);
    select.mockReturnValue({ from: () => ({ where: () => ({ orderBy: () => ({ limit }) }) }) });
    await listRelatedPublishedPostBundles({
      ...bundle, post: { ...bundle.post, categoryId: "category" },
    }, 20);
    await listRelatedPublishedPostBundles({
      ...bundle, tags: [{ id: "tag" }] as PublicPostBundle["tags"],
    }, 2);
    expect(limit.mock.calls).toEqual([[12], [2]]);
  });
});
