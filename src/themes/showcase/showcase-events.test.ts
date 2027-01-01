import { afterEach, describe, expect, it, vi } from "vitest";
import { trackPublicInteraction } from "@/components/public/google-analytics";
import { linkEvent } from "./showcase-events";
import { POSTFORGE_REPO_URL as repo } from "@/modules/public/postforge-meta";
import { buildPublicAnalyticsContext } from "@/modules/public/analytics-context";

const origin = "https://blog.test";
describe("showcase analytics", () => {
  it.each([
    [repo + "/generate", "template_click"],
    [repo, "repository_click"],
    [repo + "/blob/main/docs/guide.md", "documentation_click"],
    ["https://outside.test/private", "outbound_click"],
    ["/#editor", "editor_click"],
    ["/#features", "features_click"],
    ["/mcp/postforge-publisher", "mcp_guide_click"],
    ["/mcp/postforge-publisher#section-2", "mcp_section_click"],
    ["/rss.xml", "rss_click"],
    ["/sitemap.xml", "sitemap_click"],
    ["/llms.txt", "llms_click"],
    ["/tags/hello", "tag_click"],
    ["/categories/news", "category_click"],
    ["/blog/story", "article_link_click"],
    ["/search", "navigation_click"],
    ["/admin", null],
    ["/login", null],
    ["mailto:a@example.test", null],
  ])("classifies %s without leaking search details", (path, expected) => {
    const url = new URL(path, origin);
    url.search = "?q=private";
    expect(linkEvent(url, origin)).toBe(expected);
  });

  it("separates pagination and recognizes the public MCP page", () => {
    expect(linkEvent(new URL("/search?q=test&page=2", origin), origin, true)).toBe("pagination_click");
    expect(buildPublicAnalyticsContext("/mcp/postforge-publisher", origin).page_path).toBe(
      "/mcp/postforge-publisher"
    );
  });
});

describe("showcase delivery", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("queues sanitized events before the tag loads and skips private routes", () => {
    const dataLayer: IArguments[] = [];
    const location = new URL("/search?q=private#token", origin);
    vi.stubGlobal("document", { referrer: "https://referrer.test/private" });
    vi.stubGlobal("window", { location, dataLayer });

    trackPublicInteraction("G-LOCALTEST", "search_submit", "search");
    location.pathname = "/admin";
    trackPublicInteraction("G-LOCALTEST", "template_click", "hero");

    expect(dataLayer.map(args => args[0])).toEqual(["set", "js", "config", "event"]);
    expect(dataLayer[0][1]).toMatchObject({
      page_location: origin + "/search",
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });
    expect(Object.prototype.toString.call(dataLayer[3])).toBe("[object Arguments]");
    expect(Array.from(dataLayer[3])).toEqual([
      "event",
      "search_submit",
      {
        page_location: origin + "/search",
        page_path: "/search",
        page_title: "/search",
        page_referrer: "https://referrer.test",
        component: "search",
        send_to: "G-LOCALTEST",
      },
    ]);
    expect(JSON.stringify(dataLayer)).not.toMatch(/private|token/);
  });
});
