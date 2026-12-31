"use client";

import type { ReviewState } from "./article-review-link";
import { useActionState, useCallback, useEffect, useRef, useState } from "react";
import type { Asset } from "@/modules/assets/assets.types";
import type { AdminPostBundle } from "@/modules/posts/posts.types";
import type { Category } from "@/modules/categories/categories.types";
import type { Tag } from "@/modules/tags/tags.types";
import { AUTOSAVE_FAILED_MESSAGE } from "@/lib/action-errors";
import { type ActionResult, updatePostAction } from "@/modules/posts/admin-posts.actions";
import { getSaveButtonLabel } from "@/modules/posts/admin-posts.messages";
import { generateDatedSlugFromTitle, normalizeSlug } from "@/modules/posts/slug";
import { CompactPostAssetsPanel } from "@/components/admin/assets/compact-post-assets-panel";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { EditorStickyHeader } from "./editor-sticky-header";
import { EDITOR_EXCERPT_CLASS, POST_EDITOR_FORM_ID } from "./editor-constants";
import { MarkdownEditor } from "./markdown-editor";
import { PostEditorDangerZone } from "./post-editor-danger-zone";
import { PostPromotionCard } from "./post-promotion-card";
import { PostPublishingCard } from "./post-publishing-card";
import { PostSeoCard } from "./post-seo-card";
import { PostStatusCard } from "./post-status-card";
import { PostTaxonomyCard } from "./post-taxonomy-card";
import { formatAutosaveTime, useAutosavePost } from "./use-autosave-post";
import { notifyPostEditorDirty } from "@/modules/posts/post-editor-payload";
import { buildImageMarkdown } from "@/modules/assets/assets.utils";

const initialState: ActionResult = { ok: true };

