import { afterEach, expect, it, vi } from "vitest";
import PublicLink, { disablePrefetch } from "./public-link";
import { SearchForm } from "./search-form";
import { load } from "cheerio";

afterEach(() => vi.unstubAllEnvs());

it("keeps opt-outs independent and the hosted idle policy authoritative", () => {
  for (const name of ["LINK", "SECONDARY", "TOPIC"]) vi.stubEnv("READER_" + name + "_PREFETCH", "");
  vi.stubEnv("POSTFORGE_SHOWCASE_IDLE", "0");
  expect(PublicLink({ href: "/", prefetch: true }).props.prefetch).toBe(true);
  expect(PublicLink({ href: "/", prefetch: false }).props.prefetch).toBe(false);
  vi.stubEnv("READER_TOPIC_PREFETCH", "off");
  for (const href of ["/tags", "/tags/x", "/categories?q=a", { pathname: "/categories/foo" }]) {
    expect(disablePrefetch(href)).toBe(true);
  }
  expect(disablePrefetch("/tags-old")).toBe(false);
  vi.stubEnv("READER_SECONDARY_PREFETCH", "off");
  expect(disablePrefetch("/blog", true)).toBe(true);
  expect(disablePrefetch("/blog")).toBe(false);
  vi.stubEnv("READER_LINK_PREFETCH", "off");
  expect(disablePrefetch("/blog")).toBe(true);
  vi.stubEnv("READER_LINK_PREFETCH", "");
  vi.stubEnv("POSTFORGE_SHOWCASE_IDLE", "1");
  vi.stubEnv("POSTFORGE_SHOWCASE_DEPLOYMENT", "1");
  vi.stubEnv("POSTFORGE_THEME", "showcase");
  expect(PublicLink({ href: "/", prefetch: true }).props.prefetch).toBe(false);
});

it("uses enhanced search only at the canonical route without prefetch", () => {
  vi.stubEnv("READER_SEARCH_NAVIGATION", "");
  expect(SearchForm({}).props.method).toBe("get");
  vi.stubEnv("READER_SEARCH_NAVIGATION", "true");
  expect(SearchForm({ defaultQuery: "posts" }).props).toMatchObject({
    action: "/search",
    prefetch: false,
  });
  expect(SearchForm({ action: "/other" }).props.method).toBe("get");
});

it("keeps Cheerio traversal compatible with patched DomUtils", () => {
  const $ = load('<main><p>One</p><p>Two <img src="demo"></p></main>');
  expect($("main > p:not(:first-child)").find("img[src]").attr("src")).toBe("demo");
  expect($("main").text()).toBe("OneTwo ");
});
