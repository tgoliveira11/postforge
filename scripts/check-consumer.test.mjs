import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it, expect } from "vitest";
import { inventory, compare, run, surface } from "./check-consumer.mjs";

it("compares commits offline and cannot follow untrusted inventory paths", () => {
  const root = mkdtempSync(join(tmpdir(), "consumer-check-"));
  const git = (...args) => execFileSync("git", ["-C", root, ...args]);
  const commit = () => {
    git("add", ".");
    git("-c", "user.name=fixture", "-c", "user.email=test@example.invalid", "commit", "-m", "fixture");
  };
  try {
    git("init", "-q");
    writeFileSync(join(root, "VERSION"), "1.0.0");
    writeFileSync(join(root, "same"), "stable");
    writeFileSync(join(root, "old"), "before");
    commit();
    git("tag", "v1.0.0");
    rmSync(join(root, "old"));
    writeFileSync(join(root, "VERSION"), "1.1.0");
    writeFileSync(join(root, "README.md"), "new");
    commit();
    const data = run("--generate", root);
    const json = join(root, "report.json");
    writeFileSync(json, JSON.stringify(data));
    expect(run(json, root).review).toEqual([]);
    expect(() => run()).toThrow();
    for (const invalid of [
      { schemaVersion: 2 },
      { version: "dev" },
      { commit: "short" },
      { baseCommit: null },
      { baseTag: "main" },
      { changes: null },
    ]) {
      expect(() => compare({ ...data, ...invalid }, root)).toThrow("Invalid inventory");
    }
    expect(data.changes.map((c) => c.status)).toEqual(["A", "M", "D"]);
    expect(compare(data, root).review).toEqual([]);
    writeFileSync(join(root, "other"), "unchanged release number");
    git("tag", "v1.1.0");
    commit();
    expect(() => inventory(root)).toThrow("Expected a new version");
    git("checkout", "-q", "v1.0.0");
    expect(compare(data, root).review.map((r) => r.reason)).toEqual([
      "missing",
      "different",
      "removed-upstream",
    ]);
    for (const path of ["../secret", "/etc/passwd", ".git/config", "a\\b"]) {
      expect(() => compare({ ...data, changes: [{ ...data.changes[0], path }] }, root)).toThrow();
    }
    expect(() => compare({ ...data, changes: [...data.changes, ...data.changes] }, root)).toThrow();
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it.each([
  ["drizzle/a.sql", "database"],
  ["src/db/index.ts", "database"],
  ["src/settings.schema.ts", "database"],
  [".github/workflows/release.yml", "automation"],
  ["scripts/x.mjs", "automation"],
  ["e2e/x.mjs", "tests"],
  ["src/a.test.ts", "tests"],
  ["src/modules/article-mcp/workflow.ts", "mcp"],
  ["src/app/login/page.tsx", "auth"],
  ["src/components/admin/link.tsx", "admin"],
  ["src/components/public/article-image-viewer.tsx", "media"],
  ["src/modules/public/catalog.ts", "reader"],
  ["src/themes/showcase/index.tsx", "public"],
  [".env.example", "other"],
])("classifies %s", (path, label) => expect(surface(path)).toBe(label));
