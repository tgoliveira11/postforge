import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function readSource(relativePath: string): string {
  return readFileSync(resolve(process.cwd(), relativePath), "utf8");
}

describe("public header navigation layout", () => {
  it("keeps search as a normal nav link and avoids inline header search", () => {
    const header = readSource("src/components/public/site-header.tsx");
    const nav = readSource("src/components/public/site-nav.tsx");

    expect(header).not.toContain("SearchForm");
    expect(nav).toContain('href: "/search"');
  });

  it("provides a keyboard-dismissable compact disclosure without horizontal scrolling", () => {
    const header = readSource("src/components/public/site-header.tsx");
    const nav = readSource("src/components/public/site-nav.tsx");

    expect(header).not.toContain("overflow-x-auto");
    expect(nav).toContain("<details");
    expect(nav).toContain("<summary");
    expect(nav).toContain('event.key !== "Escape"');
    expect(nav).toContain("menuToggle.current?.focus()");
    expect(nav).toContain("onNavigate={closeMenu}");
    expect(nav).toContain('aria-current={currentPage ? "page" : undefined}');
    expect(nav).toContain("whitespace-nowrap");
  });
});
