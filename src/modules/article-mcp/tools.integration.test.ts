import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { apiKeys, users } from "@tgoliveira/secure-auth/drizzle/schema";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { closeDb, db } from "@/db/get-db";
import { posts } from "@/modules/posts/posts.schema";
import { tags } from "@/modules/tags/tags.schema";
import { categories } from "@/modules/categories/categories.schema";
import { variantKey } from "@/modules/assets/derivatives";
import { getAssetById, resetStorageProvider } from "@/modules/assets/assets.service";
import { registerArticleTools } from "./tools";

const url = process.env.ARTICLE_MCP_TEST_DATABASE_URL;
describe.skipIf(!url)("MCP authoring tools with PostgreSQL", () => {
  it("authors, previews, edits and requests publication with isolated media and taxonomy", async () => {
    const connection = new URL(url!);
    if (!["127.0.0.1", "localhost"].includes(connection.hostname) || connection.search ||
      !/^\/[a-z0-9_]+_test$/.test(connection.pathname)) throw new Error("Disposable test database required");
    const dir = await mkdtemp(join(tmpdir(), "postforge-mcp-"));
    await closeDb();
    vi.stubEnv("DATABASE_URL", url);
    vi.stubEnv("UPLOAD_PROVIDER", "local");
    vi.stubEnv("UPLOAD_LOCAL_DIR", dir);
    vi.stubEnv("ARTICLE_MCP_REQUIRE_APPROVAL", "true");
    resetStorageProvider();
    const name = randomUUID();
    vi.stubEnv("ADMIN_EMAIL", name + "@example.test");
    const userId = randomUUID();
    const keyId = randomUUID();
    const scopes = ["articles:write", "articles:assets", "articles:taxonomy"];
    const server = new McpServer({name: "test", version: "1"});
    const client = new Client({name: "test", version: "1"});
    const [a,b] = InMemoryTransport.createLinkedPair();
    async function call(tool: string, args: Record<string, unknown>, fail = false) {
      const result = await client.callTool({name: "articles_" + tool, arguments: args});
      expect(Boolean(result.isError), tool).toBe(fail);
      const text = (result.content as {text: string}[])[0].text;
      expect(text).not.toContain("storageKey");
      return fail ? text : JSON.parse(text);
    }
    try {
      await db.insert(users).values({id: userId, role: "admin", email: name + "@example.test", authProvider: "credentials"});
      await db.insert(apiKeys).values({id: keyId, name, createdBy: userId, scopes, keyHash: name, keyPrefix: "test"});
      registerArticleTools(server, {keyId, userId, scopes});
      await server.connect(a);
      await client.connect(b);
      const prompt = await client.getPrompt({name: "write_article", arguments: {brief: "MCP", audience: "Editors"}});
      expect(prompt.messages[0].content).toMatchObject({type: "text", text: expect.stringContaining("Editors")});
      const { tools } = await client.listTools();
      expect(tools).toHaveLength(15);
      const guide = await readFile("docs/article-mcp.md", "utf8");
      for (const tool of tools) {
        const row = guide.split("\n").find(line => line.startsWith("| `" + tool.name + "` |"));
        for (const param of Object.keys(tool.inputSchema.properties ?? {})) {
          expect(row, tool.name).toContain("`" + param);
        }
      }
      const tag = await call("create_term", {kind: "tag", name});
      const category = await call("create_term", {kind: "category", name});
      await call("create_term", {kind: "tag", name}, true);
      expect((await call("taxonomy", {kind: "category", query: name}))[0].id).toEqual(category.id);
      const fields = {
        title: name, contentMarkdown: "## Test\n\n**Hello** <script>alert(1)</script>",
        excerpt: "Intro", tagIds: [tag.id], categoryId: category.id, featured: true, pinned: true,
        pinnedPriority: 4, publicOrder: 18, seoTitle: "SEO", seoDescription: "Description",
        ogTitle: "Social", ogDescription: "Social description", canonicalUrl: "https://example.org/article",
      };
      await call("create", {fields: {...fields, status: "published"}}, true);
      await call("create", {fields: {...fields, canonicalUrl: "javascript:alert(1)"}}, true);
      const draft = await call("create", {fields});
      expect(draft.fields).toMatchObject(fields);
      const postId = draft.postId;
      expect((await call("list", {}))[0].postId).toBe(postId);
      const preview = await call("preview", {contentMarkdown: fields.contentMarkdown});
      expect(preview.html).toContain("<strong>Hello</strong>");
      expect(preview.html).not.toContain("<script>");
      const ref = {postId, version: draft.version};
      const base64 = (await sharp({create: {width: 2, height: 2, channels: 3, background: "red"}}).png().toBuffer()).toString("base64");
      await call("upload_image", {...ref, filename: "unsafe.png", base64: Buffer.from("<svg/>").toString("base64")}, true);
      const large = (await sharp(randomBytes(1200 * 1200 * 3), {raw: { width: 1200, height: 1200, channels: 3 }}).png().toBuffer()).toString("base64");
      expect(large.length).toBeGreaterThan(4000000);
      const part = await call("upload_image", {...ref, filename: "split.png", firstPart: true, base64: large.slice(0, 4000000)});
      const finish = {...ref, filename: "split.png", uploadId: part.uploadId, base64: large.slice(4000000)};
      await call("upload_image", {...finish, uploadId: randomUUID()}, true);
      const split = await call("upload_image", finish);
      const cleared = await call("remove_image", {postId, version: split.version, assetId: split.assetId});
      ref.version = cleared.version;
      await call("upload_image", {...finish, version: ref.version}, true);
      const image = await call("upload_image", {...ref, filename: "cover.png", base64, altText: "Red"});
      const assetId = image.assetId;
      const derivative = join(dir, variantKey(await getAssetById(assetId), 480));
      expect((await sharp(await readFile(derivative)).metadata()).format).toBe("webp");
      await call("edit_image", {...ref, assetId, altText: "Stale"}, true);
      const edited = await call("edit_image", {postId, version: image.version, assetId, caption: "Caption"});
      const post = await call("update", {postId, version: edited.version, fields: {
        coverAssetId: assetId, ogAssetId: assetId, contentMarkdown: fields.contentMarkdown + "\n\n" + image.markdown,
        categoryId: null, tagIds: [],
      }});
      expect(post.fields).toMatchObject({coverAssetId: assetId, ogAssetId: assetId, categoryId: null, tagIds: []});
      expect((await call("preview", {contentMarkdown: post.fields.contentMarkdown})).html).toContain("<img");
      expect(post.assets[0].caption).toBe("Caption");
      await call("remove_image", {postId, version: post.version, assetId}, true);
      const revisions = await call("revisions", {postId});
      const restored = await call("restore", {postId, version: post.version, revisionId: revisions[1].id});
      await call("remove_image", {postId, version: restored.version, assetId});
      await expect(readFile(derivative)).rejects.toMatchObject({ code: "ENOENT" });
      const current = await call("get", {postId});
      expect(current.assets).toHaveLength(0);
      const copy = await call("duplicate", {postId, slug: randomUUID()});
      expect(copy.fields.title).toBe(name);
      const request = await call("submit", {postId, version: current.version, scheduledAt: new Date(Date.now()+60000).toISOString()});
      expect(request.state).toBe("pending");
      expect((await call("withdraw", {postId, version: request.version})).state).toBe("draft");
    } finally {
      await client.close();
      await server.close();
      await db.delete(posts).where(eq(posts.createdBy,userId));
      await db.delete(tags).where(eq(tags.name,name));
      await db.delete(categories).where(eq(categories.name,name));
      await db.delete(apiKeys).where(eq(apiKeys.id,keyId));
      await db.delete(users).where(eq(users.id,userId));
      await closeDb();
      resetStorageProvider();
      await rm(dir, {recursive: true, force: true});
      vi.unstubAllEnvs();
    }
  }, 20000);
});
