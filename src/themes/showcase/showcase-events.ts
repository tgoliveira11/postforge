import { POSTFORGE_REPO_URL } from "@/modules/public/postforge-meta";
import { buildPublicAnalyticsContext } from "@/modules/public/analytics-context";

const resources = new Map([
  ["/rss.xml", "rss_click"],
  ["/sitemap.xml", "sitemap_click"],
  ["/llms.txt", "llms_click"],
]);

// Only return fixed event names. Never forward link text, query values or free-form URLs.
export function linkEvent(url: URL, origin: string, pagination = false) {
  if (!["http:", "https:"].includes(url.protocol)) return null;
  if (url.origin !== origin) {
    const target = url.origin + url.pathname;
    if (target === POSTFORGE_REPO_URL + "/generate") return "template_click";
    if (target === POSTFORGE_REPO_URL) return "repository_click";
    if (target.startsWith(POSTFORGE_REPO_URL + "/blob/main/docs/")) return "documentation_click";
    return "outbound_click";
  }
  if (pagination) return "pagination_click";
  if (url.pathname === "/" && url.hash === "#editor") return "editor_click";
  if (url.pathname === "/" && url.hash === "#features") return "features_click";
  if (url.pathname === "/mcp/postforge-publisher") {
    return /^#section-\d+$/.test(url.hash) ? "mcp_section_click" : "mcp_guide_click";
  }
  const resource = resources.get(url.pathname);
  if (resource) return resource;
  const path = buildPublicAnalyticsContext(url.pathname, origin).page_path;
  if (path === "/404") return null;
  if (path.startsWith("/tags/")) return "tag_click";
  if (path.startsWith("/categories/")) return "category_click";
  if (path.startsWith("/blog/")) return "article_link_click";
  return "navigation_click";
}

function placement(element: Element) {
  const feature = element.closest("details[name=features]")?.getAttribute("data-feature");
  if (feature && /^(writing|mcp|images|search|seo|analytics|deployment)$/.test(feature)) return feature;
  for (const [selector, name] of [
    [".forge-head", "header"],
    ["footer", "footer"],
    [".hero", "hero"],
    [".start", "start"],
    ["#editor", "editor"],
    [".shelf", "shelf"],
    ["[data-article-content]", "article"],
    ['nav[aria-label="Pagination"]', "pagination"],
  ]) {
    if (element.closest(selector)) return name;
  }
  return "content";
}

export function listenForShowcaseEvents(
  doc: Document,
  send: (event: string, component: string) => void
) {
  function click(e: MouseEvent) {
    if (!(e.target instanceof Element)) return;
    const target = e.target.closest("a[href],summary,#editor button");
    if (!target || target.closest("[data-analytics-article-link],.proof")) return;
    const component = placement(target);
    if (target instanceof HTMLAnchorElement) {
      let url: URL;
      try {
        url = new URL(target.href, doc.baseURI);
      } catch {
        return;
      }
      const name = linkEvent(url, window.location.origin, component === "pagination");
      if (name) send(name, component);
    } else if (target.matches("details[name=features] > summary")) {
      if (!target.parentElement?.hasAttribute("open")) send("feature_open", component);
    } else if (target.matches("#editor button")) send("editor_reset", component);
  }
  const edited = new WeakSet<Element>();
  function input(e: Event) {
    const field = e.target;
    if (!(field instanceof HTMLTextAreaElement) || !field.matches("#editor #draft") || edited.has(field))
      return;
    edited.add(field);
    send("editor_start", "editor");
  }
  function submit(e: Event) {
    if (e.target instanceof HTMLFormElement && e.target.matches('form[action="/search"]')) {
      send("search_submit", "search");
    }
  }
  doc.addEventListener("click", click, true);
  doc.addEventListener("input", input, true);
  doc.addEventListener("submit", submit, true);
  return () => {
    doc.removeEventListener("click", click, true);
    doc.removeEventListener("input", input, true);
    doc.removeEventListener("submit", submit, true);
  };
}
