import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { apiKeys, users } from "@tgoliveira/secure-auth/drizzle/schema";
import { closeDb, db } from "@/db/get-db";
import { mapActionError } from "@/lib/action-errors";
import { duplicatePost, publishPost, schedulePost } from "@/modules/posts/posts.service";
import * as policy from "./owner";
import { assets } from "@/modules/assets/assets.schema";
import { categories } from "@/modules/categories/categories.schema";
import { posts, postTags } from "@/modules/posts/posts.schema";
import { publishedPostFilter } from "@/modules/posts/posts.repository";
import { tags } from "@/modules/tags/tags.schema";
import {
  getReviewArticle, requestArticleReview, reviewStates, createArticle, getArticle, getPendingArticle, listArticleRevisions, listArticles,
  listPendingArticles, restoreArticleRevision, reviewArticle, submitArticle,
  updateArticle, withdrawArticle, withArticleDraft, WorkflowError,
} from "./workflow";

const testUrl = process.env.ARTICLE_MCP_TEST_DATABASE_URL;
describe.skipIf(!testUrl)("article MCP workflow on disposable PostgreSQL", () => {
  const owner = randomUUID();
  const other = randomUUID();
  const reviewer = randomUUID();
  const keyId = randomUUID();
  const tag = randomUUID();
  const category = randomUUID();
  const actor = { userId: owner, keyId, scopes: ["articles:write"] };
  const publisher = { ...actor, scopes: [...actor.scopes, "articles:publish"] };
  const draft = () => createArticle(actor, {
    title: "Example", excerpt: "Summary", contentMarkdown: "**Body**", slug: randomUUID(),
    categoryId: category, tagIds: [tag, tag], pinned: true, pinnedPriority: 10, publicOrder: 12,
  });
  let connected = false;

  beforeAll(async () => {
    const url = new URL(testUrl!);
    if (!["127.0.0.1", "localhost"].includes(url.hostname) || !/^\/[a-z0-9_]+_test$/.test(url.pathname)) {
      throw new Error("Use a disposable loopback database ending in _test.");
    }
    await closeDb();
    vi.stubEnv("DATABASE_URL", testUrl);
    vi.stubEnv("ADMIN_EMAIL", owner + "@example.test");
    vi.stubEnv("ARTICLE_MCP_REQUIRE_APPROVAL", undefined);
    connected = true;
    await db.insert(users).values([owner, other, reviewer].map(id => ({
      id, email: id + "@example.test", authProvider: "credentials", role: id === other ? "user" : "admin",
    })));
    await db.insert(apiKeys).values({ id: keyId, name: "test", keyHash: randomUUID(), keyPrefix: "test", createdBy: owner, scopes: publisher.scopes });
    await db.insert(tags).values({ id: tag, name: tag, slug: tag });
    await db.insert(categories).values({ id: category, name: category, slug: category });
  });

  afterAll(async () => {
    if (!connected) return;
    await db.delete(posts).where(inArray(posts.createdBy, [owner, reviewer]));
    await db.delete(tags).where(eq(tags.id, tag));
    await db.delete(categories).where(eq(categories.id, category));
    await db.delete(apiKeys).where(eq(apiKeys.id, keyId));
    await db.delete(users).where(inArray(users.id, [owner, other, reviewer]));
    await closeDb();
    vi.unstubAllEnvs();
  });

  it("lets a human queue the same draft once, never directly publish it", async () => {
    const article = await draft();
    const id = article.post.id;
    const start = (version = article.version) => requestArticleReview(reviewer, id, version);
    expect(await reviewStates([id])).toEqual([{ id, state: "draft" }]);
    await expect(getPendingArticle(id)).rejects.toThrow();
    await expect(requestArticleReview(other, id, article.version)).rejects.toThrow("administrator");
    await expect(start("old")).rejects.toThrow("changed");
    vi.stubEnv("ARTICLE_MCP_REQUIRE_APPROVAL", "false");
    try {
      const attempts = await Promise.allSettled([start(), start()]);
      expect(attempts.filter(result => result.status === "fulfilled")).toHaveLength(1);
    } finally { vi.stubEnv("ARTICLE_MCP_REQUIRE_APPROVAL", undefined); }
    const pending = await getPendingArticle(id);
    expect(pending.requestedAt).toBeInstanceOf(Date);
    expect(pending.submittedDigest).toBe(article.digest);
    expect(pending.post).toMatchObject({id, status:"draft"});
    await expect(start(pending.version)).rejects.toThrow();
    await expect(publishPost(id, reviewer)).rejects.toMatchObject({ cause: { code: "PF001" } });
    await expect(reviewArticle(reviewer,id,article.version,"approve")).rejects.toThrow("changed");
    await reviewArticle(reviewer,id,pending.version,"reject");
    const rejected = await getReviewArticle(id);
    expect(rejected.state).toBe("rejected");
    await start(rejected.version);
    const second = await getPendingArticle(id);
    await reviewArticle(reviewer,id,second.version,"approve");
    expect((await getArticle(actor,id)).post.status).toBe("published");
    expect(await reviewStates([id])).toEqual([]);
  });

  it("requires a live writing credential at human submission", async () => {
    const article = await draft();
    try {
      for (const patch of [{scopes:[]}, {revokedAt:new Date()}, {expiresAt:new Date(0)}]) {
        await db.update(apiKeys).set({scopes: publisher.scopes, revokedAt:null, expiresAt:null, ...patch}).where(eq(apiKeys.id,keyId));
        await expect(requestArticleReview(reviewer,article.post.id,article.version)).rejects.toThrow("authorized");
        expect((await getReviewArticle(article.post.id)).state).toBe("draft");
      }
    } finally {
      await db.update(apiKeys).set({scopes:publisher.scopes,revokedAt:null,expiresAt:null}).where(eq(apiKeys.id,keyId));
    }
  });

  it("isolates credentials, saves revisions and rejects stale writes", async () => {
    const initial = await draft();
    const id = initial.post.id;
    const stranger = { ...actor, keyId: randomUUID() };
    await expect(getArticle(stranger, id)).rejects.toThrow(WorkflowError);
    await expect(listArticles(stranger)).resolves.toEqual([]);
    expect((await listArticles(actor)).map(a => a.postId)).toContain(id);
    expect(initial.post.contentHtmlCache).toContain("<strong>Body</strong>");
    expect(initial.tagIds).toEqual([tag]);
    const [revision] = await listArticleRevisions(actor, id);
    const updated = await updateArticle(actor, id, initial.version, { pinned: false, title: "Changed" });
    expect(updated.post.pinnedPriority).toEqual(0);
    await expect(updateArticle(actor, id, initial.version, { title: "Stale" })).rejects.toThrow("changed");
    await expect(restoreArticleRevision(actor, id, updated.version, randomUUID())).rejects.toThrow("Revision");
    const restored = await restoreArticleRevision(actor, id, updated.version, revision.id);
    expect(restored.post).toMatchObject({ title: "Example", pinned: true, publicOrder: 12 });
    expect(restored.version).not.toBe(initial.version);
    await expect(updateArticle(actor, id, restored.version, { tagIds: [randomUUID()] })).rejects.toThrow("tag");
    await expect(updateArticle(actor, id, restored.version, { categoryId: randomUUID() })).rejects.toThrow("category");
    await expect(updateArticle(actor, id, restored.version, { coverAssetId: randomUUID() })).rejects.toThrow("asset");
    await expect(updateArticle(actor, id, restored.version, { canonicalUrl: "javascript:1" })).rejects.toThrow("URL");
    expect((await getArticle(actor, id)).version).toBe(restored.version);
  });

  it("requires a human by default, allows withdrawal and prevents double publication", async () => {
    const initial = await draft();
    const id = initial.postId;
    const pending = await submitArticle(publisher, id, initial.version);
    expect(pending.post.status).toBe("draft");
    expect((await listPendingArticles()).some(p => p.postId === id)).toBe(true);
    await expect(reviewArticle(other, id, pending.version, "approve")).rejects.toThrow("administrator");
    await expect(updateArticle(actor, id, pending.version, { title: "Oops" })).rejects.toThrow("unsubmitted");
    const back = await withdrawArticle(actor, id, pending.version);
    const submitted = await submitArticle(actor, id, back.version);
    await expect(reviewArticle(owner, id, pending.version, "approve")).rejects.toThrow("changed");
    const outcomes = await Promise.allSettled([
      reviewArticle(owner, id, submitted.version, "approve"),
      reviewArticle(owner, id, submitted.version, "approve"),
    ]);
    expect(outcomes.filter(r => r.status === "fulfilled")).toHaveLength(1);
    const result = await getArticle(actor, id);
    expect(result.post.status).toBe("published");
    expect(result.reviewedBy).toBe(owner);
    await expect(listArticleRevisions(actor, id)).rejects.toThrow("only available for drafts");
    await expect(updateArticle(actor, id, result.version, { title: "Too late" })).rejects.toThrow("unsubmitted");
  });

  it("invalidates review after tag, body or asset changes", async () => {
    const initial = await draft();
    const id = initial.postId;
    const [asset] = await withArticleDraft(actor, id, initial.version, tx => tx.insert(assets).values({
      storageProvider: "local", storageKey: randomUUID(), publicUrl: "/demo.png", originalFilename: "demo.png",
      safeFilename: "demo.png", mimeType: "image/png", fileSizeBytes: 123, postId: id, createdBy: owner,
    }).returning());
    let current = await getArticle(actor, id);
    current = await updateArticle(actor, id, current.version, { coverAssetId: asset.id, ogAssetId: asset.id });
    await expect(submitArticle(actor, id, current.version)).rejects.toThrow("Image optimization required");
    // This fixture intentionally uses an unavailable legacy file to exercise stale-review checks.
    vi.stubEnv("REQUIRE_OPTIMIZED_IMAGES", "false");
    for (const mutate of [
      () => db.update(assets).set({ caption: "changed" }).where(eq(assets.id, asset.id)),
      () => db.delete(postTags).where(eq(postTags.postId, id)),
      () => db.update(posts).set({ contentMarkdown: "changed" }).where(eq(posts.id, id)),
    ]) {
      await submitArticle(actor, id, current.version);
      await mutate();
      const stale = await getPendingArticle(id);
      expect(stale.stale).toBe(true);
      await expect(reviewArticle(owner, id, stale.version, "approve")).rejects.toThrow("out of date");
      await reviewArticle(owner, id, stale.version, "reject");
      current = await getArticle(actor, id);
      expect(current.state).toBe("rejected");
    }
    vi.stubEnv("REQUIRE_OPTIMIZED_IMAGES", undefined);
  });

  it("rechecks revocation, expiry, status, creator and scopes at write time", async () => {
    const initial = await draft();
    const save = () => updateArticle(actor, initial.postId, initial.version, { title: "Changed" });
    for (const value of [{ revokedAt: new Date() }, { expiresAt: new Date(0) }, { scopes: [] }, { createdBy: other }]) {
      await db.update(apiKeys).set(value).where(eq(apiKeys.id, keyId));
      await expect(save()).rejects.toThrow("authorized");
      await db.update(apiKeys).set({ revokedAt: null, expiresAt: null, scopes: publisher.scopes, createdBy: owner })
        .where(eq(apiKeys.id, keyId));
    }
    await db.update(users).set({ status: "suspended" }).where(eq(users.id, owner));
    await expect(save()).rejects.toThrow("authorized");
    await db.update(users).set({ status: "active" }).where(eq(users.id, owner));
    await expect(save()).resolves.toMatchObject({ post: { title: "Changed" } });
  });

  it("blocks stale or unauthorized approval but permits rejection", async () => {
    const initial = await draft();
    const id = initial.postId;
    const pending = await submitArticle(actor, id, initial.version);
    const approve = () => reviewArticle(reviewer, id, pending.version, "approve");
    const access = vi.spyOn(policy, "canAuthor").mockResolvedValueOnce(false);
    await expect(approve()).rejects.toThrow("authorized");
    access.mockRestore();
    for (const value of [{ role: "user" }, { status: "suspended" }]) {
      await db.update(users).set(value).where(eq(users.id, owner));
      await expect(approve()).rejects.toThrow("authorized");
      await db.update(users).set({ role: "admin", status: "active" }).where(eq(users.id, owner));
    }
    for (const value of [{ expiresAt: new Date(0) }, { scopes: [] }, { revokedAt: new Date() }]) {
      await db.update(apiKeys).set({ expiresAt: null, scopes: publisher.scopes, ...value }).where(eq(apiKeys.id, keyId));
      await expect(approve()).rejects.toThrow("authorized");
    }
    await reviewArticle(reviewer, id, pending.version, "reject");
    await db.update(apiKeys).set({ revokedAt: null }).where(eq(apiKeys.id, keyId));
    const rejected = await getArticle(actor, id);
    expect(rejected.post.status).toBe("draft");
    await expect(publishPost(id, reviewer)).rejects.toMatchObject({ cause: { code: "PF001" } });
  });

  it("guards native transitions and permits an independent human draft", async () => {
    const initial = await draft();
    const id = initial.postId;
    await expect(schedulePost(id, reviewer, { scheduledAt: new Date(Date.now() + 3600000) }))
      .rejects.toMatchObject({ cause: { code: "PF001" } });
    const pending = await submitArticle(actor, id, initial.version);
    const error = await publishPost(id, reviewer).catch((reason: unknown) => reason);
    expect(mapActionError(error)).toContain("Article MCP");
    const back = await withdrawArticle(actor, id, pending.version);
    await expect(db.update(posts).set({ status: "published", publishedAt: new Date() }).where(eq(posts.id, id)))
      .rejects.toMatchObject({ cause: { code: "PF001" } });
    const copy = await duplicatePost(id, reviewer);
    await expect(getArticle(actor, copy.id)).rejects.toThrow("not found");
    await expect(publishPost(copy.id, reviewer)).resolves.toMatchObject({ status: "published" });
    expect((await getArticle(actor, id)).version).toBe(back.version);
  });

  it("allows incomplete drafts but requires a description for publication", async () => {
    const draft = await createArticle(actor, {title: randomUUID(), contentMarkdown: "Body"});
    await expect(submitArticle(actor, draft.postId, draft.version)).rejects.toThrow("excerpt");
  });

  it("keeps scheduled submissions private until both approval and the requested time", async () => {
    const initial = await draft();
    const date = new Date(Date.now() + 3600000);
    const pending = await submitArticle(actor, initial.postId, initial.version, date);
    const visible = (time: Date) => db.select().from(posts).where(and(eq(posts.id, initial.postId), publishedPostFilter(time)));
    expect(await visible(date)).toHaveLength(0);
    await reviewArticle(owner, initial.postId, pending.version, "approve");
    expect(await visible(new Date(date.getTime() - 1))).toHaveLength(0);
    expect(await visible(date)).toHaveLength(1);
  });

  it("publishes only after explicit opt-out and scope, respecting visibility time", async () => {
    const initial = await draft();
    const id = initial.postId;
    await expect(submitArticle(actor, id, initial.version, new Date(0))).rejects.toThrow("future");
    const date = new Date(Date.now() + 3600000);
    vi.stubEnv("ARTICLE_MCP_REQUIRE_APPROVAL", "false");
    const pending = await submitArticle(actor, id, initial.version, date);
    expect(pending.state).toBe("pending");
    const back = await withdrawArticle(actor, id, pending.version);
    const approved = await submitArticle(publisher, id, back.version, date);
    expect(approved.state).toBe("approved");
    expect(approved.reviewedBy).toBeNull();
    const visible = (time: Date) => db.select().from(posts).where(and(eq(posts.id, id), publishedPostFilter(time)));
    expect(await visible(new Date())).toHaveLength(0);
    expect(await visible(date)).toHaveLength(1);
  });
});
