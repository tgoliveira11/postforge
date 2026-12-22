import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  selectMock,
  fromMock,
  innerJoinMock,
  whereMock,
  orderByMock,
  limitMock,
  offsetMock,
} = vi.hoisted(() => {
  const offsetMock = vi.fn();
  const limitMock = vi.fn();
  const orderByMock = vi.fn();
  const whereMock = vi.fn();
  const innerJoinMock = vi.fn();
  const fromMock = vi.fn();
  const selectMock = vi.fn();

  return {
    selectMock,
    fromMock,
    innerJoinMock,
    whereMock,
    orderByMock,
    limitMock,
    offsetMock,
  };
});

vi.mock("@/db/get-db", () => ({
  db: { select: selectMock },
}));

import type { Post } from "@/modules/posts/posts.types";
import {
  loadCatalogData,
  countPublishedPosts,
  getPublishedNeighbors,
  listPublishedPostBundles,
  listPublishedPostsForFeed,
} from "@/modules/public/public-posts.repository";

function makePost(id: string, overrides: Partial<Post> = {}): Post {
  const now = new Date("2026-06-14T12:00:00.000Z");
  return {
    id,
    title: `Post ${id}`,
    slug: `post-${id}`,
    excerpt: "Excerpt",
    contentMarkdown: "Body",
    contentHtmlCache: null,
    coverAssetId: null,
    status: "published",
    featured: false,
    pinned: false,
    pinnedPriority: 0,
    publicOrder: null,
    categoryId: null,
    publishedAt: now,
    scheduledAt: null,
    unpublishedAt: null,
    seoTitle: null,
    seoDescription: null,
    canonicalUrl: null,
    ogTitle: null,
    ogDescription: null,
    ogAssetId: null,
    readingTimeMinutes: 1,
    createdBy: "user",
    updatedBy: "user",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function mockListQuery(rows: Post[]) {
  orderByMock.mockReturnValueOnce({ limit: limitMock });
  offsetMock.mockResolvedValueOnce(rows);
}

function mockFeedQuery(rows: Post[]) {
  orderByMock.mockReturnValueOnce({ limit: limitMock });
  limitMock.mockResolvedValueOnce(rows);
}

function mockTagHydration() {
  orderByMock.mockResolvedValueOnce([]);
}

describe("public posts repository", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    offsetMock.mockResolvedValue([]);
    limitMock.mockReturnValue({ offset: offsetMock });
    orderByMock.mockReturnValue({ limit: limitMock });
    whereMock.mockReturnValue({ orderBy: orderByMock });
    innerJoinMock.mockReturnValue({ where: whereMock });
    fromMock.mockReturnValue({
      where: whereMock,
      innerJoin: innerJoinMock,
    });
    selectMock.mockReturnValue({ from: fromMock });
  });

  it("rejects overflow before loading relations and selects only public card fields", async () => {
    mockFeedQuery(Array(1001).fill(makePost("post-1")));
    await expect(loadCatalogData()).rejects.toThrow("exceeds 1000 posts");
    expect(limitMock).toHaveBeenCalledWith(1001);
    expect(selectMock).toHaveBeenCalledTimes(1);
    expect(Object.keys(selectMock.mock.calls[0]![0])).toEqual([
      "id", "title", "slug", "excerpt", "publishedAt", "updatedAt", "featured",
      "pinned", "categoryId", "coverAssetId", "readingTimeMinutes",
    ]);
  });

  it("countPublishedPosts returns the db count", async () => {
    whereMock.mockResolvedValueOnce([{ count: 7 }]);

    await expect(countPublishedPosts()).resolves.toBe(7);
  });

  it("countPublishedPosts excludes a post when excludePostId is provided", async () => {
    whereMock.mockResolvedValueOnce([{ count: 2 }]);

    await expect(countPublishedPosts({ excludePostId: "post-1" })).resolves.toBe(2);
    expect(whereMock).toHaveBeenCalled();
  });

  it("listPublishedPostBundles hydrates tags for each post", async () => {
    const post = makePost("post-1");
    mockListQuery([post]);
    mockTagHydration();

    const bundles = await listPublishedPostBundles({ limit: 5, offset: 0 });

    expect(bundles).toHaveLength(1);
    expect(bundles[0]?.post.id).toBe("post-1");
    expect(bundles[0]?.tags).toEqual([]);
    expect(limitMock).toHaveBeenCalledWith(5);
    expect(offsetMock).toHaveBeenCalledWith(0);
  });

  it("getPublishedNeighbors returns previous and next posts in listing order", async () => {
    const posts = [
      makePost("post-a", { publicOrder: 0 }),
      makePost("post-b", { publicOrder: 1 }),
      makePost("post-c", { publicOrder: 2 }),
    ];
    limitMock
      .mockResolvedValueOnce([{ rank: "1", publishedEpoch: "-100", updatedEpoch: "-100", id: "post-b" }])
      .mockResolvedValueOnce([posts[0]])
      .mockResolvedValueOnce([posts[2]]);
    whereMock.mockReturnValue({ limit: limitMock, orderBy: orderByMock });
    orderByMock.mockReturnValue({ limit: limitMock });

    await expect(getPublishedNeighbors("post-b")).resolves.toEqual({
      previous: posts[0],
      next: posts[2],
    });
  });

  it("does not query neighbors for an unpublished or missing post", async () => {
    limitMock.mockResolvedValueOnce([]);
    whereMock.mockReturnValue({ limit: limitMock });

    await expect(getPublishedNeighbors("missing")).resolves.toEqual({ previous: null, next: null });
    expect(limitMock).toHaveBeenCalledTimes(1);
    expect(orderByMock).not.toHaveBeenCalled();
  });

  it("listPublishedPostsForFeed returns hydrated bundles up to the limit", async () => {
    const post = makePost("feed-1");
    mockFeedQuery([post]);
    mockTagHydration();

    const bundles = await listPublishedPostsForFeed(10);

    expect(bundles).toHaveLength(1);
    expect(bundles[0]?.post.id).toBe("feed-1");
    expect(limitMock).toHaveBeenCalledWith(10);
  });
});

it("loads only missed Showcase relations in batches and assigns tags by post", async () => {
  vi.stubEnv("POSTFORGE_SHOWCASE_IDLE", "1");
  vi.stubEnv("POSTFORGE_SHOWCASE_DEPLOYMENT", "1");
  vi.stubEnv("POSTFORGE_THEME", "showcase");
  try {
    const a = makePost("batch-a", { categoryId: "c", coverAssetId: "image" });
    const b = makePost("batch-b", { categoryId: "c" });
    const tag = { id: "tag" };
    mockFeedQuery([a, b]);
    whereMock.mockReturnValueOnce({ orderBy: orderByMock })
      .mockResolvedValueOnce([{ id: "c" }]).mockResolvedValueOnce([{ id: "image" }]);
    orderByMock.mockResolvedValueOnce([{ postId: b.id, tag }]);
    const before = selectMock.mock.calls.length;
    expect(await listPublishedPostsForFeed()).toMatchObject([
      { post: a, category: { id: "c" }, coverAsset: { id: "image" }, tags: [] },
      { post: b, category: { id: "c" }, coverAsset: null, tags: [tag] },
    ]);
    expect(selectMock.mock.calls.length - before).toBe(4);
  } finally {
    vi.unstubAllEnvs();
  }
});
