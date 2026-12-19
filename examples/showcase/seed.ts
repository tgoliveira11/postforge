import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { users } from "@tgoliveira/secure-auth/drizzle/schema";
import { it, vi, expect } from "vitest";
import { db, closeDb } from "@/db/get-db";
import { withEmptyDemo } from "./database";
import articles from "./articles.json";
import edition from "./edition.json";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));

const base = "http://localhost:3000";
it("publishes the local edition through Publisher MCP", async () => {
  await withEmptyDemo(async (sql, url) => {
    const email = "publisher@example.invalid";
    const userId = randomUUID();
    const settings = {
      DATABASE_URL: url,
      APP_BASE_URL: base,
      NEXTAUTH_URL: base,
      NEXTAUTH_SECRET: randomUUID(),
      ADMIN_EMAIL: email,
      AUTH_API_KEYS_ENABLED: "true",
      ARTICLE_MCP_ENABLED: "true",
      ARTICLE_MCP_REQUIRE_APPROVAL: "true",
      UPLOAD_PROVIDER: "local",
      UPLOAD_LOCAL_DIR: "./storage/uploads",
      UPLOAD_PUBLIC_BASE_URL: "/api/assets",
      EMAIL_PROVIDER: "console",
    };
    for (const [key, value] of Object.entries(settings)) vi.stubEnv(key, value);
    try {
      const { secureAuth } = await import("@/lib/auth/secure-auth");
      const { apiKeyService } = await secureAuth.getServices();
      await db
        .insert(users)
        .values({
          id: userId,
          email,
          authProvider: "credentials",
          role: "admin",
          status: "active",
        });
      const { rawKey, apiKey } = await apiKeyService.createKey({
        name: "Local demo",
        createdBy: userId,
        scopes: [
          "articles:write",
          "articles:assets",
          "articles:taxonomy",
          "articles:publish",
        ],
        expiryDays: 1,
      });
      try {
        await publish(rawKey, userId);
      } finally {
        await apiKeyService.revokeKey(apiKey.id, userId);
      }
    } finally {
      try {
        await sql`update users set role='user' where id=${userId}`;
      } finally {
        await closeDb();
        vi.unstubAllEnvs();
      }
    }
  });
}, 90000);

async function publish(rawKey: string, userId: string) {
  const { POST } = await import("@/app/api/mcp/route");
  const { reviewArticle } = await import("@/modules/article-mcp/workflow");
  let id = 0;
  async function rpc(method: string, params: object) {
    const res = await POST(
      new Request(base + "/api/mcp", {
        method: "POST",
        headers: {
          accept: "application/json, text/event-stream",
          "content-type": "application/json",
          authorization: "Bearer " + rawKey,
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
      }),
    );
    expect(res.status).toBe(200);
    const msg = await res.json();
    if (msg.error) throw Error(msg.error.message);
    return msg.result;
  }
  await rpc("initialize", {
    protocolVersion: "2025-11-25",
    capabilities: {},
    clientInfo: { name: "showcase", version: "1" },
  });
  async function call(name: string, args: object) {
    const r = await rpc("tools/call", {
      name: "articles_" + name,
      arguments: args,
    });
    if (r.isError) throw Error(name + " " + r.content[0].text);
    return JSON.parse(r.content[0].text);
  }
  async function term(kind: string, name: string) {
    const found = await call("taxonomy", { kind, query: name });
    return (
      found[0] ??
      (await call("create_term", {
        kind,
        name,
        slug: name
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase(),
      }))
    ).id;
  }
  for (const [
    i,
    [slug, title, category, tag, excerpt, contentMarkdown],
  ] of articles.entries()) {
    const categoryId = await term("category", category),
      tagIds = [await term("tag", tag)];
    expect((await call("preview", { contentMarkdown })).html).toContain("<h2>");
    const { postId } = await call("create", {
      fields: {
        slug,
        title,
        categoryId,
        tagIds,
        excerpt,
        contentMarkdown,
        seoTitle: title,
        seoDescription: excerpt,
        ogTitle: title,
        ogDescription: excerpt,
        featured: i === 0,
        publicOrder: i + 1,
      },
    });
    const current = () => call("get", { postId });
    const image = edition.assets.find(
      (asset) => asset.original_filename === slug + ".webp",
    );
    if (!image) throw new Error("Missing cover for " + slug);
    const base64 = await readFile(
      "showcase/media/" + image.storage_key,
      "base64",
    );
    const { assetId } = await call("upload_image", {
      postId,
      version: (await current()).version,
      filename: image.original_filename,
      base64,
      altText: image.alt_text,
    });
    await call("update", {
      postId,
      version: (await current()).version,
      fields: { coverAssetId: assetId, ogAssetId: assetId },
    });
    const pending = await call("submit", {
      postId,
      version: (await current()).version,
    });
    expect(pending.state).toBe("pending");
    await reviewArticle(userId, postId, pending.version, "approve");
    expect((await current()).status).toBe("published");
  }
}
