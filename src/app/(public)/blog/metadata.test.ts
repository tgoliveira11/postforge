import { describe, expect, it, vi } from "vitest";
import { getBlogListingPage } from "@/modules/public/public-posts.service";
import { generateMetadata } from "./page";

vi.mock("@/modules/public/public-posts.service", () => ({ getBlogListingPage: vi.fn() }));

describe("blog archive canonical URL", () => {
  it("uses the resolved page without repeating page one or indexing an out-of-range request", async () => {
    const config = { title: "Blog", baseUrl: "https://example.test" };
    for (const [requested, resolved, canonical] of [
      ["1", 1, "/blog"], ["99", 3, "/blog?page=3"],
    ] as const) {
      vi.mocked(getBlogListingPage).mockResolvedValueOnce({
        config, page: resolved,
      } as Awaited<ReturnType<typeof getBlogListingPage>>);
      const metadata = await generateMetadata({ searchParams: Promise.resolve({ page: requested }) });
      expect(getBlogListingPage).toHaveBeenLastCalledWith(Number(requested));
      expect(metadata.alternates?.canonical).toBe(canonical);
      expect(metadata.openGraph?.url).toBe(config.baseUrl + canonical);
    }
  });
});
