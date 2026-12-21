import { randomUUID } from "node:crypto";
import { it, expect, vi } from "vitest";
import { closeDb, db } from "@/db/get-db";
import { outpostOutbox } from "@/db/schema";

it.skipIf(process.env.TEST_SHOWCASE_REGISTRATION !== "1")(
  "uses only central Outpost for invited registration and password recovery",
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
      EMAIL_PROVIDER: "outpost-server",
      EMAIL_FROM: "PostForge <mail@example.com>",
      OUTPOST_SERVER_KEY: "sa_" + "a".repeat(32),
      OUTPOST_EVENT_KEY: "b".repeat(43),
    };
    for (const [key, value] of Object.entries(config)) vi.stubEnv(key, value);
    const transport = vi.fn<(url: string, options: RequestInit) => Promise<Response>>(async () =>
      Response.json({ state: "queued", messageId: randomUUID(), correlationId: randomUUID() }, { status: 202 })
    );
    vi.stubGlobal("fetch", transport);
    const password = randomUUID() + "Aa1!";
    const request = (path: string, body: object) => new Request(origin + "/api/auth/" + path, {
      method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body),
    });
    const messageToken = (index: number, path: string) => {
      const [destination, options] = transport.mock.calls[index];
      expect(destination).toBe("https://outpost-server.vercel.app/api/v1/messages");
      const message = JSON.parse(String(options.body));
      expect(message.to).toBe(email);
      expect(message.tokenDigest).toMatch(/^[a-f0-9]{64}$/);
      const token = message.html.split(origin + path + "?token=")[1]?.match(/^[\w-]{43}/)?.[0];
      expect(Boolean(token)).toBe(true);
      return token;
    };
    try {
      const register = await import("@/app/api/auth/register/route");
      const verify = await import("@/app/api/auth/verify-email/confirm/route");
      const login = await import("@/app/api/auth/login/start/route");
      const forgot = await import("@/app/api/auth/forgot-password/route");
      expect((await register.POST(request("register", { email: "other@example.com", password }))).status).toBe(403);
      expect(transport).not.toHaveBeenCalled();
      const response = await register.POST(request("register", { email, password }));
      expect(response.status).toBe(201);
      expect(await response.json()).toMatchObject({
        requiresEmailVerification: true,
        requireEmailVerificationBeforeSignIn: true,
      });
      expect(transport).toHaveBeenCalledTimes(1);
      const token = messageToken(0, "/verify-email");
      expect((await verify.POST(request("verify-email/confirm", { token }))).status).toBe(200);
      expect((await login.POST(request("login/start", { email, password }))).status).toBe(200);
      expect((await forgot.POST(request("forgot-password", { email }))).status).toBe(200);
      expect(transport).toHaveBeenCalledTimes(2);
      messageToken(1, "/reset-password");
      expect(await db.select({ id: outpostOutbox.id }).from(outpostOutbox).limit(1)).toEqual([]);
    } finally {
      await closeDb();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  }
);