export function PostEditorForm({
  review,
  bundle,
  categories,
  tags,
  assets,
  uploadMaxFileSizeBytes,
}: {
  review?: ReviewState;
  bundle: AdminPostBundle;
  categories: Category[];
  tags: Tag[];
  assets: Asset[];
  uploadMaxFileSizeBytes?: number;
}) {
  const { post, tagIds } = bundle;
  const boundAction = updatePostAction.bind(null, post.id);
  const [state, formAction, pending] = useActionState(boundAction, initialState);
  const [insertMarkdown, setInsertMarkdown] = useState<((markdown: string) => void) | null>(null);
  const [slug, setSlug] = useState(post.slug);
  const slugInputRef = useRef<HTMLInputElement>(null);
  const contentTextareaRef = useRef<HTMLTextAreaElement>(null);
  const slugTouchedRef = useRef(Boolean(post.slug.trim()));
  const [autosavePaused, setAutosavePaused] = useState(false);
  const registerInsert = useCallback((insert: (markdown: string) => void) => {
    setInsertMarkdown(() => insert);
  }, []);

  const autosave = useAutosavePost({
    postId: post.id,
    postStatus: post.status,
    formId: POST_EDITOR_FORM_ID,
    paused: pending || autosavePaused,
  });

  // The save actions revalidate this route. Keep input state across those
  // responses so an older server snapshot cannot replace edits in flight.
  const { syncBaseline } = autosave;

  useEffect(() => {
    if (state.ok && state.message && !state.error) {
      syncBaseline();
    }
  }, [state, syncBaseline]);

  useEffect(() => {
    slugTouchedRef.current = Boolean(post.slug.trim());
  }, [post.id, post.slug]);

  function handleTitleChange(event: React.ChangeEvent<HTMLInputElement>) {
    if (!slugTouchedRef.current && slugInputRef.current) {
      slugInputRef.current.value = generateDatedSlugFromTitle(event.target.value);
      setSlug(slugInputRef.current.value);
      notifyPostEditorDirty(POST_EDITOR_FORM_ID);
    }
  }

  function handleSlugChange(event: React.ChangeEvent<HTMLInputElement>) {
    setSlug(event.target.value);
    slugTouchedRef.current = event.target.value.trim().length > 0;
  }

  function handleSlugBlur(event: React.FocusEvent<HTMLInputElement>) {
    if (!event.target.value.trim()) {
      slugTouchedRef.current = false;
      const titleInput = event.currentTarget.form?.elements.namedItem("title");
      const titleValue =
        titleInput instanceof HTMLInputElement ? titleInput.value.trim() : "";
      if (titleValue) {
        event.target.value = generateDatedSlugFromTitle(titleValue);
        setSlug(event.target.value);
        notifyPostEditorDirty(POST_EDITOR_FORM_ID);
      }
    }
  }

  function pauseAutosave() {
    setAutosavePaused(true);
  }

  function resumeAutosave() {
    setAutosavePaused(false);
  }

  function handleInsertImageFromAssets() {
    if (!insertMarkdown) return;
    const firstAsset = assets[0];
    if (!firstAsset) return;
    insertMarkdown(buildImageMarkdown(firstAsset));
  }

  const saveLabel = getSaveButtonLabel(post.status);

  return (
    <div className="mx-auto max-w-7xl">
      <EditorStickyHeader
        review={review}
        post={post}
        pending={pending}
        saveLabel={saveLabel}
        publishLabel="Save and publish"
        lastMessage={state.ok ? state.message : undefined}
        autosaveStatus={autosave.status}
        autosaveMessage={autosave.message}
        autosaveError={autosave.error}
        autosaveLastSavedAt={autosave.lastSavedAt}
        onPauseAutosave={pauseAutosave}
        onResumeAutosave={resumeAutosave}
      />

      {state.error ? <AdminErrorState message={state.error} /> : null}
      {autosave.status === "error" && autosave.error ? (
        <div className="mt-4">
          <AdminErrorState title="Autosave failed" message={AUTOSAVE_FAILED_MESSAGE} />
        </div>
      ) : null}
      {state.message && !state.error ? (
        <p
          role="status"
          className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200"
        >
          {state.message}
        </p>
      ) : null}

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px] xl:items-start">
        <form id={POST_EDITOR_FORM_ID} action={formAction} className="flex flex-col space-y-5">
          <input type="hidden" name="createRevision" value="true" />

          <label className="block text-sm">
            <span className="mb-1 block text-base font-semibold">Title</span>
            <input
              key={post.id}
              name="title"
              defaultValue={post.title}
              onChange={handleTitleChange}
              required
              className="w-full rounded-md border border-[var(--border)] bg-[var(--input-bg)] px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
            />
          </label>

          <label className="block text-sm">
            <span className="mb-1 block font-medium">Slug</span>
            <input
              key={post.id}
              ref={slugInputRef}
              name="slug"
              defaultValue={post.slug}
              onChange={handleSlugChange}
              onBlur={handleSlugBlur}
              className="w-full rounded-md border border-[var(--border)] bg-[var(--input-bg)] px-3 py-2 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
            />
            <span className="mt-1 block text-xs text-[var(--muted)]">Public URL: /blog/{normalizeSlug(slug)}</span>
          </label>

          <label className="block text-sm">
            <span className="mb-1 block font-medium">Excerpt</span>
            <textarea
              name="excerpt"
              defaultValue={post.excerpt ?? ""}
              className={EDITOR_EXCERPT_CLASS}
              placeholder="Short summary for listings and SEO"
            />
          </label>

          <div className="flex min-h-0 flex-1 flex-col">
            <MarkdownEditor
              key={post.id}
              name="contentMarkdown"
              defaultValue={post.contentMarkdown}
              onRegisterInsert={registerInsert}
              textareaRef={contentTextareaRef}
              onInsertImage={assets.length > 0 ? handleInsertImageFromAssets : undefined}
            />
          </div>
        </form>

        <aside className="space-y-4">
          <PostStatusCard post={post} />

          <CompactPostAssetsPanel
            postId={post.id}
            assets={assets}
            coverAssetId={post.coverAssetId}
            ogAssetId={post.ogAssetId}
            onInsertMarkdown={insertMarkdown ?? undefined}
            uploadMaxFileSizeBytes={uploadMaxFileSizeBytes}
          />

          <PostTaxonomyCard
            formId={POST_EDITOR_FORM_ID}
            categories={categories}
            tags={tags}
            categoryId={post.categoryId}
            tagIds={tagIds}
          />
          <PostPromotionCard
            formId={POST_EDITOR_FORM_ID}
            featured={post.featured}
            pinned={post.pinned}
            pinnedPriority={post.pinnedPriority}
          />
          <PostSeoCard formId={POST_EDITOR_FORM_ID} post={post} slug={normalizeSlug(slug)} baseUrl={bundle.siteBaseUrl} />

          {!review && <PostPublishingCard postId={post.id} scheduledAt={post.scheduledAt} />}
          <PostEditorDangerZone postId={post.id} />
        </aside>
      </div>

      <p className="sr-only" aria-live="polite">
        {autosave.status === "saving"
          ? "Saving"
          : autosave.status === "unsaved"
            ? "Unsaved changes"
            : autosave.status === "error"
              ? "Autosave failed"
              : autosave.lastSavedAt
                ? `Saved at ${formatAutosaveTime(autosave.lastSavedAt)}`
                : "Saved"}
      </p>
    </div>
  );
}
