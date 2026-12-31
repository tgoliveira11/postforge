import Link from "@/components/admin/admin-link";
import { AdminPageTitle } from "@/components/admin/admin-page-title";
import { requireAdminSession } from "@/modules/admin/authorization";
import { listPendingArticles } from "@/modules/article-mcp/workflow";
import { adminKeyService, articleMcpEnabled } from "./access";
import { KeyPanel } from "./key-panel";

type Props = { searchParams: Promise<{ page?: string; decision?: string }> };

export default async function ArticleMcpPage({ searchParams }: Props) {
  const { user } = await requireAdminSession();
  const service = await adminKeyService(user.id);
  if (!service) return <p>An active Secure Auth admin role is required to manage the article MCP.</p>;
  const hostedShowcase = process.env.POSTFORGE_SHOWCASE_DEPLOYMENT === "1";
  const enabled = articleMcpEnabled() && service.isEnabled();
  const { page, decision } = await searchParams;
  const current = page && /^[1-9]\d{0,4}$/.test(page) ? Number(page) : 1;
  const limit = 15;
  const [pending, keys] = await Promise.all([
    enabled ? listPendingArticles(limit + 1, (current - 1) * limit) : [],
    service.listKeys(),
  ]);
  return (
    <div className="space-y-6">
      <AdminPageTitle title="Article MCP" description="Review machine-authored articles and manage client access." />
      <Link className="underline" href="/mcp/postforge-publisher">Publisher setup and tool reference</Link>
      {!enabled ? (
        <p>Article MCP is disabled. Enable ARTICLE_MCP_ENABLED and AUTH_API_KEYS_ENABLED to accept submissions.</p>
      ) : (
        <section className="space-y-3">
          {decision === "requestFailed" && <p role="alert">Review could not start. Reopen the saved draft in Posts and check its content, attachments and client key permissions.</p>}
          {decision === "images" && <p role="alert">Image optimization failed. Verify the attachments and private storage before approving again.</p>}
          {decision === "conflict" && <p role="alert">Decision not saved. Review the latest draft, schedule and permissions before trying again.</p>}
          <h2 className="text-lg font-semibold">Pending review</h2>
          <p className="text-sm text-[var(--muted)]">
            {process.env.ARTICLE_MCP_REQUIRE_APPROVAL === "false"
              ? "Clients with articles:publish can publish directly. All other requests require approval."
              : "All publication requests require administrator approval."}
          </p>
          {pending.length === 0 && <p>No pending requests on this page. Open an MCP draft in Posts to request review.</p>}
          <ul className="divide-y divide-[var(--border)]">
            {pending.slice(0, limit).map(({ post, scheduledAt, stale }) => (
              <li key={post.id} className="py-3">
                <Link className="font-medium break-words underline" href={`/admin/article-mcp/${post.id}`}>{post.title}</Link>
                <p className="text-sm">{scheduledAt?.toISOString() ?? "Publish on approval"}{stale && " · Draft changed"}</p>
              </li>
            ))}
          </ul>
          <div className="flex gap-4">
            {current > 1 && <Link href={`?page=${current - 1}`}>Previous page</Link>}
            {pending.length > limit && <Link href={`?page=${current + 1}`}>Next page</Link>}
          </div>
        </section>
      )}
      <KeyPanel
        enabled={enabled}
        hostedShowcase={hostedShowcase}
        keys={keys
        .filter((key) => !key.revokedAt && key.scopes.includes("articles:write"))
        .map(({ id, name, expiresAt, lastUsedAt, scopes }) => ({
          id, name, scopes, expires: expiresAt?.toISOString() ?? "never", lastUsed: lastUsedAt?.toISOString() ?? "never",
        }))} />
    </div>
  );
}
