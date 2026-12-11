import { buildPublicAnalyticsContext } from "./analytics-context";

export function getArticleClick(
  href: string,
  component: string | undefined,
  page: Pick<Location, "origin" | "pathname">,
) {
  const isCard = component === "post_card" || component === "featured_post_card";
  const isNavigation = component === "previous_post" || component === "next_post";
  if (!isCard && !isNavigation) return null;

  const source = buildPublicAnalyticsContext(page.pathname, page.origin).page_path;
  if (source === "/404" || (isNavigation && !source.startsWith("/blog/"))) return null;

  let destination: URL;
  try {
    destination = new URL(href, page.origin);
  } catch {
    return null;
  }
  if (destination.origin !== page.origin) return null;
  const articlePath = buildPublicAnalyticsContext(destination.pathname, page.origin).page_path;
  if (!articlePath.startsWith("/blog/")) return null;

  return {
    name: isCard ? "article_card_click" : "article_navigation_click",
    fields: {
      component,
      article_slug: articlePath.slice("/blog/".length),
      link_url: page.origin + articlePath,
    },
  };
}

export function listenForArticleClicks(
  document: Document,
  onClick: (anchor: HTMLAnchorElement) => void,
): () => void {
  function handleClick(event: MouseEvent) {
    if (!(event.target instanceof Element)) return;
    const anchor = event.target.closest("a[data-analytics-article-link]");
    if (anchor instanceof HTMLAnchorElement) onClick(anchor);
  }

  document.addEventListener("click", handleClick, true);
  return () => document.removeEventListener("click", handleClick, true);
}
