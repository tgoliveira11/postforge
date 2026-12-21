import { afterEach, expect, it, vi } from "vitest";

vi.mock("node:fs", async (original) => ({
  ...(await original()),
  mkdtempSync() { throw new Error("Unexpected staging attempt"); },
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it("blocks an ambiguous hosted profile before touching the checkout", async () => {
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("POSTFORGE_SHOWCASE_DEPLOYMENT", "1");
  vi.stubEnv("EMAIL_PROVIDER", "outpost-server");
  vi.stubEnv("OUTPOST_ACCOUNT_CANARY", "admin");
  const previous = process.argv;
  try {
    process.argv = ["node", "stage-central-mail.mjs", "--hosted-build"];
    vi.stubEnv("OUTPOST_SERVER_KEY", "fixture");
    vi.stubEnv("OUTPOST_EVENT_KEY", "fixture");
    vi.stubEnv("NEXTAUTH_SECRET", "fixture");
    await expect(import("./stage-central-mail.mjs")).rejects.toThrow("Invalid hosted central mail profile");
    vi.resetModules();
    vi.stubEnv("OUTPOST_ACCOUNT_CANARY", "");
    vi.stubEnv("OUTPOST_LEGACY_DRAIN", "1");
    await expect(import("./stage-central-mail.mjs")).rejects.toThrow("Invalid hosted central mail profile");
    vi.resetModules();
    vi.stubEnv("OUTPOST_LEGACY_DRAIN", "");
    vi.stubEnv("EMAIL_PROVIDER", "outpost");
    await expect(import("./stage-central-mail.mjs")).rejects.toThrow("Invalid hosted central mail profile");
    vi.resetModules();
    vi.stubEnv("EMAIL_PROVIDER", "outpost-server");
    vi.stubEnv("OUTPOST_SERVER_KEY", "");
    await expect(import("./stage-central-mail.mjs")).rejects.toThrow("Invalid hosted central mail profile");
  } finally {
    process.argv = previous;
  }
});
