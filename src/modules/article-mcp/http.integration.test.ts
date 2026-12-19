import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { apiKeys, rateLimitBuckets, users } from "@tgoliveira/secure-auth/drizzle/schema";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db, closeDb } from "@/db/get-db";
import { findPublishedPostBySlug } from "@/modules/posts/posts.repository";
import { posts } from "@/modules/posts/posts.schema";
import { getPendingArticle, reviewArticle } from "./workflow";

const testUrl = process.env.ARTICLE_MCP_TEST_DATABASE_URL;
describe.skipIf(!testUrl)("article MCP HTTP and Secure Auth on disposable PostgreSQL", () => {
  const base = "https://publisher.example.test";
  const userId = randomUUID();
  const email = userId + "@example.test";
  let connected = false;
  let keyId: string | undefined;

  beforeAll(async () => {
    const url = new URL(testUrl!);
    if (!["postgres:", "postgresql:"].includes(url.protocol) || url.search || url.hash ||
      !["127.0.0.1", "localhost"].includes(url.hostname) || !/^\/[a-z0-9_]+_test$/.test(url.pathname)) {
      throw new Error("Use a disposable loopback database ending in _test.");
    }
    await closeDb();
    vi.stubEnv("DATABASE_URL", testUrl);
    vi.stubEnv("APP_BASE_URL", base);
    vi.stubEnv("NEXTAUTH_URL", base);
    vi.stubEnv("NEXTAUTH_SECRET", randomUUID());
    vi.stubEnv("ADMIN_EMAIL", email);
    vi.stubEnv("AUTH_API_KEYS_ENABLED", "true");
    vi.stubEnv("ARTICLE_MCP_ENABLED", "true");
    vi.stubEnv("ARTICLE_MCP_REQUIRE_APPROVAL", undefined);
    vi.stubEnv("EMAIL_PROVIDER", "console");
    connected = true;
    await db.insert(users).values({ id: userId, email, authProvider: "credentials", role: "admin", status: "active" });
  });

  afterAll(async () => {
    if (!connected) return;
    try {
      await db.delete(posts).where(eq(posts.createdBy, userId));
      if (keyId) {
        await db.delete(rateLimitBuckets).where(eq(rateLimitBuckets.bucketKey, "article-mcp:" + keyId));
        await db.delete(apiKeys).where(eq(apiKeys.id, keyId));
      }
      await db.delete(users).where(eq(users.id, userId));
    } finally {
      await closeDb();
      vi.unstubAllEnvs();
    }
  });

  it("stores no expiry in Secure Auth and still honors revocation", async () => {
    const { secureAuth } = await import("@/lib/auth/secure-auth");
    const { apiKeyService } = await secureAuth.getServices();
    const { rawKey, apiKey } = await apiKeyService.createKey({
      name: "No expiry", createdBy: userId, scopes: ["articles:write"], expiryDays: null,
    });
    try {
      const [stored] = await db.select({ expiresAt: apiKeys.expiresAt }).from(apiKeys).where(eq(apiKeys.id, apiKey.id));
      expect(stored.expiresAt).toBeNull();
      expect((await apiKeyService.validateKey(rawKey))?.keyId).toBe(apiKey.id);
      await apiKeyService.revokeKey(apiKey.id, userId);
      expect(await apiKeyService.validateKey(rawKey)).toBeFalsy();
    } finally {
      await db.delete(apiKeys).where(eq(apiKeys.id, apiKey.id));
    }
  });

  it("publishes only an approved draft and denies a revoked API key", async () => {
    // Import after configuring the isolated environment, before constructing the auth service.
    const { secureAuth } = await import("@/lib/auth/secure-auth");
    const { POST } = await import("@/app/api/mcp/route");
    const { apiKeyService } = await secureAuth.getServices();
    const { rawKey, apiKey } = await apiKeyService.createKey({
      name: "Integration test", createdBy: userId, scopes: ["articles:write", "articles:publish"], expiryDays: 1,
    });
    keyId = apiKey.id;
    let id = 0;
    const rpc = (method: string, params: object, authenticated = true) => POST(new Request(base + "/api/mcp", {
      method: "POST",
      headers: {
        accept: "application/json, text/event-stream",
        "content-type": "application/json",
        ...(authenticated && { authorization: "Bearer " + rawKey }),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
    }));
    async function call(name: string, args: object) {
      const response = await rpc("tools/call", { name, arguments: args });
      expect(response.status).toBe(200);
      const message = await response.json();
      expect(message.id).toBe(id);
      expect(message.error).toBeUndefined();
      expect(message.result.isError).not.toBe(true);
      return JSON.parse(message.result.content[0].text);
    }

    expect((await rpc("tools/list", {}, false)).status).toBe(401);
    const init = await rpc("initialize", {
      protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" },
    });
    expect(init.status).toBe(200);
    expect((await init.json()).result.capabilities.tools).toBeDefined();
    const list = await (await rpc("tools/list", {})).json();
    const names = list.result.tools.map((tool: { name: string }) => tool.name);
    expect(names).toContain("articles_create");
    expect(names).not.toContain("articles_upload_image");
    expect(names).not.toContain("articles_create_term");

    const slug = randomUUID();
    const draft = await call("articles_create", {
      fields: { title: "HTTP integration", excerpt: "Summary", slug, contentMarkdown: "**Private** until approved." },
    });
    expect(draft.status).toBe("draft");
    expect(await findPublishedPostBySlug(slug)).toBeUndefined();
    const pending = await call("articles_submit", { postId: draft.postId, version: draft.version });
    expect(pending.state).toBe("pending");
    expect(await findPublishedPostBySlug(slug)).toBeUndefined();

    const review = await getPendingArticle(draft.postId);
    expect(review.version).toBe(pending.version);
    await reviewArticle(userId, draft.postId, review.version, "approve");
    const published = await findPublishedPostBySlug(slug);
    expect(published?.id).toBe(draft.postId);
    expect(published?.contentHtmlCache).toContain("<strong>Private</strong>");
    await apiKeyService.revokeKey(apiKey.id, userId);
    expect((await rpc("tools/call", { name: "articles_list", arguments: {} })).status).toBe(401);
  }, 20000);
});
