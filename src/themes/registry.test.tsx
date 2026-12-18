import { ThemeProvider } from "@/components/theme/theme-provider";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import HomePage from "@/app/(public)/page";
import { getHomePagePosts, getHomePageTopics } from "@/modules/public/public-posts.service";
import { defaultTheme } from "./default";
import * as registry from "./registry";

vi.mock("./showcase/tracker", () => ({
  ShowcaseEvents: ({ measurementId }: { measurementId: string }) => <span data-tracker={measurementId} />,
}));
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

it("opts into the showcase with an empty archive and the site's own branding", async () => {
  vi.stubEnv("POSTFORGE_THEME", " showcase ");
  vi.mocked(getHomePagePosts).mockResolvedValueOnce({ config, featuredPost: null, recent: [] });
  const html = renderToStaticMarkup(<ThemeProvider>{await HomePage()}</ThemeProvider>);
  expect(html).toContain("Existing site");
  expect(html).toContain("Published articles will appear here.");
  expect(html).toContain('id="editor"');
  expect(html.match(/<main\b/g)).toHaveLength(1);
  expect(html.match(/data-feature=/g)).toHaveLength(7);
  expect(html).not.toContain("/blog/responsive-covers");
  expect(html).toContain('href="/rss.xml"');
  expect(registry.getPublicTheme().Article).toBe(defaultTheme.Article);
});

it.each([
  ["showcase", true, " G-TEST123 ", true],
  ["showcase", false, "G-TEST123", false],
  ["showcase", true, " ", false],
  ["default", true, "G-TEST123", false],
])("gates the extra listeners for theme=%s enabled=%s id=%s", (theme, enabled, id, expected) => {
  vi.stubEnv("POSTFORGE_THEME", theme);
  const { Layout } = registry.getPublicTheme();
  const site = { ...config, rssEnabled: false, analyticsEnabled: enabled, googleAnalyticsMeasurementId: id };
  const html = renderToStaticMarkup(
    <ThemeProvider><Layout config={site}>Content</Layout></ThemeProvider>
  );
  if (theme === "showcase") expect(html).not.toContain('href="/rss.xml"');
  expect(html.includes('data-tracker="G-TEST123"')).toBe(expected);
});
