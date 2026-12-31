import { catalogTransaction } from "@/modules/public/catalog-writer";
import "server-only";
import { IMAGE_POLICY_ERROR, requirePublicationImages } from "@/modules/assets/publication-images";
import { createHash, randomUUID } from "node:crypto";
import { apiKeys, users } from "@tgoliveira/secure-auth/drizzle/schema";
import { and, asc, desc, eq, gt, inArray, lte, ne, type SQL } from "drizzle-orm";
import { db } from "@/db/get-db";
import { assets } from "@/modules/assets/assets.schema";
import { categories } from "@/modules/categories/categories.schema";
import { renderMarkdownToHtml } from "@/modules/markdown/markdown-renderer";
import { posts, postRevisions, postTags } from "@/modules/posts/posts.schema";
import { assertPublishablePost, publicOrderSchema, updatePostSchema } from "@/modules/posts/posts.validation";
import { calculateReadingTimeMinutes } from "@/modules/posts/reading-time";
import { slugFromTitle } from "@/modules/posts/slug";
import { tags } from "@/modules/tags/tags.schema";
import { canAuthor } from "./owner";
import { articleImageParts as parts, articleMcpReviews as reviews } from "./schema";

export type Actor = { keyId: string; userId: string; scopes: string[] };
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Post = typeof posts.$inferSelect;
type Review = typeof reviews.$inferSelect;
export class WorkflowError extends Error {}

const draftSchema = updatePostSchema.extend({
  publicOrder: publicOrderSchema.shape.publicOrder.nullable().optional(),
}).strict();
type Draft = ReturnType<typeof draftSchema.parse>;

function ownership(actor: Actor) {
  return and(eq(reviews.keyId, actor.keyId), eq(posts.createdBy, actor.userId));
}

async function load(tx: Tx, postId: string, actor?: Actor, lock?: "write", includeDraft = false) {
  const query = tx.select({ post: posts, review: reviews }).from(reviews)
    .innerJoin(posts, eq(posts.id, reviews.postId))
    .where(and(eq(reviews.postId, postId), actor ? ownership(actor) : includeDraft ? inArray(reviews.state, ["pending", "draft", "rejected"]) : eq(reviews.state, "pending")));
  // FOR UPDATE prevents new tag and asset FK references while checking approval.
  const [row] = await (lock ? query.for("update") : query);
  if (!row) throw new WorkflowError("Article not found.");
  const { post, review } = row;
  const tagQuery = tx.select({ id: tags.id, name: tags.name, slug: tags.slug }).from(postTags)
    .innerJoin(tags, eq(tags.id, postTags.tagId)).where(eq(postTags.postId, postId)).orderBy(asc(tags.id));
  const categoryQuery = tx.select({ id: categories.id, name: categories.name, slug: categories.slug })
    .from(categories).where(eq(categories.id, post.categoryId ?? ""));
  const assetQuery = tx.select().from(assets).where(eq(assets.postId, postId)).orderBy(asc(assets.id));
  const linkedTags = await (lock === "write" ? tagQuery.for("share") : tagQuery);
  const [category] = post.categoryId ? await (lock === "write" ? categoryQuery.for("share") : categoryQuery) : [];
  const media = await (lock === "write" ? assetQuery.for("share") : assetQuery);
  const digest = createHash("sha256").update(JSON.stringify([post, linkedTags, category, media])).digest("hex");
  const version = createHash("sha256").update(JSON.stringify([review, digest])).digest("hex");
  const stale = review.state === "pending" && (post.status !== "draft" || digest !== review.submittedDigest);
  return {
    post, category: category ?? null, tags: linkedTags, tagIds: linkedTags.map(t => t.id), assets: media,
    version, stale, digest, ...review,
  };
}

export type Snapshot = Awaited<ReturnType<typeof load>>;

export function getArticle(actor: Actor, postId: string) {
  return db.transaction(tx => load(tx, postId, actor), { isolationLevel: "repeatable read" });
}

