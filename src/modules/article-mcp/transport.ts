import "server-only";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { readRequestBody } from "@modelcontextprotocol/sdk/server/requestBody.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { sql } from "drizzle-orm";
import { db } from "@/db/client";
import { secureAuth } from "@/lib/auth/secure-auth";
import { canAuthor } from "./owner";
import { registerArticleTools } from "./tools";

export type ArticleActor = { keyId: string; userId: string; scopes: string[] };

function refuse(status: number) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (status === 401) headers.set("WWW-Authenticate", 'Bearer realm="article-mcp"');
  if (status === 429) headers.set("Retry-After", "60");
  return new Response(null, { status, headers });
}

// Share fixed windows across instances. Only the global bucket and authenticated
// key IDs can create rows, never untrusted prefixes, addresses or raw keys.
async function withinLimit(bucket: string, limit: number) {
  const rows = await db.execute(sql`
    INSERT INTO rate_limit_buckets (bucket_key, count, reset_at)
    VALUES (${"article-mcp:" + bucket}, 1, now() + interval '1 minute')
    ON CONFLICT (bucket_key) DO UPDATE SET
      count = CASE WHEN rate_limit_buckets.reset_at <= now()
        THEN 1 ELSE rate_limit_buckets.count + 1 END,
      reset_at = CASE WHEN rate_limit_buckets.reset_at <= now()
        THEN EXCLUDED.reset_at ELSE rate_limit_buckets.reset_at END
    WHERE rate_limit_buckets.count < ${limit} OR rate_limit_buckets.reset_at <= now()
    RETURNING count
  `);
  return rows.length === 1;
}

function trustedEndpoint(request: Request) {
  const base = new URL(process.env.APP_BASE_URL || process.env.NEXTAUTH_URL || "");
  const target = new URL(request.url);
  const host = request.headers.get("host") ?? target.host;
  const origin = request.headers.get("origin");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname);
  return (base.protocol === "https:" || (local && base.protocol === "http:"))
    && host.toLowerCase() === base.host && target.protocol === base.protocol
    && (origin === null || origin === base.origin)
    && !target.search && !request.headers.has("cookie");
}

async function serve(request: Request, actor: ArticleActor, token: string) {
  const started = performance.now();
  const body = await readRequestBody(request, 4 * 1024 * 1024);
  if (body.tooLarge) return refuse(413);
  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(body.text);
  } catch {
    return refuse(400);
  }
  // One message per request keeps the quota meaningful and avoids batching writes.
  if (!parsedBody || typeof parsedBody !== "object" || Array.isArray(parsedBody)) return refuse(400);

  // Revalidate slow uploads after reading to catch revoked keys and changed owners.
  if (performance.now() - started >= 1000) {
    const current = await authenticate(token, false);
    if (current instanceof Response) return current;
    if (current.keyId !== actor.keyId || current.userId !== actor.userId) return refuse(403);
    actor = current;
  }

  const server = new McpServer({ name: "postforge-articles", version: "1.0.0" });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  try {
    registerArticleTools(server, actor);
    await server.connect(transport);
    // Never expose credentials or forwarded headers in the SDK's request metadata.
    const headers = new Headers();
    for (const name of ["accept", "content-type", "mcp-protocol-version"]) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    const clean = new Request(request.url, { method: "POST", headers, signal: request.signal });
    const response = await transport.handleRequest(clean, { parsedBody });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } finally {
    await server.close();
  }
}

async function authenticate(token: string, countRequest: boolean): Promise<ArticleActor | Response> {
  const { apiKeyService, repos } = await secureAuth.getServices();
  if (!apiKeyService.isEnabled()) return refuse(404);
  const key = await apiKeyService.validateKey(token);
  if (!key) return refuse(401);
  if (!key.createdBy || !key.scopes.includes("articles:write")) return refuse(403);
  if (countRequest && !(await withinLimit(key.keyId, 60))) return refuse(429);
  const owner = await repos.userRepository.findById(key.createdBy);
  if (owner?.status !== "active" || owner.role !== "admin" || !(await canAuthor(owner))) return refuse(403);
  return { keyId: key.keyId, userId: owner.id, scopes: key.scopes };
}

export async function handleArticleMcp(request: Request): Promise<Response> {
  if (process.env.ARTICLE_MCP_ENABLED !== "true" || process.env.AUTH_API_KEYS_ENABLED !== "true") {
    return refuse(404);
  }
  try {
    if (!trustedEndpoint(request)) return refuse(403);
    const token = /^Bearer (sa_[A-Za-z0-9_-]{32})$/i.exec(request.headers.get("authorization") ?? "")?.[1];
    if (!token) return refuse(401);
    if (!(await withinLimit("all", 300))) return refuse(429);
    const actor = await authenticate(token, true);
    if (actor instanceof Response) return actor;
    return await serve(request, actor, token);
  } catch {
    // Fail closed on auth, storage or transport failures without returning internals.
    return refuse(503);
  }
}
