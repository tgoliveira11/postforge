import { afterEach, expect, it, vi } from "vitest";
import { idlePilot, reservedDiscovery } from "@/lib/showcase-idle";
import { snapshot } from "./showcase-snapshot";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

it("requires explicit hosted theme and pilot and preserves unrelated routes", () => {
  vi.stubEnv("POSTFORGE_SHOWCASE_IDLE", "1");
  vi.stubEnv("POSTFORGE_THEME", "showcase");
  vi.stubEnv("POSTFORGE_SHOWCASE_DEPLOYMENT", "0");
  expect(idlePilot()).toBe(false);
  vi.stubEnv("POSTFORGE_SHOWCASE_DEPLOYMENT", "1");
  expect(reservedDiscovery("/.well-known/oauth-protected-resource/api/mcp")).toBe(true);
  expect(reservedDiscovery("/.well-known/openid-configuration")).toBe(true);
  expect(reservedDiscovery("/.well-known/security.txt")).toBe(false);
  expect(reservedDiscovery("/.well-known/oauth-protected-resource/api/mcp/x")).toBe(false);
  vi.stubEnv("POSTFORGE_THEME", "default");
  expect(idlePilot()).toBe(false);
});

it("coalesces, bounds missed invalidation on a second instance and retries failures", async () => {
  vi.useFakeTimers();
  let value = 1;
  const load = vi.fn(async () => value);
  const a = snapshot(load);
  const b = snapshot(load);
  expect(await Promise.all([a.read(), a.read(), b.read()])).toEqual([1,1,1]);
  expect(load).toHaveBeenCalledTimes(2);
  value++;
  a.clear();
  expect(await a.read()).toBe(2);
  expect(await b.read()).toBe(1);
  vi.advanceTimersByTime(4000);
  load.mockRejectedValueOnce(new Error("offline"));
  await expect(b.read()).rejects.toThrow("offline");
  expect(await b.read()).toBe(2);
});
