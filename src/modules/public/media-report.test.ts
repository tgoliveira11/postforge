import { describe, expect, it } from "vitest";
import { billingReport, transferReport } from "../../../scripts/media-report";

describe("read-only media reporting", () => {
  it("separates transfer categories, normalizes by views and omits private paths", () => {
    const routes = ["/api/assets/[...path]", "/api/media/v1/[width]/[...path]", "/admin/posts/[id]/edit",
      "/admin/posts", "/api/mcp", "/", "/blog", "/blog/private-slug", "/search"];
    const summary = routes.map(route => ({ route, vercel_function_invocation_fot_total_bytes_sum: 10 }));
    const report = transferReport({ summary }, 500);
    expect(report.bytes).toEqual({ originalAssets: 10, derivatives: 10, editor: 10, otherAdmin: 10,
      otherApi: 10, home: 10, blog: 20, other: 10, total: 90 });
    expect(report.bytesPerThousandViews?.total).toBe(180);
    expect(JSON.stringify(report)).not.toContain("private-slug");
    expect(transferReport({ summary: Array(100).fill(summary[0]) }).possiblyTruncated).toBe(true);
    expect(() => transferReport({ summary }, 0)).toThrow();
    expect(() => transferReport({ summary: [{}] })).toThrow();
  });

  it("filters nested billing by exact name, excludes unrelated fields and distinguishes unknown from zero", () => {
    const services = [{ product: "transfer", name: "Origin", cost: 0, extra: "private" }];
    const data = { services: [], groups: [{ projects: [{ name: "blog", services }, { name: "blog-alt", services: [{ cost: 99 }] }] }] };
    expect(billingReport(data, "blog")).toEqual({ total: 0, services: [{ product: "transfer", name: "Origin", cost: 0 }] });
    expect(billingReport(data, "missing")).toBeNull();
    expect(() => billingReport(data, "blog-alt")).toThrow();
  });
});
