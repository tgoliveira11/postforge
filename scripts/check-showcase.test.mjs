import { afterEach, expect, it, vi } from "vitest";
const env = {
  VERCEL_ENV: "production",
  VERCEL_GIT_COMMIT_REF: "main",
  POSTFORGE_THEME: "showcase",
  POSTFORGE_SHOWCASE_DEPLOYMENT: "1",
  EMAIL_PROVIDER: "outpost",
  EMAIL_VERIFICATION_SEND_ON_REGISTER: "true",
  EMAIL_VERIFICATION_REQUIRE_BEFORE_SIGN_IN: "true",
  UPLOAD_LOCAL_DIR: "./showcase/media",
  UPLOAD_PROVIDER: "vercel-blob-private",
  AUTH_API_KEYS_ENABLED: "true",
  ARTICLE_MCP_ENABLED: "true",
  ARTICLE_MCP_REQUIRE_APPROVAL: "true",
  BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_demo_fixture",
  POSTFORGE_PRIVATE_STORE_ID: "store_demo",
  BLOB_PRIVATE_READ_WRITE_TOKEN: undefined,
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it("keeps scheduling off for ordinary sites", async () => {
  vi.stubEnv("POSTFORGE_SHOWCASE_DEPLOYMENT", undefined);
  expect((await import("../vercel.ts")).config).toEqual({});
});

it("checks production policy before building and schedules recovery", async () => {
  for (const key of [
    "DATABASE_URL",
    "ADMIN_EMAIL",
    "APP_BASE_URL",
    "NEXTAUTH_URL",
    "NEXTAUTH_SECRET",
    "TWO_FACTOR_SECRET_ENCRYPTION_KEY",
    "EMAIL_FROM",
    "RESEND_API_KEY",
    "CRON_SECRET",
    "OUTPOST_RECIPIENT_HMAC_KEY",
    "OUTPOST_ENCRYPTION_KEY",
    "GOOGLE_ANALYTICS_MEASUREMENT_ID",
  ])
    vi.stubEnv(key, "fixture");
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  await import("./check-showcase.mjs");
  expect((await import("../vercel.ts")).config.crons).toEqual([
    { path: "/api/cron/outpost", schedule: "*/30 * * * *" },
  ]);
});

it("rejects previews, mismatched storage and direct publishing without printing secrets", async () => {
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "feature/test");
  vi.stubEnv("POSTFORGE_PRIVATE_STORE_ID", "store_other");
  vi.stubEnv("ARTICLE_MCP_REQUIRE_APPROVAL", "false");
  await expect(import("./check-showcase.mjs")).rejects.toThrow(
    /VERCEL_GIT_COMMIT_REF.*ARTICLE_MCP_REQUIRE_APPROVAL.*POSTFORGE_PRIVATE_STORE_ID/
  );
});
