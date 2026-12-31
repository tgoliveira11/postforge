import Link from "@/components/admin/admin-link";
import { notFound, forbidden } from "next/navigation";
import { z } from "zod";
import { AdminBackLink } from "@/components/admin/admin-back-link";
import { AdminPageTitle } from "@/components/admin/admin-page-title";
import { requireAdminSession } from "@/modules/admin/authorization";
import { getReviewArticle, WorkflowError } from "@/modules/article-mcp/workflow";
import { renderMarkdownToHtml } from "@/modules/markdown/markdown-renderer";
import { adminKeyService, articleMcpEnabled } from "../access";
import { decideArticle, startReview } from "../actions";

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireAdminSession();
  if (!articleMcpEnabled() || !(await adminKeyService(user.id))?.isEnabled()) forbidden();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const article = await getReviewArticle(id).catch((error: unknown) => {
    if (error instanceof WorkflowError) notFound();
    throw error;
  });
  if (!article) notFound();
  const { post, category, tags, assets, keyId, scheduledAt, requestedAt, version, stale } = article;
  const unsubmitted = article.state === "draft" || article.state === "rejected";
  const overdue = !unsubmitted && scheduledAt && scheduledAt <= new Date();
  const html = await renderMarkdownToHtml(post.contentMarkdown);
  const metadata = {
    "Requested publication": (!unsubmitted && scheduledAt) ? scheduledAt.toISOString() : "Immediately after approval",
    "Submitted": unsubmitted ? "Not submitted" : requestedAt?.toISOString(),
    "Client key ID": keyId,
    "Slug": post.slug,
    "Excerpt": post.excerpt,
    "Category": category?.name,
    "Tags": tags.map((tag) => tag.name).join(", "),
    "Featured": post.featured,
    "Pinned": post.pinned,
    "Pin priority": post.pinnedPriority,
    "Public order": post.publicOrder,
    "Cover asset": post.coverAssetId,
    "SEO title": post.seoTitle,
    "SEO description": post.seoDescription,
    "Canonical URL": post.canonicalUrl,
    "Social title": post.ogTitle,
    "Social description": post.ogDescription,
    "Social asset": post.ogAssetId,
  };
  return (
    <div className="space-y-5 break-words">
      <AdminBackLink href="/admin/article-mcp" label="Review queue" />
      <AdminPageTitle title={post.title} description={unsubmitted ? "Check the saved draft. Starting review keeps it private until a separate approval." : "Review the submission and its publication settings."}
        actions={<Link className="underline" href={`/admin/posts/${id}/edit`}>Open draft in editor</Link>} />
      <dl className="grid gap-2 text-sm sm:grid-cols-[11rem_1fr]">
        {Object.entries(metadata).map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="font-semibold">{label}</dt><dd className="min-w-0">{String(value ?? "—")}</dd>
          </div>
        ))}
      </dl>
      {assets.length > 0 && (
        <section>
          <h2 className="font-semibold">Attachments</h2>
          <ul>{assets.map((asset) => (
            <li key={asset.id} className="my-2 text-sm">
              {asset.originalFilename} · {asset.id} · {asset.mimeType} · {asset.fileSizeBytes} bytes
              <p>Alt text {asset.altText ?? "—"} · Caption {asset.caption ?? "—"}</p>
            </li>
          ))}</ul>
        </section>
      )}
      <section>
        <h2 className="font-semibold">Preview</h2>
        <p className="text-sm">External resources are blocked. Inspect images in the editor before approval.</p>
        <iframe sandbox="" title="Isolated article preview" className="mt-2 h-96 w-full rounded border bg-white"
          srcDoc={`<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'"><body>${html}</body>`} />
        <details className="my-3">
          <summary>Markdown source</summary>
          <pre className="whitespace-pre-wrap break-words">{post.contentMarkdown}</pre>
        </details>
      </section>
      {unsubmitted ? (
        <form action={startReview}>
          <input type="hidden" name="id" value={post.id} />
          <input type="hidden" name="version" value={version} />
          {post.status === "draft" ? (
            <button className="rounded bg-[var(--primary)] px-4 py-2 text-white">Request human review</button>
          ) : <p role="alert">Only drafts can enter review.</p>}
        </form>
      ) : <>
      {(stale || overdue) && <p role="alert">The draft changed or the schedule expired. Reject this request, then reopen the saved draft for review.</p>}
      <form action={decideArticle} className="flex flex-wrap gap-4">
        <input type="hidden" name="id" value={post.id} />
        <input type="hidden" name="version" value={version} />
        <button name="decision" value="approve" disabled={Boolean(stale || overdue)}
          className="rounded bg-[var(--primary)] px-4 py-2 text-white disabled:opacity-50">
          {scheduledAt ? "Approve and schedule" : "Approve and publish now"}
        </button>
        <button name="decision" value="reject" className="rounded border px-4 py-2">Reject request</button>
      </form>
      </> }
    </div>
  );
}
