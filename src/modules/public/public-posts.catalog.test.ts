import { describe, expect, it, vi } from "vitest";
import {
  getHomePagePosts, getBlogListingPage, getHomePageTopics, getPublicTagPage,
  getPublicCategoryPage, listPublicTags, listPublicCategories,
} from "./public-posts.service";

const { readCatalog, getTag, getCategory } = vi.hoisted(() => ({
  readCatalog: vi.fn(), getTag: vi.fn(), getCategory: vi.fn(),
}));

vi.mock("./catalog", () => ({ readCatalog }));
vi.mock("./public-posts.repository", () => ({
  listPublicTags: async () => ["fallback-tag"], listPublicCategories: async () => ["fallback-category"],
  getPublicTagPage: getTag, getPublicCategoryPage: getCategory,
}));
vi.mock("./blog-config", () => ({ getBlogConfig: async () => ({ title: "Test" }) }));
vi.mock("@/lib/env", () => ({
  readPublicPostsPageSize: () => 2, readHomePopularCategoriesLimit: () => 1,
  readHomeRecentPostsLimit: () => 1,
}));

const tag = { id: "t", slug: "tag" };
const category = { id: "c", slug: "category" };
const cards = [
  { post: { id: "a" }, tags: [tag], category: null },
  { post: { id: "b", pinned: true }, tags: [], category },
  { post: { id: "c" }, tags: [tag], category },
];
const catalog = { cards, tags: [tag], categories: [category] };
const options = { page: 99, pageSize: 1 };

describe("public listing reader", () => {
  it("renders home and taxonomy indexes without repository queries", async () => {
    readCatalog.mockResolvedValue(catalog);
    expect(await getHomePagePosts()).toMatchObject({ featuredPost: cards[1], recent: [cards[0]] });
    expect(await getHomePageTopics()).toEqual({ popularTags: [tag], popularCategories: [category] });
    expect(await listPublicTags()).toEqual([tag]);
    expect(await listPublicCategories()).toEqual([category]);
  });

  it("filters before clamping and paginating in public order", async () => {
    readCatalog.mockResolvedValue(catalog);
    expect(await getBlogListingPage(99)).toMatchObject({ posts: [cards[2]], page: 2, total: 3 });
    expect(await getPublicTagPage("tag", options)).toMatchObject({
      result: { items: [cards[2]], page: 2, totalItems: 2 },
    });
    expect(await getPublicCategoryPage("category", { ...options, page: 1 })).toMatchObject({
      result: { items: [cards[1]], page: 1, totalItems: 2 },
    });
    expect(getTag).not.toHaveBeenCalled();
    expect(getCategory).not.toHaveBeenCalled();
  });

  it("preserves live lookups for missing topics and unavailable snapshots", async () => {
    readCatalog.mockResolvedValueOnce(catalog).mockResolvedValueOnce(undefined);
    await getPublicTagPage("empty", options);
    await getPublicCategoryPage("category", options);
    expect(getTag).toHaveBeenCalledWith("empty", options);
    expect(getCategory).toHaveBeenCalledWith("category", options);
  });
});

it.each(["true","false"])("uses only public taxonomy fallback when request caching is %s", async flag => {
  vi.stubEnv("READER_REQUEST_TAXONOMY",flag);
  try {
    readCatalog.mockResolvedValue(null);
    expect(await listPublicTags()).toEqual(["fallback-tag"]);
    expect(await listPublicCategories()).toEqual(["fallback-category"]);
    readCatalog.mockResolvedValue(catalog);
    expect(await listPublicTags()).toEqual([tag]);
    expect(await listPublicCategories()).toEqual([category]);
  } finally {
    vi.unstubAllEnvs();
  }
});
