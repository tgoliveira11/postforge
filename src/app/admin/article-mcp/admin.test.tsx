import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ForbiddenError } from "@/lib/errors";
import { POST } from "@/app/api/admin/article-mcp/keys/route";
import { decideArticle, startReview } from "./actions";
import ReviewPage from "./[id]/page";
import { trustedOrigin } from "./access";

const mock = vi.hoisted(() => ({
  api: vi.fn(), session: vi.fn(), findById: vi.fn(), createKey: vi.fn(), revokeKey: vi.fn(),
  listKeys: vi.fn(), isEnabled: vi.fn(), headers: vi.fn(), start: vi.fn(), review: vi.fn(), pending: vi.fn(), public: vi.fn(),
}));
vi.mock("@/lib/auth/secure-auth", () => ({
  secureAuth: { getServices: async () => ({ apiKeyService: mock, repos: { userRepository: mock } }) },
}));
vi.mock("@/modules/admin/authorization", () => ({ requireAdminApiSession: mock.api, requireAdminSession: mock.session }));
vi.mock("@/modules/admin/revalidate-public", () => ({ revalidatePublicPaths: mock.public }));
vi.mock("@/modules/article-mcp/workflow", () => ({
  requestArticleReview: mock.start, getReviewArticle: mock.pending, getPendingArticle: mock.pending, reviewArticle: mock.review, WorkflowError: class extends Error {},
}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => { throw new Error(path); },
  forbidden: () => { throw new Error("forbidden"); },
  notFound: () => { throw new Error("missing"); },
}));
vi.mock("next/headers", () => ({ headers: mock.headers }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const origin = "https://example.org";
const id = "cc8d75e8-24e4-476e-bb34-a60dcaf3064d";
const issue = { action: "create", name: "Agent", expiryDays: 30 };
function request(data = {}, headers = {}) {
  return new Request(origin + "/api/admin/article-mcp/keys", {
    method: "POST", headers: { origin, "content-type": "application/json", ...headers }, body: JSON.stringify(data),
  });
}
function decision(action = "approve") {
  const form = new FormData();
  form.set("id", id);
  form.set("version", "current");
  form.set("decision", action);
  return form;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("APP_BASE_URL", origin);
  vi.stubEnv("ARTICLE_MCP_ENABLED", "true");
  vi.stubEnv("AUTH_API_KEYS_ENABLED", "true");
  mock.api.mockResolvedValue({ user: { id: "admin" } });
  mock.session.mockResolvedValue({ user: { id: "admin" } });
  mock.headers.mockResolvedValue(new Headers({ origin }));
  mock.findById.mockResolvedValue({ role: "admin", status: "active" });
  mock.isEnabled.mockReturnValue(true);
  mock.createKey.mockResolvedValue({ rawKey: "display-once", apiKey: { keyHash: "private" } });
  mock.pending.mockResolvedValue({ version: "current", post: { slug: "test" } });
});
afterEach(() => { vi.unstubAllEnvs(); });

describe("Article MCP key administration", () => {
  it("rejects cross-origin, bearer and non-session requests before issuance", async () => {
    expect((await POST(request(issue, { origin: "https://other.invalid" }))).status).toBe(403);
    expect((await POST(request(issue, { authorization: "Bearer token" }))).status).toBe(403);
    expect((await POST(request(issue, { "content-type": "text/plain" }))).status).toBe(415);
    expect(mock.api).not.toHaveBeenCalled();
    mock.api.mockRejectedValue(new ForbiddenError());
    expect((await POST(request(issue))).status).toBe(403);
    expect(mock.createKey).not.toHaveBeenCalled();
    vi.stubEnv("APP_BASE_URL", "http://example.org");
    expect(trustedOrigin("http://example.org")).toBe(false);
    vi.stubEnv("APP_BASE_URL", "invalid");
    expect(trustedOrigin("null")).toBe(false);
  });
  it("binds least-privilege credentials to a human and returns only the one-time secret", async () => {
    const response = await POST(request(issue));
    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toEqual({ rawKey: "display-once" });
    expect(mock.createKey).toHaveBeenCalledWith({ name: "Agent", expiryDays: 30, createdBy: "admin", scopes: ["articles:write"] });
    await POST(request({ ...issue, scopes: ["articles:publish", "articles:assets", "articles:taxonomy"] }));
    expect(mock.createKey).toHaveBeenLastCalledWith(expect.objectContaining({
      scopes: ["articles:write", "articles:publish", "articles:assets", "articles:taxonomy"],
    }));
  });
  it("passes an explicit no-expiry choice to Secure Auth without expanding permissions", async () => {
    const response = await POST(request({ ...issue, expiryDays: "never" }));
    expect(response.status).toBe(201);
    expect(mock.createKey).toHaveBeenCalledExactlyOnceWith({
      name: "Agent", expiryDays: null, createdBy: "admin", scopes: ["articles:write"],
    });
  });
  it("blocks arbitrary scopes, invalid lifetimes, spoofed owners, disabled issuance and suspended admins", async () => {
    for (const expiryDays of [undefined, null, false, "", "30", "Never", -1, 1.5]) {
      expect((await POST(request({ ...issue, expiryDays }))).status).toBe(400);
    }
    for (const extra of [{ scopes: ["*"] }, { expiryDays: 0 }, { expiryDays: 366 }, { createdBy: "other" }]) {
      expect((await POST(request({ ...issue, ...extra }))).status).toBe(400);
    }
    mock.findById.mockResolvedValueOnce({ role: "admin", status: "suspended" });
    expect((await POST(request(issue))).status).toBe(403);
    vi.stubEnv("ARTICLE_MCP_ENABLED", "false");
    expect((await POST(request(issue))).status).toBe(403);
    expect(mock.createKey).not.toHaveBeenCalled();
  });
  it("can revoke article keys even after disabling the transport", async () => {
    vi.stubEnv("ARTICLE_MCP_ENABLED", "false");
    mock.listKeys.mockResolvedValueOnce([{ id, scopes: ["other"] }]).mockResolvedValue([{ id, scopes: ["articles:write"] }]);
    const data = { action: "revoke", keyId: id };
    expect((await POST(request(data))).status).toBe(404);
    expect((await POST(request(data))).status).toBe(200);
    expect(mock.revokeKey).toHaveBeenCalledExactlyOnceWith(id, "admin");
  });
});

describe("Admin review", () => {
  it("requires an explicit, trusted start separate from approval", async () => {
    mock.headers.mockResolvedValueOnce(new Headers({origin, authorization:"Bearer machine"}));
    await expect(startReview(decision())).rejects.toThrow("forbidden");
    expect(mock.start).not.toHaveBeenCalled();
    mock.pending.mockResolvedValue({state:"draft",version:"current",tags:[],assets:[],post:{id,status:"draft",title:"Test",contentMarkdown:"Text"}});
    const html = renderToStaticMarkup(await ReviewPage({params:Promise.resolve({id})}));
    expect(html).toContain("Request human review");
    expect(html).not.toContain("Approve and publish");
    await expect(startReview(decision())).rejects.toThrow("/admin/article-mcp/"+id);
    expect(mock.start).toHaveBeenCalledExactlyOnceWith("admin",id,"current");
    expect(mock.review).not.toHaveBeenCalled();
    expect(mock.public).not.toHaveBeenCalled();
  });

  it("requires a human admin with an active database role and trusted origin", async () => {
    mock.headers.mockResolvedValueOnce(new Headers());
    await expect(decideArticle(decision())).rejects.toThrow("forbidden");
    mock.headers.mockResolvedValueOnce(new Headers({ origin, authorization: "Bearer machine" }));
    await expect(decideArticle(decision())).rejects.toThrow("forbidden");
    mock.findById.mockResolvedValueOnce({ role: "user", status: "active" });
    await expect(decideArticle(decision())).rejects.toThrow("forbidden");
    expect(mock.review).not.toHaveBeenCalled();
  });
  it("rejects stale submissions without publishing or leaking service failures", async () => {
    mock.pending.mockResolvedValueOnce({ version: "updated" });
    await expect(decideArticle(decision())).rejects.toThrow("decision=conflict");
    expect(mock.review).not.toHaveBeenCalled();
    mock.review.mockRejectedValueOnce(new Error("private"));
    await expect(decideArticle(decision())).rejects.toThrow("decision=conflict");
    expect(mock.public).not.toHaveBeenCalled();
  });
  it("binds decisions to the human, exact version and action", async () => {
    for (const action of ["reject", "approve"]) {
      await expect(decideArticle(decision(action))).rejects.toThrow("/admin/article-mcp");
      expect(mock.review).toHaveBeenLastCalledWith("admin", id, "current", action);
    }
    expect(mock.public).toHaveBeenCalledExactlyOnceWith("test");
  });
  it("isolates previews, escapes metadata and disables expired schedules", async () => {
    mock.pending.mockResolvedValue({
      version: "current", tags: [], assets: [], scheduledAt: new Date(0),
      post: { id, title: "<script>alert(1)</script>", contentMarkdown: "**Preview** ![img](https://example.org/image)" },
    });
    const html = renderToStaticMarkup(await ReviewPage({ params: Promise.resolve({ id }) }));
    expect(html).toContain('sandbox=""');
    expect(html).toContain("default-src");
    expect(html).toContain("disabled");
    expect(html).toContain("Approve and schedule");
    expect(html).not.toContain("<script>alert");
  });
});
