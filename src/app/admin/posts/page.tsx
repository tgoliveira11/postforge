import { postReviewStates } from "@/app/admin/article-mcp/post-states";
import { requireAdminSession } from "@/modules/admin/authorization";
import { AdminEmptyState } from "@/components/admin/admin-empty-state";
import { AdminPageTitle } from "@/components/admin/admin-page-title";
import { CreateDraftButton } from "@/components/admin/posts/create-draft-button";
import { PostFilters } from "@/components/admin/posts/post-filters";
import { PostTable } from "@/components/admin/posts/post-table";
import {
  buildAdminPostsListFilters,
  hasActiveAdminPostFilters,
} from "@/modules/admin/admin-posts-filters";
import { createDraftAction } from "@/modules/posts/admin-posts.actions";
import { parseAdminPostsSortInput } from "@/modules/posts/admin-posts-sort";
import * as categoriesService from "@/modules/categories/categories.service";
import * as postsService from "@/modules/posts/posts.service";
import * as tagsService from "@/modules/tags/tags.service";

type PageProps = {
  searchParams: Promise<{
    status?: string;
    search?: string;
    categoryId?: string;
    tagId?: string;
    sort?: string;
    direction?: string;
  }>;
};

export default async function AdminPostsPage({ searchParams }: PageProps) {
  await requireAdminSession();
  const params = await searchParams;
  const sortState = parseAdminPostsSortInput(params);

  const listFilters = buildAdminPostsListFilters({
    status: params.status,
    search: params.search,
    categoryId: params.categoryId,
    tagId: params.tagId,
    limit: 100,
    ...(sortState.usesDefaultSort
      ? {}
      : { sort: sortState.sort, direction: sortState.direction }),
  });

  const filterParams = {
    status: listFilters.status,
    search: listFilters.search,
    categoryId: listFilters.categoryId,
    tagId: listFilters.tagId,
    ...(sortState.usesDefaultSort
      ? {}
      : { sort: sortState.sort, direction: sortState.direction }),
  };

  const hasActiveFilters = hasActiveAdminPostFilters(filterParams);

  const [{ posts, totalItems }, categories, tags] = await Promise.all([
    postsService.listAdminPostsWithTotal(listFilters),
    categoriesService.listCategories(),
    tagsService.listTags(),
  ]);

  const reviews = await postReviewStates(posts.map(post => post.id));
  const categoryNames = Object.fromEntries(categories.map((category) => [category.id, category.name]));

  return (
    <div>
      <AdminPageTitle
        title="Posts"
        description="Manage drafts, published content, and public listing order."
        actions={
          <form action={createDraftAction}>
            <CreateDraftButton className="rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-medium text-white">
              New Post
            </CreateDraftButton>
          </form>
        }
      />

      <PostFilters
        categories={categories}
        tags={tags}
        current={filterParams}
        totalItems={totalItems}
        hasActiveFilters={hasActiveFilters}
      />

      <div className="mb-4 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-3 text-sm text-[var(--muted)]">
        <p className="font-medium text-[var(--foreground)]">Manual public order</p>
        <p className="mt-1">
          Controls how posts appear on the home page and blog listing. Lower numbers appear first.
          Posts with the same public order are sorted by publish date, then last updated. Only published
          posts appear in public ordering. Pinned and featured posts still control home-page promotion
          separately. New posts start with public order 0 and appear near the top by default. Use Set or
          arrows to adjust order. Click column headers to sort this table; the default order is public
          order ascending, then newest first within each order value.
        </p>
      </div>

      {posts.length === 0 ? (
        <AdminEmptyState
          title="No posts found"
          description="Try different filters or create a new draft."
          action={
            <form action={createDraftAction}>
              <CreateDraftButton className="rounded-md bg-[var(--primary)] px-4 py-2 text-sm text-white">
                Create draft
              </CreateDraftButton>
            </form>
          }
        />
      ) : (
        <PostTable
          reviews={reviews}
          posts={posts}
          categoryNames={categoryNames}
          sortState={sortState}
          filterParams={filterParams}
        />
      )}
    </div>
  );
}
