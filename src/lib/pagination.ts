export type PaginatedResult<T> = {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
};

export function normalizePage(page: number | string | string[] | undefined): number {
  const value = Array.isArray(page) ? page[0] : page;
  const parsed = typeof value === "string" ? Number(value) : value ?? 1;
  if (!Number.isFinite(parsed) || parsed < 1) {
    return 1;
  }
  return Math.floor(parsed);
}

export function buildPaginatedResult<T>(
  items: T[],
  options: { page: number; pageSize: number; totalItems: number }
): PaginatedResult<T> {
  const totalPages = Math.max(1, Math.ceil(options.totalItems / options.pageSize));
  const page = Math.min(Math.max(1, options.page), totalPages);

  return {
    items,
    page,
    pageSize: options.pageSize,
    totalItems: options.totalItems,
    totalPages,
    hasPreviousPage: page > 1,
    hasNextPage: page < totalPages,
  };
}

export function buildPublicPagePath(
  basePath: string,
  page: number,
  query?: Record<string, string>
): string {
  const params = new URLSearchParams(query);
  if (page > 1) params.set("page", String(page));
  else params.delete("page");
  return params.size ? `${basePath}?${params}` : basePath;
}
