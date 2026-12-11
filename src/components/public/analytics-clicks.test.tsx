import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load } from "cheerio";
import { afterEach, describe, expect, it, vi } from "vitest";
import { trackGoogleAnalyticsArticleClick } from "./google-analytics";
import { ArticleNavigation } from "./article-navigation";
import { FeaturedPostCard } from "./featured-post-card";
import { PostCard } from "./post-card";
import { getArticleClick, listenForArticleClicks } from "@/modules/public/analytics-clicks";
import type { PublicPostBundle } from "@/modules/public/public-posts.repository";

const page = new URL("https://blog.example/blog/current?private=search");
const post = { slug: "example-post", title: "Example title", readingTimeMinutes: 2 };
const bundle: PublicPostBundle = {
  post: post as PublicPostBundle["post"],
  tags: [],
  category: null,
  coverAsset: { publicUrl: "/cover.png", width: 1200, height: 630 } as PublicPostBundle["coverAsset"],
};

afterEach(() => vi.unstubAllGlobals());

describe("public GA4 article click smoke", () => {
  it("renders the expected anchors and records one sanitized event per activation", () => {
    vi.stubGlobal("React", React);
    const html = renderToStaticMarkup(
      <>
        <PostCard bundle={bundle} />
        <FeaturedPostCard bundle={bundle} />
        <ArticleNavigation previous={bundle.post} next={bundle.post} />
      </>,
    );
    const $ = load(html);
    const collector = vi.fn();
    const measurementId = "G-LOCALTEST";
    vi.stubGlobal("window", { location: page, gtag: collector });
    vi.stubGlobal("document", { referrer: "https://search.example/private?query=term" });
    const listener = vi.fn();
    const fakeDocument = {
      addEventListener: listener,
      removeEventListener: vi.fn(),
    };
    class Anchor {
      constructor(public href: string, public dataset: { analyticsArticleLink: string }) {}
    }
    class Child {
      constructor(private anchor: Anchor | null) {}
      closest(selector: string) {
        expect(selector).toBe("a[data-analytics-article-link]");
        return this.anchor;
      }
    }
    vi.stubGlobal("Element", Child);
    vi.stubGlobal("HTMLAnchorElement", Anchor);
    const stop = listenForArticleClicks(fakeDocument as unknown as Document, (anchor) => {
      trackGoogleAnalyticsArticleClick(measurementId, anchor.href, anchor.dataset.analyticsArticleLink);
    });
    const [event, handleClick, captureMode] = listener.mock.calls[0];
    expect([event, captureMode]).toEqual(["click", true]);

    const components = $("a[data-analytics-article-link]").toArray().map((link) => {
      const element = $(link);
      const component = element.attr("data-analytics-article-link")!;
      const url = new URL(element.attr("href")!, page);
      url.search = "?private=token";
      url.hash = "private";
      handleClick({ target: new Child(new Anchor(url.href, { analyticsArticleLink: component })) });
      return component;
    });
    expect(components).toEqual([
      "post_card", "post_card", "post_card",
      "featured_post_card", "featured_post_card", "featured_post_card",
      "previous_post", "next_post",
    ]);
    const events = () => collector.mock.calls.filter(([command]) => command === "event");
    expect(events()).toEqual(components.map((component, index) => [
      "event",
      index < 6 ? "article_card_click" : "article_navigation_click",
      {
        page_location: "https://blog.example/blog/current",
        page_path: "/blog/current",
        page_referrer: "https://search.example",
        page_title: "Article",
        send_to: measurementId,
        component,
        article_slug: post.slug,
        link_url: `https://blog.example/blog/${post.slug}`,
      },
    ]));

    handleClick({ target: null });
    handleClick({ target: new Child(null) });
    expect(events()).toHaveLength(8);
    stop();
    expect(fakeDocument.removeEventListener).toHaveBeenCalledWith("click", handleClick, true);
  });

  it.each([
    ["https://other.example/blog/post", "post_card", "/blog/current"],
    ["/categories/secret", "post_card", "/blog/current"],
    ["/blog/foo%20bar", "post_card", "/blog/current"],
    ["http://[", "post_card", "/blog/current"],
    ["/blog/post", undefined, "/blog/current"],
    ["/blog/post", "previous_post", "/blog"],
    ["/blog/post", "featured_post_card", "/admin"],
  ])("drops invalid tracking data (%s, %s, %s)", (href, component, pathname) => {
    expect(getArticleClick(href, component, { origin: page.origin, pathname })).toBeNull();
  });
});