export function getPendingArticle(postId: string) {
  return db.transaction(tx => load(tx, postId), { isolationLevel: "repeatable read" });
}

// Admin-only inspection. The decision path still requires a pending submission.
export function getReviewArticle(postId: string) {
  return db.transaction(tx => load(tx, postId, undefined, undefined, true), { isolationLevel: "repeatable read" });
}

export async function reviewStates(ids: string[]) {
  if (!ids.length) return [];
  return db.select({ id: reviews.postId, state: reviews.state }).from(reviews)
    .where(and(inArray(reviews.postId, ids), ne(reviews.state, "approved")));
}

function list(where: SQL | undefined, limit: number, offset: number, actor?: Actor) {
  return db.transaction(async tx => {
    const rows = await tx.select({ id: posts.id }).from(reviews)
      .innerJoin(posts, eq(posts.id, reviews.postId)).where(where)
      .orderBy(actor ? desc(posts.updatedAt) : asc(reviews.requestedAt), asc(posts.id))
      .limit(Math.min(limit, 50)).offset(offset);
    const result: Snapshot[] = [];
    for (const row of rows) result.push(await load(tx, row.id, actor));
    return result;
  }, { isolationLevel: "repeatable read" });
}

export function listPendingArticles(limit = 25, offset = 0) {
  return list(eq(reviews.state, "pending"), limit, offset);
}

export function listArticles(actor: Actor, limit = 25, offset = 0) {
  return list(ownership(actor), limit, offset, actor);
}

function checkVersion(article: Snapshot, version: string) {
  if (article.version !== version) throw new WorkflowError("Article changed. Refresh before retrying.");
}

function editable(article: Snapshot, version: string) {
  checkVersion(article, version);
  if (article.post.status !== "draft" || !["draft", "rejected"].includes(article.state)) {
    throw new WorkflowError("Only unsubmitted drafts can be edited.");
  }
}

async function changeReview(tx: Tx, postId: string, values: Partial<Review>) {
  await tx.update(reviews).set({ ...values, revision: randomUUID() }).where(eq(reviews.postId, postId));
}

const reset = {
  state: "draft", requestedAt: null, scheduledAt: null, submittedDigest: null, reviewedAt: null, reviewedBy: null,
} as const;

function checkAssets(post: Pick<Post, "coverAssetId" | "ogAssetId">, media: Snapshot["assets"]) {
  for (const id of [post.coverAssetId, post.ogAssetId]) {
    if (id && !media.some(asset => asset.id === id)) throw new WorkflowError("Invalid article asset.");
  }
}

async function revision(tx: Tx, article: Snapshot, userId: string, type: "manual_save" | "publish" | "scheduled_publish") {
  const { title, slug, contentMarkdown, excerpt, id } = article.post;
  const fields = updatePostSchema.parse(article.post);
  await tx.insert(postRevisions).values({
    postId: id, title, slug, contentMarkdown, excerpt, createdBy: userId, revisionType: type,
    metadataSnapshot: { ...fields, publicOrder: article.post.publicOrder, tagIds: article.tagIds },
  });
}

