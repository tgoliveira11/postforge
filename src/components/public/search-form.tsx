import Form from "next/form";
import Link from "@/components/public/public-link";
import { PUBLIC_SEARCH_PATH } from "@/modules/public/search";

export function SearchForm({
  action = PUBLIC_SEARCH_PATH,
  defaultQuery = "",
  variant = "default",
}: {
  action?: string;
  defaultQuery?: string;
  variant?: "default" | "hero";
}) {
  const isHero = variant === "hero";

  const className = isHero
    ? "flex flex-col gap-2 rounded-xl border border-[var(--border)] bg-[var(--background)] p-2 shadow-[var(--shadow-sm)] sm:flex-row sm:items-center"
    : "flex flex-col gap-3 sm:flex-row";
  const fields = (
    <>
      <label htmlFor="search-query" className="sr-only">
        Search articles
      </label>
      <input
        id="search-query"
        name="q"
        type="search"
        defaultValue={defaultQuery}
        placeholder={isHero ? "Search articles…" : "Search published posts"}
        className={
          isHero
            ? "w-full flex-1 rounded-lg border border-transparent bg-transparent px-4 py-2.5 text-base outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            : "w-full rounded-md border border-[var(--border)] bg-[var(--card)] px-4 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]"
        }
        required
      />
      <button
        type="submit"
        className={
          isHero
            ? "rounded-lg bg-[var(--primary)] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[var(--primary-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)] sm:shrink-0"
            : "rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--primary-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]"
        }
      >
        Search
      </button>
    </>
  );
  if (action === PUBLIC_SEARCH_PATH && process.env.READER_SEARCH_NAVIGATION === "true") {
    return (
      <Form key={defaultQuery} action={action} prefetch={false} className={className}>
        {fields}
      </Form>
    );
  }
  return (
    <form action={action} method="get" className={className}>
      {fields}
    </form>
  );
}

export function SearchShortcut() {
  return (
    <p className="text-sm text-[var(--muted)]">
      Looking for something specific?{" "}
      <Link href={PUBLIC_SEARCH_PATH} className="text-[var(--primary)] hover:underline">
        Search the blog
      </Link>
      .
    </p>
  );
}
