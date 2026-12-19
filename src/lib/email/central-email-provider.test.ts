import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createEmailProvider } from "./email-provider-factory";

const key = "sa_" + "b".repeat(32);
const mail = { to: "user@example.invalid", subject: "Account", html: "<p>Security</p>" };
const receipt = { messageId: crypto.randomUUID(), correlationId: crypto.randomUUID() };
const request = vi.fn();
beforeEach(() => {
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("EMAIL_PROVIDER", "outpost-server");
  vi.stubEnv("OUTPOST_SERVER_KEY", key);
  vi.stubEnv("OUTPOST_EVENT_KEY", "e".repeat(43));
  vi.stubGlobal("fetch", request);
  request.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("binds one auth link to a keyed occurrence and accepts duplicate receipts", async () => {
  request.mockResolvedValueOnce(Response.json({ ...receipt, state: "queued" }, { status: 202 }))
    .mockResolvedValueOnce(Response.json({ ...receipt, deduplicated: true }));
  const event = { ...mail, text: "https://example.invalid/verify-email?token=" + "a".repeat(43) };
  await createEmailProvider().send(event);
  vi.stubEnv("OUTPOST_SERVER_KEY", "sa_" + "d".repeat(32));
  await createEmailProvider().send(event);
  const [url, options] = request.mock.calls[0];
  expect(url).toBe("https://outpost-server.vercel.app/api/v1/messages");
  expect(options.redirect).toBe("error");
  expect(options.headers.Authorization).toBe("Bearer " + key);
  expect(options.headers["Idempotency-Key"]).toMatch(/^[a-f0-9]{64}$/);
  expect(options.headers["Idempotency-Key"]).toBe(request.mock.calls[1][1].headers["Idempotency-Key"]);
  expect(JSON.parse(options.body)).toEqual({ ...event, kind: "raw", expiresAt: expect.any(String) });
});
it("keeps distinct notifications separate and fails closed without fallback", async () => {
  request.mockResolvedValueOnce(Response.json({}, { status: 202 }))
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockRejectedValueOnce(new Error("sensitive"));
  for (let i = 0; i < 3; i++) {
    await expect(createEmailProvider().send(mail)).rejects.toThrow(/^Central account email unavailable$/);
  }
  expect(request).toHaveBeenCalledTimes(3);
  expect(new Set(request.mock.calls.map(([, opts]) => opts.headers["Idempotency-Key"])).size).toBe(3);
});
it("does not submit with missing credentials or preview environment", async () => {
  vi.stubEnv("VERCEL_ENV", "preview");
  await expect(createEmailProvider().send(mail)).rejects.toThrow();
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("OUTPOST_EVENT_KEY", "");
  await expect(createEmailProvider().send(mail)).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();
});