async function edit(tx: Tx, actor: Actor, input: Draft, existing?: Snapshot) {
  const parsed = draftSchema.parse(input);
  const { tagIds, publicOrder, createRevision, ...fields } = parsed;
  if (fields.canonicalUrl && !/^https?:\/\//i.test(fields.canonicalUrl)) {
    throw new WorkflowError("Use an HTTP or HTTPS canonical URL.");
  }
  if (fields.pinned === false) fields.pinnedPriority = 0;
  checkAssets({ coverAssetId: fields.coverAssetId ?? null, ogAssetId: fields.ogAssetId ?? null }, existing?.assets ?? []);
  if (fields.categoryId) {
    const [category] = await tx.select({ id: categories.id }).from(categories)
      .where(eq(categories.id, fields.categoryId)).for("key share");
    if (!category) throw new WorkflowError("Unknown category.");
  }
  const values = {
    ...fields, updatedBy: actor.userId, updatedAt: new Date(),
    ...(publicOrder !== undefined && { publicOrder: publicOrder ?? 0 }),
    ...(fields.contentMarkdown !== undefined && {
      contentHtmlCache: await renderMarkdownToHtml(fields.contentMarkdown),
      readingTimeMinutes: calculateReadingTimeMinutes(fields.contentMarkdown),
    }),
  };
  let postId: string;
  if (existing) {
    postId = existing.post.id;
    await tx.update(posts).set(values).where(eq(posts.id, postId));
    await changeReview(tx, postId, reset);
  } else {
    const [row] = await tx.insert(posts).values({
      publicOrder: 0, ...values, createdBy: actor.userId,
      slug: fields.slug ?? slugFromTitle(fields.title ?? "Untitled"),
    }).returning({ id: posts.id });
    postId = row.id;
    await tx.insert(reviews).values({ postId, keyId: actor.keyId });
  }
  if (tagIds) {
    const ids = [...new Set(tagIds)];
    await tx.delete(postTags).where(eq(postTags.postId, postId));
    if (ids.length) {
      const found = await tx.select({ id: tags.id }).from(tags).where(inArray(tags.id, ids)).for("key share");
      if (found.length !== ids.length) throw new WorkflowError("Unknown tag.");
      await tx.insert(postTags).values(ids.map(tagId => ({ postId, tagId })));
    }
  }
  const saved = await load(tx, postId, actor);
  if (createRevision !== false) await revision(tx, saved, actor.userId, "manual_save");
  return saved;
}

// Always lock the credential and owner before locking any post. Concurrent
// revocations, scope changes and suspensions serialize with every machine
// write and the final human approval.
async function lockAuthority(tx: Tx, actor: Actor) {
  const [key] = await tx.select({
    id: users.id, email: users.email, role: users.role,
    scopes: apiKeys.scopes, expiresAt: apiKeys.expiresAt, revokedAt: apiKeys.revokedAt,
  })
    .from(apiKeys).innerJoin(users, eq(users.id, apiKeys.createdBy))
    .where(and(eq(apiKeys.id, actor.keyId), eq(users.id, actor.userId),
      eq(users.role, "admin"), eq(users.status, "active"))).for("share");
  if (!key || key.revokedAt || (key.expiresAt && key.expiresAt.getTime() <= Date.now())
    || !actor.scopes.includes("articles:write") || actor.scopes.some(scope => !key.scopes.includes(scope))
    || !(await canAuthor(key))) {
    throw new WorkflowError("Key no longer authorized.");
  }
}

export function writeAsActor<T>(actor: Actor, callback: (tx: Tx) => Promise<T>) {
  return catalogTransaction(async tx => {
    await lockAuthority(tx, actor);
    return callback(tx);
  });
}

export function createArticle(actor: Actor, input: Draft) {
  return writeAsActor(actor, tx => edit(tx, actor, input));
}

export function updateArticle(actor: Actor, postId: string, version: string, input: Draft) {
  return writeAsActor(actor, async tx => {
    const existing = await load(tx, postId, actor, "write");
    editable(existing, version);
    return edit(tx, actor, input, existing);
  });
}

export function stageImage(actor: Actor, postId: string, version: string, filename: string, data: string) {
  return writeAsActor(actor, async tx => {
    editable(await load(tx, postId, actor, "write"), version);
    const uploadId = randomUUID();
    const expiresAt = new Date(Date.now() + 15 * 60_000);
    await tx.delete(parts).where(lte(parts.expiresAt, new Date()));
    const fragment = { postId, version, uploadId, filename, data, expiresAt };
    await tx.insert(parts).values({ keyId: actor.keyId, ...fragment })
      .onConflictDoUpdate({ target: parts.keyId, set: fragment });
    return { postId, version, uploadId, expiresAt };
  });
}

