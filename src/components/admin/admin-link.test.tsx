import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import AdminLink from "./admin-link";

it("disables speculative requests and preserves navigation and accessibility props", () => {
  const props = { href: "/admin/posts/42/edit", "aria-label": "Edit", target: "_blank", rel: "noreferrer" };
  expect(AdminLink(props).props).toMatchObject({ ...props, prefetch: false });
});

it("routes admin navigation through the shared link policy", () => {
  for (const root of ["src/app/admin", "src/components/admin"]) {
    for (const file of readdirSync(root, { recursive: true, encoding: "utf8" })) {
      if (!file.endsWith(".tsx") || file.endsWith(".test.tsx") || file === "admin-link.tsx") continue;
      const path = join(root, file);
      expect(readFileSync(path, "utf8"), path).not.toMatch(/from\s+["']next\/link["']/);
    }
  }
});
