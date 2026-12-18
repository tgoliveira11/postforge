import { PublicPageHero } from "@/components/public/public-page-hero";
import { PublicPageShell } from "@/components/public/public-page-shell";
import { CategoryList } from "@/components/public/category-list";
import type { PublicTheme } from "../types";

export const Categories: PublicTheme["Categories"] = ({ categories }) => {
  return (
    <PublicPageShell>
      <PublicPageHero
        eyebrow="Topics"
        title="Categories"
        description="Browse posts by category."
      />
      <section aria-labelledby="categories-list-heading">
        <h2 id="categories-list-heading" className="sr-only">
          All categories
        </h2>
        <CategoryList categories={categories} />
      </section>
    </PublicPageShell>
  );
};
