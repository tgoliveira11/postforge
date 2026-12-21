import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";

it("stages hosted builds without reusing or modifying cached source backups", () => {
  const cwd = mkdtempSync(join(tmpdir(), "hosted-cache-test-"));
  try {
    const cached = "node_modules/.hosted-source-backup";
    for (const path of [cached, "src/lib/email", "scripts", "docs"]) {
      mkdirSync(join(cwd, path), { recursive: true });
    }
    const write = (path, value) => writeFileSync(join(cwd, path), value);
    write("package.json", '{"dependencies":{}}');
    write("package-lock.json", '{"packages":{"":{"dependencies":{}}}}');
    write("docs/article-mcp.md", "Guide");
    write("src/lib/email/central-email-provider.ts", "export {}");
    write("src/lib/email/outpost.ts", "throw Error('local queue')");
    write("src/lib/email/outpost-email-provider.ts", "throw Error('local provider')");
    write("src/lib/email/resend-email-provider.ts", "throw Error('direct delivery')");
    write("scripts/outpost-worker.ts", "export {}");
    write(cached + "/sentinel", "cached");
    for (let i = 0; i < 2; i++) {
      execFileSync(process.execPath, [resolve("scripts/stage-central-mail.mjs"), "--hosted-build"], {
        cwd,
        env: {
          VERCEL: "1", VERCEL_ENV: "production", EMAIL_PROVIDER: "outpost-server",
          POSTFORGE_SHOWCASE_DEPLOYMENT: "1", OUTPOST_SERVER_KEY: "fixture",
          OUTPOST_EVENT_KEY: "fixture", NEXTAUTH_SECRET: "fixture", TMPDIR: cwd,
        },
      });
      expect(existsSync(join(cwd, "src/lib/email/email-provider-factory.ts"))).toBe(true);
      expect(readdirSync(join(cwd, "src/lib/email")).sort()).toEqual([
        "central-email-provider.ts", "email-provider-factory.ts",
      ]);
      expect(existsSync(join(cwd, "scripts/outpost-worker.ts"))).toBe(false);
      expect(readdirSync(join(cwd, cached))).toEqual(["sentinel"]);
      expect(readdirSync(cwd).some(name => name.startsWith(".hosted-swap-"))).toBe(false);
    }
  } finally {
    rmSync(cwd, { recursive: true });
  }
});
