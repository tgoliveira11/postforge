import { load } from "cheerio";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { listAssetsByPostId } from "@/modules/assets/assets.repository";
import { responsiveArticleHtml } from "@/modules/public/inline-media";
import type { PublicPostBundle } from "@/modules/public/public-posts.repository";
import { publicImageCandidates } from "@/modules/public/responsive-media";
import { ArticleHeader } from "./article-header";
import { FeaturedPostCard } from "./featured-post-card";
import { PostImage } from "./post-image";
import { PostList } from "./post-list";

vi.mock("@/modules/assets/assets.repository", () => ({ listAssetsByPostId: vi.fn() }));

const src = "/api/assets/posts/post-1/cover.png";
const cover = { publicUrl: src, width: 1800, height: 900, altText: "Cover" };
const bundle = {
  post: { id: "post-1", title: "Article", slug: "article" } as PublicPostBundle["post"],
  category: null, tags: [], coverAsset: cover as PublicPostBundle["coverAsset"],
} satisfies PublicPostBundle;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("responsive public images", () => {
  it("prioritizes the article cover and supplies dimensions with a direct fallback", () => {
    const $ = load(renderToStaticMarkup(<ArticleHeader bundle={bundle} />));
    const image = $("picture img");
    expect(image.attr("src")).toBe(src);
    expect(image.attr("width")).toBe("1800");
    expect(image.attr("height")).toBe("900");
    expect(image.attr("loading")).toBe("eager");
    expect(image.attr("fetchpriority")).toBe("high");
    expect($("source").attr("sizes")).toContain("48rem");
    for (const width of [480, 768, 1200]) {
      expect($("source").attr("srcset")).toContain(`/api/media/v1/${width}/posts/post-1/cover.png ${width}w`);
    }
  });

  it("defers compact grids and all but the first stacked cover", () => {
    const posts = [bundle, { ...bundle, post: { ...bundle.post, id: "post-2" } }];
    const stack = load(renderToStaticMarkup(
      <html><head /><body><main><PostList posts={posts} /></main></body></html>
    ));
    const hint = stack('head link[rel="preload"][as="image"]');
    expect(stack('body link[as="image"]')).toHaveLength(0);
    expect(hint).toHaveLength(1);
    expect(hint.attr("href")).toBeUndefined();
    expect(hint.attr("media")).toBe("(max-width: 60rem), (min-width: 72rem)");
    expect(hint.attr("imagesrcset")).toBe(stack("source").first().attr("srcset"));
    expect(hint.attr("imagesizes")).toBe(stack("source").first().attr("sizes"));
    expect(hint.attr("fetchpriority")).toBe("high");
    expect(stack("img").first().attr("loading")).toBe("lazy");
    expect(stack("img").first().attr("fetchpriority")).toBe("high");
    expect(stack("img").last().attr("fetchpriority")).toBe("auto");
    expect(stack("img").last().attr("loading")).toBe("lazy");
    const grid = load(renderToStaticMarkup(<PostList posts={posts} layout="grid" variant="compact" />));
    expect(grid('link[as="image"]')).toHaveLength(0);
    expect(grid('img[loading="lazy"]')).toHaveLength(2);
    expect(grid("source").attr("sizes")).toContain("25vw");
    const featured = load(renderToStaticMarkup(<FeaturedPostCard bundle={bundle} />));
    expect(featured("source").attr("sizes")).toContain("50vw");
    expect(featured("img").attr("loading")).toBe("eager");
  });

  it("keeps preview, static, remote and ambiguous paths out of derivative URLs", () => {
    expect(renderToStaticMarkup(<PostImage src={src} alt="Preview" />)).not.toContain("/api/media/");
    for (const url of ["/images/a.jpg", "https://example.org" + src, src + "?token=x", src + ",x", src + "/../b", src + "%2F"]) {
      expect(publicImageCandidates(url)).toBeUndefined();
    }
  });

  it("adds responsive inline images without modifying links, captions or existing picture sources", async () => {
    vi.mocked(listAssetsByPostId).mockResolvedValue([cover as NonNullable<PublicPostBundle["coverAsset"]>]);
    const html = `<a href="${src}"><img src="${src}" alt="A &amp; B"></a><img src="${src}" width="99" height="50">
      <img src="/images/other.png"><picture><source srcset="a.png"><img src="${src}"></picture>`;
    const $ = load(await responsiveArticleHtml(html, "post-1"));
    expect(listAssetsByPostId).toHaveBeenCalledTimes(1);
    expect($("a").attr("href")).toBe(src);
    expect($("a img").attr("alt")).toBe("A & B");
    expect($("a img").attr("width")).toBe("1800");
    expect($('img[width="99"]').attr("height")).toBe("50");
    expect($('img[loading="lazy"][decoding="async"][srcset][sizes]')).toHaveLength(2);
    expect($("picture img").attr("srcset")).toBeUndefined();
    expect($('img[src="/images/other.png"]').attr("srcset")).toBeUndefined();
  });

  it("avoids metadata queries for cross-post references and articles without managed images", async () => {
    const html = `<img src="${src}">`;
    expect(await responsiveArticleHtml(html, "another-post")).toBe(html);
    for (const other of ["<p>Text</p>", `<a href="${src}">Original</a>`]) {
      expect(await responsiveArticleHtml(other, "post-1")).toBe(other);
    }
    expect(listAssetsByPostId).not.toHaveBeenCalled();
  });

  it("restores original behavior through the server-side kill switch", async () => {
    vi.stubEnv("RESPONSIVE_MEDIA_ENABLED", "false");
    const html = `<img src="${src}">`;
    expect(await responsiveArticleHtml(html, "post-1")).toBe(html);
    expect(renderToStaticMarkup(<ArticleHeader bundle={bundle} />)).not.toContain("/api/media/");
    expect(listAssetsByPostId).not.toHaveBeenCalled();
  });
});
