import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { users } from "@tgoliveira/secure-auth/drizzle/schema";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { expect, it, vi } from "vitest";
import { GET as original } from "@/app/api/assets/[...path]/route";
import { GET } from "@/app/api/media/v1/[width]/[...path]/route";
import { closeDb, db } from "@/db/get-db";
import { posts } from "@/modules/posts/posts.schema";
import { publishPost, unpublishPost, schedulePost } from "@/modules/posts/posts.service";
import { resetStorageProvider, setPostCoverAsset, uploadPostAsset } from "./assets.service";
import { variantKey } from "./derivatives";
import { requirePublicationImages, IMAGE_POLICY_ERROR } from "./publication-images";

const url = process.env.ARTICLE_MCP_TEST_DATABASE_URL;
it.skipIf(!url)("repairs missing files and checks visibility before conditional delivery", async () => {
  const connection = new URL(url!);
  if (!["127.0.0.1", "localhost"].includes(connection.hostname) || connection.search ||
    !/^\/[a-z0-9_]+_test$/.test(connection.pathname)) throw new Error("Disposable test database required");
  const dir = await mkdtemp(join(tmpdir(), "postforge-media-"));
  await closeDb();
  vi.stubEnv("DATABASE_URL", url);
  vi.stubEnv("UPLOAD_PROVIDER", "local");
  vi.stubEnv("UPLOAD_LOCAL_DIR", dir);
  resetStorageProvider();
  const userId = randomUUID(), id = randomUUID();
  try {
    await db.insert(users).values({ id: userId, role: "admin", email: id + "@example.test", authProvider: "credentials" });
    await db.insert(posts).values({ id, slug: id, title: id, contentMarkdown: "Example article", createdBy: userId, updatedBy: userId });
    const buffer = await sharp({ create: { width: 900, height: 450, channels: 3, background: "blue" } }).png().toBuffer();
    const asset = await uploadPostAsset({ postId: id, userId, buffer, mimeType: "image/png", originalFilename: "photo.png" });
    const path = asset.storageKey.split("/");
    const get = (tag = "", width = "768") => GET(new Request("https://example.test/", { headers: { "If-None-Match": tag } }),
      { params: Promise.resolve({ path, width }) });
    await setPostCoverAsset(id, asset.id, userId);
    expect((await get()).status).toBe(404);
    await schedulePost(id, userId, { scheduledAt: new Date(Date.now() + 3600000) });
    expect((await get()).status).toBe(404);
    await rm(join(dir, variantKey(asset, 768)));
    await publishPost(id, userId);
    expect((await get("", "123")).status).toBe(404);
    const response = await get();
    expect(response.headers.get("x-media-cache")).toBe("stored");
    expect(await sharp(Buffer.from(await response.arrayBuffer())).metadata()).toMatchObject({ format: "webp", width: 768 });
    const social = await get("", "social");
    expect(social.headers.get("content-type")).toBe("image/jpeg");
    expect(await sharp(Buffer.from(await social.arrayBuffer())).metadata()).toMatchObject({ format: "jpeg", width: 900 });
    const tag = response.headers.get("etag")!;
    const raw = () => original(new Request("https://example.test/", { headers: { "If-None-Match": tag } }),
      { params: Promise.resolve({ path }) });
    expect((await raw()).status).toBe(200);
    expect((await get(tag)).status).toBe(304);
    expect((await get()).headers.get("x-media-cache")).toBe("memory");
    await setPostCoverAsset(id, null, userId);
    expect((await get(tag)).status).toBe(404);
    expect((await raw()).status).toBe(404);
    await db.update(posts).set({
      contentHtmlCache: null,
      contentMarkdown: `![A legacy inline reference](${asset.publicUrl})`,
    }).where(eq(posts.id, id));
    expect((await raw()).status).toBe(200);
    expect((await get(tag)).status).toBe(304);
    await db.update(posts).set({ contentHtmlCache: `<span data-src="${asset.publicUrl}">Detached</span>` }).where(eq(posts.id, id));
    expect((await raw()).status).toBe(404);
    await db.update(posts).set({ contentHtmlCache: `<img src="${asset.publicUrl}">` }).where(eq(posts.id, id));
    expect((await raw()).status).toBe(200);
    await db.update(posts).set({ contentHtmlCache: null, contentMarkdown: "Detached" }).where(eq(posts.id, id));
    expect((await raw()).status).toBe(404);
    expect((await get(tag)).status).toBe(404);
    await setPostCoverAsset(id, asset.id, userId);
    await unpublishPost(id, userId);
    expect((await get(tag)).status).toBe(404);
    expect((await raw()).status).toBe(404);
    await rm(join(dir, asset.storageKey));
    await expect(publishPost(id, userId)).rejects.toThrow(IMAGE_POLICY_ERROR);
  } finally {
    await db.delete(posts).where(eq(posts.id, id));
    await db.delete(users).where(eq(users.id, userId));
    await closeDb();
    resetStorageProvider();
    vi.unstubAllEnvs();
    await rm(dir, { recursive: true, force: true });
  }
});

it("rejects unmanaged references by default and leaves unchanged references alone on live edits", async () => {
  const post = { id: randomUUID(), coverAssetId: null, ogAssetId: null,
    contentMarkdown: "![photo][id]\n\n[id]: https://example.org/p.png" };
  try {
    vi.stubEnv("REQUIRE_OPTIMIZED_IMAGES", undefined);
    await expect(requirePublicationImages(post, [])).rejects.toThrow(IMAGE_POLICY_ERROR);
    await expect(requirePublicationImages({ ...post, contentMarkdown: "Text\n\n" + post.contentMarkdown }, [], undefined, post)).resolves.toBeUndefined();
    await expect(requirePublicationImages({ ...post, contentMarkdown: "", ogAssetId: randomUUID() }, [])).rejects.toThrow(IMAGE_POLICY_ERROR);
    vi.stubEnv("REQUIRE_OPTIMIZED_IMAGES", "false");
    await expect(requirePublicationImages(post, [])).resolves.toBeUndefined();
  } finally { vi.unstubAllEnvs(); }
});
