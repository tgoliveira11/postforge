// Build a fresh hosted-only tree after legacy dispatch and retention have been reconciled.
import { execFileSync } from "node:child_process";
import { cpSync, rmSync, readdirSync, renameSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, lstatSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import assert from "node:assert/strict";

// Vercel builds from a disposable checkout, which may not include Git metadata.
const hosted = process.argv.includes("--hosted-build");
if (hosted) {
  if (process.env.POSTFORGE_SHOWCASE_DEPLOYMENT !== "1") process.exit(0);
  if (process.env.VERCEL !== "1" || process.env.VERCEL_ENV !== "production" ||
      process.env.EMAIL_PROVIDER !== "outpost-server" ||
      process.env.OUTPOST_ACCOUNT_CANARY || process.env.OUTPOST_LEGACY_DRAIN === "1" ||
      !["OUTPOST_SERVER_KEY", "OUTPOST_EVENT_KEY", "NEXTAUTH_SECRET"].every(key => process.env[key]?.trim())) {
    throw new Error("Invalid hosted central mail profile");
  }
}
const target = mkdtempSync(join(tmpdir(), "central-mail-"));
const read = path => readFileSync(path, "utf8");
const save = (path, value) => {
  mkdirSync(dirname(join(target,path)), {recursive:true});
  writeFileSync(join(target,path), value);
};
const pkg = JSON.parse(read("package.json"));
const lock = JSON.parse(read("package-lock.json"));
const tracked = hosted
  ? readdirSync("src", { recursive: true, withFileTypes: true })
      .filter(entry => !entry.isDirectory())
      .map(entry => join("src", relative("src", join(entry.parentPath, entry.name))))
  : execFileSync("git", ["ls-files","-z","src","public","docs/article-mcp.md","LICENSE","next.config.ts",
  "postcss.config.mjs","tsconfig.json", "showcase/media","scripts/check-showcase.mjs"], {encoding:"utf8"}).split("\0").filter(Boolean);
for (const path of new Set([...tracked,"src/lib/email/central-email-provider.ts"])) {
  // Keep only the static tombstone, never a worker or a redirect lookup.
  if (path === "src/app/api/cron/outpost/route.ts") {
    assert.doesNotMatch(read(path), /import|require|worker/);
    save(path, read(path));
    continue;
  }
  if (/\.test\.tsx?$|(^|\/)outpost[./-]|^src\/lib\/email\/(dev-|resend-|email-provider-factory)/.test(path)) continue;
  assert(lstatSync(path).isFile());
  let text;
  if (path === "src/db/schema.ts") {
    text = 'export * from "@tgoliveira/secure-auth/drizzle/schema";\nexport * from "./blog-schema";\n';
  } else if (path === "src/lib/env.ts") {
    text = read(path).replace(/export type EmailProviderName = .*;/,'export type EmailProviderName = "outpost-server";')
      .replace(/export function readResendApiKey[^}]+}/,"");
  }
  if (text !== undefined) save(path,text);
  else {
    mkdirSync(dirname(join(target,path)), {recursive:true});
    copyFileSync(path,join(target,path));
  }
  if (/^src\/.*\.(ts|tsx|css)$/.test(path)) {
    assert.doesNotMatch(read(join(target,path)), /@tgoliveira\/outpost|from "resend"|OUTPOST_ADMIN_BASE/);
  }
}
save("src/lib/email/email-provider-factory.ts", `import { createCentralEmailProvider } from "./central-email-provider";
export function createEmailProvider() {
  if (process.env.EMAIL_PROVIDER !== "outpost-server" || process.env.OUTPOST_ACCOUNT_CANARY || process.env.OUTPOST_LEGACY_DRAIN === "1") {
    throw new Error("Central mail profile required");
  }
  return createCentralEmailProvider();
}
`);
for (const name of ["@tgoliveira/outpost","resend"]) {
  delete pkg.dependencies[name];
  delete lock.packages[""].dependencies[name];
  for (const path of Object.keys(lock.packages)) {
    if (path === "node_modules/"+name || path.startsWith("node_modules/"+name+"/")) delete lock.packages[path];
  }
}
pkg.scripts={build:"next build", typecheck:"tsc --noEmit", start:"next start","build:showcase":"node scripts/check-showcase.mjs && next build"};
save(".npmrc","legacy-peer-deps=true\n");
save("package.json",JSON.stringify(pkg,null,2)+"\n");
save("package-lock.json",JSON.stringify(lock,null,2)+"\n");
assert.ok(read(hosted ? "docs/article-mcp.md" : join(target, "docs/article-mcp.md")).trim());
assert.doesNotMatch(read(join(target, "package.json")), /"(@tgoliveira\/outpost|resend)"/);
if (hosted) {
  // Swap only the build sandbox source. Next traces only the central application.
  // Keep the swap on the checkout filesystem and outside the restored dependency cache.
  const backup = mkdtempSync(".hosted-swap-");
  renameSync("src", join(backup, "src"));
  for (const file of readdirSync("scripts")) {
    if (/^outpost-.*\.ts$/.test(file)) renameSync(join("scripts", file), join(backup, file));
  }
  cpSync(join(target, "src"), "src", { recursive: true });
  rmSync(backup, { recursive: true });
  console.log("Hosted central mail profile selected");
} else {
  console.log(target);
}
