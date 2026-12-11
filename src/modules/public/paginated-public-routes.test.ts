import { beforeEach, describe, expect, it, vi } from "vitest";

const select = vi.hoisted(() => vi.fn());
vi.mock("@/db/get-db", () => ({ db: { select } }));

import { getPublicCategoryPage, getPublicTagPage, searchPublicPostsPage } from "./public-posts.repository";

const options = { page: 99, pageSize: 2 };
const selectFrom = (chain: unknown) => ({ from: vi.fn().mockReturnValue(chain) });
const taxonomyQuery = (rows: unknown[]) => selectFrom({
  where: () => ({ limit: async () => rows }),
});

beforeEach(() => select.mockReset());

describe("public route pagination", () => {
  it("returns empty search results without querying for a blank term", async () => {
    await expect(searchPublicPostsPage(" ", options)).resolves.toMatchObject({ page: 1, totalItems: 0 });
    expect(select).not.toHaveBeenCalled();
  });

  it("fetches the resolved page offset after counting all search matches", async () => {
    const offset = vi.fn().mockResolvedValue([]);
    select.mockReturnValueOnce(selectFrom({ where: async () => [{ total: 3 }] }))
      .mockReturnValueOnce(selectFrom({ where: () => ({ orderBy: () => ({ limit: () => ({ offset }) }) }) }));
    await expect(searchPublicPostsPage("smoke", options)).resolves.toMatchObject({ page: 2, totalItems: 3 });
    expect(offset).toHaveBeenCalledWith(2);
  });

  it("returns null for unknown taxonomy slugs", async () => {
    select.mockReturnValue(taxonomyQuery([]));
    await expect(getPublicCategoryPage("missing", options)).resolves.toBeNull();
    await expect(getPublicTagPage("missing", options)).resolves.toBeNull();
  });

  it("retains empty taxonomy pages and returns no posts", async () => {
    const taxonomy = { id: "fixture", slug: "fixture" };
    select.mockReturnValueOnce(taxonomyQuery([taxonomy]))
      .mockReturnValueOnce(selectFrom({ where: async () => [] }));
    await expect(getPublicCategoryPage("fixture", options)).resolves.toMatchObject({
      category: taxonomy, result: { page: 1, items: [] },
    });
    select.mockReturnValueOnce(taxonomyQuery([taxonomy]))
      .mockReturnValueOnce(selectFrom({ where: () => ({}) }))
      .mockReturnValueOnce(selectFrom({ where: async () => [{ total: 0 }] }));
    await expect(getPublicTagPage("fixture", options)).resolves.toMatchObject({
      tag: taxonomy, result: { page: 1, items: [] },
    });
  });
});
