import { randomUUID } from "node:crypto";
import { it, expect, vi } from "vitest";
import { closeDb } from "@/db/get-db";

const afterTasks: Array<() => Promise<void>> = [];
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (task: () => Promise<void>) => afterTasks.push(task),
}));

it.skipIf(process.env.TEST_SHOWCASE_REGISTRATION !== "1")(
  "limits registration and sends verification through Outpost after the response",
  async () => {
    const url = new URL(process.env.DATABASE_URL!);
    expect(url.hostname).toBe("127.0.0.1");
    expect(url.pathname).toMatch(/_test$/);
    const email = randomUUID() + "@example.com";
    const origin = "http://localhost:3000";
    const config = {
      POSTFORGE_SHOWCASE_DEPLOYMENT: "1",
      ADMIN_EMAIL: email,
      NEXTAUTH_SECRET: randomUUID(),
      NEXTAUTH_URL: origin,
      APP_BASE_URL: origin,
      VERCEL_ENV: "production",
      EMAIL_VERIFICATION_REQUIRE_BEFORE_SIGN_IN: "true",
      EMAIL_VERIFICATION_SEND_ON_REGISTER: "true",
      EMAIL_PROVIDER: "outpost",
      EMAIL_FROM: "PostForge <mail@example.com>",
      RESEND_API_KEY: "fixture",
      OUTPOST_RECIPIENT_HMAC_KEY: randomUUID(),
      OUTPOST_ENCRYPTION_KEY: "42".repeat(32),
      CRON_SECRET: randomUUID(),
    };
    for (const [key, value] of Object.entries(config)) vi.stubEnv(key, value);
    const transport = vi.fn().mockResolvedValue(Response.json({ id: randomUUID() }));
    vi.stubGlobal("fetch", transport);
    try {
      const { POST } = await import("@/app/api/auth/register/route");
      const register = (address: string) =>
        POST(
          new Request(origin + "/api/auth/register", {
            method: "POST",
            headers: { origin, "content-type": "application/json" },
            body: JSON.stringify({ email: address, password: randomUUID() + "Aa1!" }),
          })
        );
      expect((await register("other@example.com")).status).toBe(403);
      const response = await register(email);
      expect(response.status).toBe(201);
      expect(await response.json()).toMatchObject({
        requiresEmailVerification: true,
        requireEmailVerificationBeforeSignIn: true,
      });
      expect(transport).not.toHaveBeenCalled();
      expect(afterTasks.length).toBe(1);
      await afterTasks[0]();
      expect(transport).toHaveBeenCalledTimes(1);
      const message = JSON.parse(transport.mock.calls[0][1].body);
      expect(message.to).toBe(email);
      expect(message.html).toContain("/verify-email");
      const { GET } = await import("@/app/api/cron/outpost/route");
      const cron = origin + "/api/cron/outpost";
      expect((await GET(new Request(cron))).status).toBe(401);
      expect(
        (await GET(new Request(cron, { headers: { authorization: "Bearer " + config.CRON_SECRET } })))
          .status
      ).toBe(200);
    } finally {
      await closeDb();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  }
);
