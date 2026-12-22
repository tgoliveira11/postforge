import { afterEach, expect, it, vi } from "vitest";
import { rejectProbe } from "./reader-probes";
afterEach(() => { vi.unstubAllEnvs(); });
it("reserves only explicit probe segments when enabled", () => {
  vi.stubEnv("READER_REJECT_PROBES", "false");
  expect(rejectProbe("/.env")).toBe(false);
  vi.stubEnv("READER_REJECT_PROBES", "true");
  for (const path of ["/.env", "/%2eENV.local", "/.git/config", "/wp-admin/"]) expect(rejectProbe(path)).toBe(true);
  for (const path of ["/blog/wp-admin", "/api/assets/posts/.env", "/.environment", "/.github", "/wp-admin-guide", "/%", "/.well-known/security.txt"]) expect(rejectProbe(path)).toBe(false);
});
