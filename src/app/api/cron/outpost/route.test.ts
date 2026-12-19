import { afterEach, expect, it, vi } from "vitest";
import { GET } from "./route";

const request = (token: string) =>
  new Request("http://localhost/api/cron/outpost", {
    headers: { authorization: "Bearer " + token },
  });

afterEach(() => vi.unstubAllEnvs());

it("keeps the worker disabled when only the theme is selected", async () => {
  vi.stubEnv("POSTFORGE_THEME", "showcase");
  vi.stubEnv("POSTFORGE_SHOWCASE_DEPLOYMENT", undefined);
  expect((await GET(request("anything"))).status).toBe(404);
});

it("requires the configured cron secret and Outpost provider", async () => {
  vi.stubEnv("POSTFORGE_SHOWCASE_DEPLOYMENT", "1");
  vi.stubEnv("CRON_SECRET", undefined);
  expect((await GET(request("undefined"))).status).toBe(401);
  vi.stubEnv("CRON_SECRET", "fixture");
  vi.stubEnv("EMAIL_PROVIDER", "console");
  expect((await GET(request("invalid"))).status).toBe(401);
  expect((await GET(request("fixture"))).status).toBe(503);
});
