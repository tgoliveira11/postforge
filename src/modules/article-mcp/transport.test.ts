import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { POST } from "@/app/api/mcp/route";

const mocks = vi.hoisted(() => ({
  validate: vi.fn(),
  owner: vi.fn(),
  limit: vi.fn(),
  enabled: vi.fn(),
  register: vi.fn(),
  metadata: vi.fn(),
}));
vi.mock("@/db/client", () => ({ db: { execute: mocks.limit } }));
vi.mock("@/lib/auth/secure-auth", () => ({
  secureAuth: { getServices: async () => ({
    apiKeyService: { validateKey: mocks.validate, isEnabled: mocks.enabled },
    repos: { userRepository: { findById: mocks.owner } },
  }) },
}));
vi.mock("./tools", () => ({
  registerArticleTools(server: McpServer, actor: unknown) {
    mocks.register(actor);
    server.registerTool("example", { inputSchema: {} }, async (_args, extra) => {
      mocks.metadata(extra.requestInfo?.headers);
      return { content: [{ type: "text", text: "ok" }] };
    });
  },
}));

const origin = "https://example.org";
const token = "sa_" + "a".repeat(32);
const principal = { keyId: "key", createdBy: "admin", scopes: ["articles:write"] };
const rpc = { jsonrpc: "2.0", id: 1, method: "tools/list" };
function post(body: unknown = rpc, headers: Record<string, string> = {}, url = origin + "/api/mcp") {
  return POST(new Request(url, {
    method: "POST",
    headers: { authorization: "Bearer " + token, "content-type": "application/json",
      accept: "application/json, text/event-stream", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));
}

describe("stateless article MCP", () => {
  beforeEach(() => {
    vi.stubEnv("ADMIN_EMAIL", "publisher@example.org");
    vi.stubEnv("ARTICLE_MCP_ENABLED", "true");
    vi.stubEnv("AUTH_API_KEYS_ENABLED", "true");
    vi.stubEnv("APP_BASE_URL", origin);
    mocks.enabled.mockReturnValue(true);
    mocks.validate.mockResolvedValue(principal);
    mocks.owner.mockResolvedValue({ id: "admin", email: "publisher@example.org", status: "active", role: "admin" });
    mocks.limit.mockResolvedValue([{ count: 1 }]);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetAllMocks();
  });

  it("requires explicit enablement and a configured endpoint", async () => {
    vi.stubEnv("ARTICLE_MCP_ENABLED", undefined);
    expect((await post()).status).toBe(404);
    vi.stubEnv("ARTICLE_MCP_ENABLED", "true");
    vi.stubEnv("AUTH_API_KEYS_ENABLED", "false");
    expect((await post()).status).toBe(404);
    vi.stubEnv("AUTH_API_KEYS_ENABLED", "true");
    mocks.enabled.mockReturnValueOnce(false);
    expect((await post()).status).toBe(404);
    vi.stubEnv("APP_BASE_URL", undefined);
    vi.stubEnv("NEXTAUTH_URL", undefined);
    expect((await post()).status).toBe(503);
    expect(mocks.validate).not.toHaveBeenCalled();
  });

  it("rejects browser credentials, untrusted origins, query strings, hosts and insecure endpoints", async () => {
    for (const headers of [{ cookie: "session=secret" }, { origin: "null" },
      { origin: "https://example.org.other" }, { host: "other.com" }]) {
      expect((await post(rpc, headers)).status).toBe(403);
    }
    expect((await post(rpc, {}, origin + "/api/mcp?key=bad")).status).toBe(403);
    vi.stubEnv("APP_BASE_URL", "http://example.org");
    expect((await post(rpc, {}, "http://example.org/api/mcp")).status).toBe(403);
    expect(mocks.validate).not.toHaveBeenCalled();
    vi.stubEnv("APP_BASE_URL", "http://127.0.0.1:3000");
    expect((await post(rpc, {}, "http://127.0.0.1:3000/api/mcp")).status).toBe(200);
  });

  it("requires a valid Secure Auth bearer key with scope and an active admin creator", async () => {
    for (const authorization of ["", "Basic secret", "Bearer invalid", "Bearer " + token + "x"]) {
      expect((await post(rpc, { authorization })).status).toBe(401);
    }
    expect(mocks.limit).not.toHaveBeenCalled();
    mocks.validate.mockResolvedValueOnce(null);
    const denied = await post();
    expect(denied.status).toBe(401);
    expect(denied.headers.get("www-authenticate")).toContain("Bearer");
    expect(mocks.validate).toHaveBeenCalledWith(token);
    for (const override of [{ scopes: ["*"] }, { createdBy: null }]) {
      mocks.validate.mockResolvedValueOnce({ ...principal, ...override });
      expect((await post()).status).toBe(403);
    }
    for (const owner of [null, { status: "active", role: "admin", email: "other@example.org" }, { status: "active", role: "user" }, { status: "suspended", role: "admin" }]) {
      mocks.owner.mockResolvedValueOnce(owner);
      expect((await post()).status).toBe(403);
    }
    expect(mocks.register).not.toHaveBeenCalled();
  });

  it("revalidates key and owner after slow request bodies without counting twice", async () => {
    const now = vi.spyOn(performance, "now");
    now.mockReturnValueOnce(0).mockReturnValueOnce(1100);
    mocks.validate.mockResolvedValueOnce(principal).mockResolvedValueOnce(null);
    expect((await post()).status).toBe(401);
    now.mockReturnValueOnce(0).mockReturnValueOnce(1100);
    mocks.owner.mockResolvedValueOnce({ id: "admin", email: "publisher@example.org", status: "active", role: "admin" })
      .mockResolvedValueOnce(null);
    expect((await post()).status).toBe(403);
    expect(mocks.register).not.toHaveBeenCalled();
    now.mockReturnValueOnce(0).mockReturnValueOnce(1100);
    expect((await post()).status).toBe(200);
    expect(mocks.limit).toHaveBeenCalledTimes(6);
  });

  it("fails closed on both quota windows and service errors", async () => {
    mocks.limit.mockResolvedValueOnce([]);
    const blocked = await post();
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBe("60");
    expect(mocks.validate).not.toHaveBeenCalled();
    mocks.limit.mockResolvedValueOnce([{ count: 1 }]).mockResolvedValueOnce([]);
    expect((await post()).status).toBe(429);
    mocks.validate.mockRejectedValueOnce(new Error(token));
    const failed = await post();
    expect(failed.status).toBe(503);
    expect(await failed.text()).not.toContain(token);
    expect(mocks.register).not.toHaveBeenCalled();
  });

  it("bounds declared and actual payloads and rejects batches", async () => {
    expect((await post(rpc, { "content-length": "4194305" })).status).toBe(413);
    expect((await post("a".repeat(4194305))).status).toBe(413);
    for (const invalid of ["{", "null", "1", [rpc]]) expect((await post(invalid)).status).toBe(400);
    expect(mocks.register).not.toHaveBeenCalled();
    expect((await post(rpc, { accept: "text/plain" })).status).toBe(406);
    expect((await post(rpc, { "content-type": "text/plain" })).status).toBe(415);
  });

  it("negotiates MCP, lists and calls tools without passing credentials to handlers", async () => {
    const init = await post({ ...rpc, method: "initialize", params: {
      protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" },
    } }, { origin });
    expect(init.status).toBe(200);
    expect(init.headers.get("cache-control")).toBe("no-store");
    expect(init.headers.has("mcp-session-id")).toBe(false);
    expect((await init.json()).result.serverInfo.name).toBe("postforge-articles");
    expect((await post({ jsonrpc: "2.0", method: "notifications/initialized" })).status).toBe(202);
    expect((await (await post()).json()).result.tools[0].name).toBe("example");
    const call = await post({ ...rpc, method: "tools/call", params: { name: "example", arguments: {} } },
      { "mcp-protocol-version": "2025-11-25", "x-forwarded-for": "private" });
    expect((await call.json()).result.content[0].text).toBe("ok");
    expect(mocks.validate).toHaveBeenCalledTimes(4);
    expect(mocks.register).toHaveBeenCalledWith({ keyId: "key", scopes: ["articles:write"], userId: "admin" });
    expect(mocks.metadata.mock.calls[0][0]).not.toHaveProperty("authorization");
    expect(mocks.metadata.mock.calls[0][0]).not.toHaveProperty("x-forwarded-for");
  });
});
