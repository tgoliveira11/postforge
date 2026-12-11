import { describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const { packageHealth } = vi.hoisted(() => ({ packageHealth: vi.fn() }));

vi.mock("@/lib/auth/secure-auth", () => ({
  secureAuth: { routes: { health: { GET: packageHealth } } },
}));

describe("Secure Auth package health endpoint", () => {
  it("preserves the successful package health response", async () => {
    const ready = Response.json({ ok: true, database: { ready: true } });
    packageHealth.mockResolvedValueOnce(ready);
    await expect(GET()).resolves.toBe(ready);
  });

  it("returns a generic 503 when the package reports a database error", async () => {
    packageHealth.mockResolvedValueOnce(
      Response.json({ database: { error: "internal database diagnostics" } }, { status: 503 }),
    );
    const response = await GET();
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      database: { ready: false, error: "Database unavailable" },
    });
  });
});
