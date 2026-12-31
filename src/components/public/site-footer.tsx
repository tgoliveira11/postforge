import Link from "@/components/public/public-link";
import type { BlogConfig } from "@/modules/public/blog-config";
import { POSTFORGE_REPO_URL } from "@/modules/public/postforge-meta";
import { PUBLIC_CONTENT_MAX_WIDTH_CLASS } from "./public-layout-constants";

export function SiteFooter({ config, showRss = true }: { config: BlogConfig; showRss?: boolean }) {
  return (
    <footer className="mt-auto border-t border-[var(--border)] bg-[var(--card)]">
      <div
        className={`mx-auto ${PUBLIC_CONTENT_MAX_WIDTH_CLASS} flex flex-col gap-6 px-4 py-10 text-sm text-[var(--muted)] sm:px-6`}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium text-[var(--foreground)]">{config.title}</p>
            <p className="mt-1 max-w-xl">{config.description}</p>
          </div>
          <nav aria-label="Footer navigation">
            <ul className="flex flex-wrap gap-x-4 gap-y-2">
              <li>
                <Link secondary href="/blog" className="hover:text-[var(--primary)]">
                  Blog
                </Link>
              </li>
              <li>
                <Link secondary href="/tags" className="hover:text-[var(--primary)]">
                  Tags
                </Link>
              </li>
              <li>
                <Link secondary href="/categories" className="hover:text-[var(--primary)]">
                  Categories
                </Link>
              </li>
              <li>
                <Link secondary href="/mcp/postforge-publisher" className="hover:text-[var(--primary)]">
                  PostForge Publisher MCP
                </Link>
              </li>
              <li>
                <Link secondary href="/search" className="hover:text-[var(--primary)]">
                  Search
                </Link>
              </li>
              {showRss && (
                <li>
                  <a
                    href="/rss.xml"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[var(--primary)]"
                  >
                    RSS
                  </a>
                </li>
              )}
            </ul>
          </nav>
        </div>
        <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p>
            &copy; {new Date().getFullYear()} {config.title}
          </p>
          <p className="text-xs sm:text-sm">
            Powered by{" "}
            <a
              href={POSTFORGE_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--foreground)] hover:text-[var(--primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]"
            >
              PostForge
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
