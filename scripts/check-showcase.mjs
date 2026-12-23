import { resolve } from "node:path";

// Only the official Vercel project uses this build entry point. Never print values.
const required = [
  "DATABASE_URL",
  "ADMIN_EMAIL",
  "APP_BASE_URL",
  "NEXTAUTH_URL",
  "NEXTAUTH_SECRET",
  "TWO_FACTOR_SECRET_ENCRYPTION_KEY",
  "EMAIL_FROM",
  "GOOGLE_ANALYTICS_MEASUREMENT_ID",
];
const expected = {
  VERCEL: "1",
  VERCEL_ENV: "production",
  VERCEL_GIT_COMMIT_REF: "main",
  POSTFORGE_THEME: "showcase",
  POSTFORGE_SHOWCASE_DEPLOYMENT: "1",
  EMAIL_PROVIDER: "outpost-server",
  EMAIL_VERIFICATION_SEND_ON_REGISTER: "true",
  EMAIL_VERIFICATION_REQUIRE_BEFORE_SIGN_IN: "true",
  UPLOAD_PROVIDER: "vercel-blob-private",
  AUTH_API_KEYS_ENABLED: "true",
  ARTICLE_MCP_ENABLED: "true",
  ARTICLE_MCP_REQUIRE_APPROVAL: "true",
};

const canonical = new URL("https://postforge.tgoliveira11.tech");
const failures = required.filter((key) => !process.env[key]?.trim());
for (const key of ["APP_BASE_URL", "NEXTAUTH_URL", "WEBAUTHN_ORIGIN"]) {
  const url = process.env[key]?.trim();
  if (url && url !== canonical.origin && url !== canonical.href) failures.push(key);
}
if ((process.env.WEBAUTHN_RP_ID?.trim() || canonical.hostname) !== canonical.hostname) {
  failures.push("WEBAUTHN_RP_ID");
}
for (const [key, value] of Object.entries(expected)) {
  if (process.env[key] !== value) failures.push(key);
}
if (!/^sa_[\w-]{32}$/.test(process.env.OUTPOST_SERVER_KEY ?? "")) failures.push("OUTPOST_SERVER_KEY");
if (!/^[\w-]{43,128}$/.test(process.env.OUTPOST_EVENT_KEY ?? "")) failures.push("OUTPOST_EVENT_KEY");
if (process.env.OUTPOST_ACCOUNT_CANARY) failures.push("OUTPOST_ACCOUNT_CANARY");
if (process.env.OUTPOST_LEGACY_DRAIN === "1") failures.push("OUTPOST_LEGACY_DRAIN");
if (resolve(process.env.UPLOAD_LOCAL_DIR?.trim() || ".") !== resolve("showcase/media")) {
  failures.push("UPLOAD_LOCAL_DIR");
}
if (!process.env.BLOB_PRIVATE_READ_WRITE_TOKEN?.trim()) {
  const store = process.env.BLOB_READ_WRITE_TOKEN?.match(/^vercel_blob_rw_([a-zA-Z0-9]+)_/);
  if (!store || process.env.POSTFORGE_PRIVATE_STORE_ID !== "store_" + store[1]) {
    failures.push("POSTFORGE_PRIVATE_STORE_ID");
  }
}
if (failures.length) throw new Error("Check Showcase configuration: " + failures.join(", "));
console.log("Showcase production configuration checked.");
