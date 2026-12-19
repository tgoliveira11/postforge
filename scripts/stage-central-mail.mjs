// Build a fresh hosted-only tree after legacy dispatch and retention have been reconciled.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, lstatSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";

const target = mkdtempSync(join(tmpdir(), "central-mail-"));
const read = path => readFileSync(path, "utf8");
const save = (path, value) => {
  mkdirSync(dirname(join(target,path)), {recursive:true});
  writeFileSync(join(target,path), value);
};
const pkg = JSON.parse(read("package.json"));
const lock = JSON.parse(read("package-lock.json"));
const tracked = execFileSync("git", ["ls-files","-z","src","public","LICENSE","next.config.ts",
  "postcss.config.mjs","tsconfig.json", "showcase/media","scripts/check-showcase.mjs"], {encoding:"utf8"}).split("\0").filter(Boolean);
for (const path of new Set([...tracked,"src/lib/email/central-email-provider.ts"])) {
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
  if (process.env.EMAIL_PROVIDER !== "outpost-server" || process.env.OUTPOST_LEGACY_DRAIN === "1") {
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
console.log(target);
