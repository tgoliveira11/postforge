import { ThemeProvider } from "@/components/theme/theme-provider";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import HomePage from "@/app/(public)/page";
import { getHomePagePosts, getHomePageTopics } from "@/modules/public/public-posts.service";
import { defaultTheme } from "./default";
import * as registry from "./registry";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("@/modules/public/public-posts.service", () => ({
  getHomePagePosts: vi.fn(),
  getHomePageTopics: vi.fn(),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it.each([undefined, "", "  ", "default", " default ", "missing", "constructor", "__proto__", "../other"])(
  "keeps the original views for POSTFORGE_THEME=%s",
  (name) => {
    vi.stubEnv("PUBLIC_SITE_THEME", "dark");
    vi.stubEnv("POSTFORGE_THEME", name);
    expect(registry.getPublicTheme()).toBe(defaultTheme);
    expect(process.env.PUBLIC_SITE_THEME).toBe("dark");
  }
);

const config = {
  title: "Existing site",
  description: "Site description",
  baseUrl: "https://example.test",
  postsPerPage: 5,
  rssEnabled: true,
  analyticsEnabled: false,
  defaultSeoImage: null,
};

it("keeps the empty home page and skips topics for new installations", async () => {
  vi.stubEnv("POSTFORGE_THEME", undefined);
  vi.mocked(getHomePagePosts).mockResolvedValueOnce({ config, featuredPost: null, recent: [] });
  const html = renderToStaticMarkup(<ThemeProvider>{await HomePage()}</ThemeProvider>);
  expect(html).toContain("Existing site");
  expect(html).toContain("No posts published yet");
  expect(getHomePageTopics).not.toHaveBeenCalled();
});

it("passes the site data through a custom layout and home view", async () => {
  vi.mocked(getHomePagePosts).mockResolvedValueOnce({ config, featuredPost: null, recent: [] });
  vi.spyOn(registry, "getPublicTheme").mockReturnValue({
    ...defaultTheme,
    Layout: ({ config, children }) => <main title={config.title}>{children}</main>,
    Home: ({ config, topics }) => <h1>{topics ? "Topics" : config.description}</h1>,
  });
  expect(renderToStaticMarkup(await HomePage())).toBe(
    '<main title="Existing site"><h1>Site description</h1></main>'
  );
});
