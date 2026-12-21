import { createHash } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createEmailProvider } from "./email-provider-factory";

const key = "sa_" + "b".repeat(32);
const mail = { to: "user@example.invalid", subject: "Account", html: "<p>Security</p>" };
const receipt = { messageId: crypto.randomUUID(), correlationId: crypto.randomUUID() };
const request = vi.fn();
beforeEach(() => {
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("NEXTAUTH_SECRET", " local-test ");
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
  expect(JSON.parse(options.body)).toEqual({ ...event, kind: "raw",
    tokenDigest: createHash("sha256").update("local-test:" + "a".repeat(43)).digest("hex"),
    expiresAt: expect.any(String) });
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
  vi.stubEnv("NEXTAUTH_SECRET", " local-test ");
  vi.stubEnv("OUTPOST_EVENT_KEY", "");
  await expect(createEmailProvider().send(mail)).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();
});

const legacy = vi.hoisted(() => vi.fn());
vi.mock("./outpost-email-provider", () => ({
  createOutpostEmailProvider: () => ({ send: legacy }),
}));

it("routes only the admin through the central canary and never retries a rejection locally", async () => {
  vi.stubEnv("OUTPOST_ACCOUNT_CANARY", "admin");
  expect(() => createEmailProvider()).toThrow(/Invalid central account cohort/);
  vi.stubEnv("EMAIL_PROVIDER", "outpost");
  vi.stubEnv("RESEND_API_KEY", "test");
  vi.stubEnv("ADMIN_EMAIL", "");
  expect(() => createEmailProvider()).toThrow(/Invalid central account cohort/);
  vi.stubEnv("ADMIN_EMAIL", mail.to.toUpperCase());
  const provider = createEmailProvider();
  request.mockResolvedValueOnce(new Response(null, { status: 403 }));
  await expect(provider.send(mail)).rejects.toThrow(/unavailable/);
  expect(legacy).not.toHaveBeenCalled();
  const other = { ...mail, to: "user+other@example.invalid" };
  await provider.send(other);
  expect(legacy).toHaveBeenCalledWith(other);
  expect(request).toHaveBeenCalledTimes(1);
});

it("binds HTML-only links and rejects inconsistent or unkeyed tokens before submission", async () => {
  const html = '<a href="https://example.invalid/reset?token=' + "b".repeat(43) + '">Reset</a>';
  const provider = createEmailProvider();
  request.mockResolvedValueOnce(Response.json({ ...receipt, state: "queued" }, { status: 202 }));
  await provider.send({ ...mail, html });
  expect(JSON.parse(request.mock.calls[0][1].body).tokenDigest)
    .toBe(createHash("sha256").update("local-test:" + "b".repeat(43)).digest("hex"));
  await expect(provider.send({ ...mail, html, text: "?token=" + "a".repeat(43) })).rejects.toThrow();
  vi.stubEnv("NEXTAUTH_SECRET", " ");
  await expect(provider.send({ ...mail, html })).rejects.toThrow();
  expect(request).toHaveBeenCalledOnce();
});

it("fails closed for malformed credentials and mismatched admission receipts", async () => {
  const provider = createEmailProvider();
  for (const invalid of ["", "bad-format"]) {
    vi.stubEnv("OUTPOST_SERVER_KEY", invalid);
    await expect(provider.send(mail)).rejects.toThrow(/unavailable/);
  }
  vi.stubEnv("OUTPOST_SERVER_KEY", key);
  vi.stubEnv("OUTPOST_EVENT_KEY", "too-short");
  await expect(provider.send(mail)).rejects.toThrow(/unavailable/);
  expect(request).not.toHaveBeenCalled();
  vi.stubEnv("OUTPOST_EVENT_KEY", "e".repeat(43));
  for (const result of [
    Response.json({ ...receipt, correlationId: "invalid", state: "queued" }, { status: 202 }),
    Response.json({ ...receipt, state: "sent" }, { status: 202 }),
    Response.json({ ...receipt, deduplicated: false }),
    new Response(null, { status: 503 }),
  ]) {
    request.mockResolvedValueOnce(result);
    await expect(provider.send(mail)).rejects.toThrow(/unavailable/);
  }
  expect(request).toHaveBeenCalledTimes(4);
});

it("rejects all local overrides and never falls back on the hosted Showcase", async () => {
  vi.stubEnv("POSTFORGE_SHOWCASE_DEPLOYMENT", "1");
  legacy.mockClear();
  for (const name of ["outpost", "console", "resend"] as const) {
    expect(() => createEmailProvider(name)).toThrow("Central mail profile required");
  }
  vi.stubEnv("OUTPOST_ACCOUNT_CANARY", "admin");
  expect(() => createEmailProvider()).toThrow("Central mail profile required");
  vi.stubEnv("OUTPOST_ACCOUNT_CANARY", "");
  vi.stubEnv("OUTPOST_LEGACY_DRAIN", "1");
  expect(() => createEmailProvider()).toThrow("Central mail profile required");
  vi.stubEnv("OUTPOST_LEGACY_DRAIN", "");
  request.mockResolvedValueOnce(new Response(null, { status: 503 }));
  await expect(createEmailProvider().send(mail)).rejects.toThrow(/unavailable/);
  expect(request).toHaveBeenCalledOnce();
  expect(legacy).not.toHaveBeenCalled();
});