export async function consumeImage(tx: Tx, actor: Actor, postId: string, version: string, filename: string, uploadId: string) {
  const [part] = await tx.delete(parts).where(and(
    eq(parts.keyId, actor.keyId), eq(parts.postId, postId), eq(parts.version, version),
    eq(parts.filename, filename), eq(parts.uploadId, uploadId), gt(parts.expiresAt, new Date()),
  )).returning({ data: parts.data });
  if (!part) throw new WorkflowError("Upload expired or changed. Restart the upload.");
  return part.data;
}

export function withArticleDraft<T>(actor: Actor, postId: string, version: string, callback: (tx: Tx, article: Snapshot) => Promise<T>) {
  return writeAsActor(actor, async tx => {
    const article = await load(tx, postId, actor, "write");
    editable(article, version);
    await changeReview(tx, postId, reset);
    return callback(tx, article);
  });
}

export function listArticleRevisions(actor: Actor, postId: string, limit = 25, offset = 0) {
  return db.transaction(async tx => {
    const article = await load(tx, postId, actor);
    if (article.post.status !== "draft" || article.state === "approved") {
      throw new WorkflowError("Revision history is only available for drafts.");
    }
    return tx.select().from(postRevisions).where(eq(postRevisions.postId, postId))
      .orderBy(desc(postRevisions.createdAt), desc(postRevisions.id)).limit(Math.min(limit, 50)).offset(offset);
  }, { isolationLevel: "repeatable read" });
}

export function restoreArticleRevision(actor: Actor, postId: string, version: string, revisionId: string) {
  return writeAsActor(actor, async tx => {
    const existing = await load(tx, postId, actor, "write");
    editable(existing, version);
    const [saved] = await tx.select().from(postRevisions)
      .where(and(eq(postRevisions.postId, postId), eq(postRevisions.id, revisionId)));
    if (!saved) throw new WorkflowError("Revision not found.");
    const { title, slug, excerpt, contentMarkdown } = saved;
    const metadata = draftSchema.strip().parse(saved.metadataSnapshot ?? {});
    return edit(tx, actor, { ...metadata, title, slug, excerpt, contentMarkdown, createRevision: true }, existing);
  });
}

function publishable(article: Snapshot, date?: Date | null) {
  if (article.post.status !== "draft" || article.stale) throw new WorkflowError("Request is out of date.");
  if (date && !(date.getTime() > Date.now())) throw new WorkflowError("Choose a future publication date.");
  if (!article.post.excerpt?.trim() && !article.post.seoDescription?.trim()) {
    throw new WorkflowError("Add an excerpt or SEO description before submitting.");
  }
  checkAssets(article.post, article.assets);
  try {
    assertPublishablePost(article.post);
  } catch {
    throw new WorkflowError("A title, valid slug and Markdown content are required.");
  }
}

async function approve(tx: Tx, article: Snapshot, reviewer: string | null) {
  publishable(article, article.scheduledAt);
  const { post, scheduledAt } = article;
  const contentHtmlCache = await renderMarkdownToHtml(post.contentMarkdown);
  await requirePublicationImages(post, article.assets, contentHtmlCache).catch(() => {
    throw new WorkflowError(IMAGE_POLICY_ERROR);
  });
  if (scheduledAt && scheduledAt.getTime() <= Date.now()) throw new WorkflowError("Choose a future publication date.");
  const now = new Date();
  const userId = reviewer ?? post.createdBy;
  // The database rejects native publish or schedule transitions before approval.
  await changeReview(tx, post.id, { state: "approved", reviewedBy: reviewer, reviewedAt: now });
  await tx.update(posts).set({
    status: "published", publishedAt: scheduledAt ?? now, scheduledAt, updatedBy: userId,
    updatedAt: now, contentHtmlCache, readingTimeMinutes: calculateReadingTimeMinutes(post.contentMarkdown),
  }).where(eq(posts.id, post.id));
  await revision(tx, article, userId, scheduledAt ? "scheduled_publish" : "publish");
}

