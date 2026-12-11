import { describe, expect, it } from "vitest";
import { buildPublicAnalyticsContext } from "./analytics-context";

describe("public GA4 context", () => {
  it("retains a public route without sending the external referrer path or query", () => {
    expect(buildPublicAnalyticsContext("/blog/an-article", "https://blog.test", "https://external.test/search?q=private#x")).toEqual({
      page_path: "/blog/an-article",
      page_location: "https://blog.test/blog/an-article",
      page_referrer: "https://external.test",
      page_title: "Article",
    });
  });

  it("does not transmit opaque, administrative or malformed paths", () => {
    for (const pathname of ["/admin/reset", "/blog/private?token=abc", "/blog/a%40example.com", "/a/b"]) {
      expect(buildPublicAnalyticsContext(pathname, "https://blog.test").page_path).toBe("/404");
    }
  });

  it("does not transmit non-HTTP or malformed referrers", () => {
    for (const referrer of ["javascript:alert(1)", "invalid", ""]) {
      expect(buildPublicAnalyticsContext("/search", "https://blog.test", referrer).page_referrer).toBe("");
    }
  });
});
