import { afterEach, expect, it, vi } from "vitest";
import { POST } from "./route";

vi.mock("@/lib/auth/secure-auth", () => ({
  secureAuth: {
    routes: { register: { POST: async (request: Request) => Response.json(await request.json()) } },
  },
}));

const register = (email: string) =>
  POST(
    new Request("http://localhost/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email }),
    })
  );
afterEach(() => vi.unstubAllEnvs());

it("preserves ordinary registration when only the theme is selected", async () => {
  vi.stubEnv("POSTFORGE_THEME", "showcase");
  vi.stubEnv("POSTFORGE_SHOWCASE_DEPLOYMENT", undefined);
  expect((await register("reader@example.test")).status).toBe(200);
});

it("restricts hosted registration and passes the intact request to Secure Auth", async () => {
  vi.stubEnv("POSTFORGE_SHOWCASE_DEPLOYMENT", "1");
  vi.stubEnv("ADMIN_EMAIL", undefined);
  expect((await register("reader@example.test")).status).toBe(403);
  vi.stubEnv("ADMIN_EMAIL", "Editor@example.test");
  expect((await register("reader@example.test")).status).toBe(403);
  expect(await (await register("editor@example.test")).json()).toEqual({ email: "editor@example.test" });
});