async function stageReview(tx: Tx, article: Snapshot, scheduledAt?: Date, direct = false) {
  if (!direct) await requirePublicationImages(article.post, article.assets).catch(() => {
    throw new WorkflowError(IMAGE_POLICY_ERROR);
  });
  await changeReview(tx, article.post.id, {
    ...reset, state: "pending", requestedAt: new Date(), scheduledAt: scheduledAt ?? null,
    submittedDigest: article.digest,
  });
}

export function submitArticle(actor: Actor, postId: string, version: string, scheduledAt?: Date) {
  return writeAsActor(actor, async tx => {
    const article = await load(tx, postId, actor, "write");
    editable(article, version);
    publishable(article, scheduledAt);
    const direct = process.env.ARTICLE_MCP_REQUIRE_APPROVAL === "false" && actor.scopes.includes("articles:publish");
    await stageReview(tx, article, scheduledAt, direct);
    if (direct) {
      await approve(tx, await load(tx, postId, actor), null);
    }
    return load(tx, postId, actor);
  });
}

export function withdrawArticle(actor: Actor, postId: string, version: string) {
  return writeAsActor(actor, async tx => {
    const article = await load(tx, postId, actor, "write");
    checkVersion(article, version);
    if (article.state !== "pending" || article.post.status !== "draft") throw new WorkflowError("No pending draft.");
    await changeReview(tx, postId, reset);
    return load(tx, postId, actor);
  });
}

async function requireReviewer(tx: Tx, adminId: string) {
  const [admin] = await tx.select({ id: users.id }).from(users)
    .where(and(eq(users.id, adminId), eq(users.role, "admin"), eq(users.status, "active"))).for("share");
  if (!admin) throw new WorkflowError("Active administrator required.");
}

// A human may enqueue a saved draft, never exercise its key's direct-publish policy.
export function requestArticleReview(adminId: string, postId: string, version: string) {
  return catalogTransaction(async tx => {
    await requireReviewer(tx, adminId);
    const [owner] = await tx.select({ userId: posts.createdBy, keyId: reviews.keyId })
      .from(reviews).innerJoin(posts, eq(posts.id, reviews.postId))
      .where(and(eq(reviews.postId, postId), inArray(reviews.state, ["draft", "rejected"])));
    if (!owner) throw new WorkflowError("No unsubmitted draft.");
    const actor = { ...owner, scopes: ["articles:write"] };
    await lockAuthority(tx, actor);
    const article = await load(tx, postId, actor, "write");
    editable(article, version);
    publishable(article);
    await stageReview(tx, article);
  });
}

export function reviewArticle(adminId: string, postId: string, version: string, decision: "approve" | "reject") {
  return catalogTransaction(async tx => {
    await requireReviewer(tx, adminId);
    // Read only the IDs before locking. The version recheck below binds the
    // decision to the complete reviewed snapshot, including these identities.
    const [owner] = await tx.select({ userId: posts.createdBy, keyId: reviews.keyId })
      .from(reviews).innerJoin(posts, eq(posts.id, reviews.postId))
      .where(and(eq(reviews.postId, postId), eq(reviews.state, "pending")));
    if (!owner) throw new WorkflowError("Request not found.");
    if (decision === "approve") await lockAuthority(tx, { ...owner, scopes: ["articles:write"] });
    const article = await load(tx, postId, undefined, "write");
    if (article.keyId !== owner.keyId || article.post.createdBy !== owner.userId) {
      throw new WorkflowError("Request owner changed.");
    }
    checkVersion(article, version);
    if (decision === "approve") await approve(tx, article, adminId);
    else if (decision === "reject") await changeReview(tx, postId, {
      state: "rejected", reviewedAt: new Date(), reviewedBy: adminId,
    });
    else throw new WorkflowError("Invalid review decision.");
  });
}
