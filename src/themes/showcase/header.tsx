import Link from "@/components/public/public-link";
import type { BlogConfig } from "@/modules/public/blog-config";
import { POSTFORGE_REPO_URL as repo } from "@/modules/public/postforge-meta";
import { ThemeToggle } from "@/components/theme/theme-toggle";
export function SiteHeader({ config }: { config: BlogConfig }) {
  return (
    <header className="forge-head">
      <div className="wrap">
        <Link href="/" className="wordmark">
          <svg aria-hidden width="35" height="36" viewBox="0 0 36 36" fill="currentColor">
            <path d="M1 3h34l-5 8H1zM1 14h26l-5 8H1zM1 25h18l-5 8H1z" />
          </svg>
          <span>{config.title}</span>
        </Link>
        <nav aria-label="Main">
          <Link href="/#features">Features</Link>
          <Link href="/#editor">Editor</Link>
          <Link href="/blog">Articles</Link>
          <Link href="/mcp/postforge-publisher">MCP</Link>
        </nav>
        <div className="tools">
          <ThemeToggle compact />
          <a className="git" href={repo}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M12 0a12 12 0 0 0-3.8 23.39c.6.11.82-.26.82-.58v-2.24c-3.34.73-4.04-1.42-4.04-1.42-.55-1.39-1.33-1.76-1.33-1.76-1.09-.74.08-.73.08-.73 1.2.08 1.84 1.24 1.84 1.24 1.07 1.84 2.81 1.31 3.5 1 .11-.78.42-1.31.76-1.61-2.66-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.66.24 2.88.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.81 5.62-5.49 5.92.43.37.81 1.1.81 2.22v3.31c0 .32.22.7.83.58A12 12 0 0 0 12 0" />
            </svg>
            GitHub ↗
          </a>
        </div>
      </div>
    </header>
  );
}
