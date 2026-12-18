const INDEX_PATHS = new Set(["/", "/blog", "/categories", "/tags", "/search", "/mcp/postforge-publisher"]);
const DETAIL_PATH = /^\/(blog|categories|tags)\/[a-z0-9-]{1,200}$/;

export function buildPublicAnalyticsContext(pathname: string, origin: string, referrer?: string) {
  const pagePath = INDEX_PATHS.has(pathname) || DETAIL_PATH.test(pathname) ? pathname : "/404";
  let referrerOrigin = "";
  if (referrer) {
    try {
      const url = new URL(referrer);
      if (url.protocol === "https:" || url.protocol === "http:") referrerOrigin = url.origin;
    } catch {
      // Ignore malformed referrers instead of sending the original value.
    }
  }

  return {
    page_path: pagePath,
    page_location: origin + pagePath,
    page_referrer: referrerOrigin,
    page_title: pagePath.startsWith("/blog/") ? "Article" : pagePath,
  };
}
