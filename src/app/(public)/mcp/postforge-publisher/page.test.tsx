import type { ReactNode } from "react";
import { load } from "cheerio";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import PublisherGuide, { generateMetadata } from "./page";

vi.mock("@/components/public/public-layout", () => ({
  PublicLayout: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock("@/modules/public/blog-config", () => ({
  getBlogConfig: async () => ({ title: "Blog", baseUrl: "https://example.test", rssEnabled: true }),
}));

it("renders the bundled guide with a canonical URL and accessible reference tables", async () => {
  const $ = load(renderToStaticMarkup(await PublisherGuide()));
  expect($("h1").text()).toBe("PostForge Publisher");
  expect($("article").text()).toContain("articles_submit");
  expect($("article").text()).toContain("articles:write");
  expect($("article table").length).toBeGreaterThan(0);
  expect($('article [role="region"][tabindex="0"] table')).toHaveLength($("article table").length);
  for (const link of $("nav a").toArray()) {
    expect($($(link).attr("href")!)).toHaveLength(1);
  }
  expect((await generateMetadata()).alternates?.canonical?.toString()).toContain("/mcp/postforge-publisher");
});
