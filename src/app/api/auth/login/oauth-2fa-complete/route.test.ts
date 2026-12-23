import { expect, it, vi } from "vitest";
import { POST } from "./route";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));

it("rejects OAuth completion without a pending upgrade cookie", async () => {
  const response = await POST(new Request("http://localhost/api/auth/login/oauth-2fa-complete", {
    method: "POST",
  }));
  expect(response.status).toBe(401);
});
