import { PublicPageHero } from "@/components/public/public-page-hero";
import { PublicPageShell } from "@/components/public/public-page-shell";
import { TagList } from "@/components/public/tag-list";
import type { PublicTheme } from "../types";

export const Tags: PublicTheme["Tags"] = ({ tags }) => {
  return (
    <PublicPageShell>
      <PublicPageHero
        eyebrow="Topics"
        title="Tags"
        description="Explore posts by topic."
      />
      <section aria-labelledby="tags-list-heading">
        <h2 id="tags-list-heading" className="sr-only">
          All tags
        </h2>
        <TagList tags={tags} />
      </section>
    </PublicPageShell>
  );
};
