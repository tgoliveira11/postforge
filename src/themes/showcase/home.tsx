import { idlePilot } from "@/lib/showcase-idle";
import Image from "next/image";
import Link from "@/components/public/public-link";
import { POSTFORGE_REPO_URL as repo } from "@/modules/public/postforge-meta";
import { version } from "../../../package.json";
import type { PublicTheme } from "../types";
import { Workshop } from "./workshop";
import { PostImage } from "@/components/public/post-image";

const items = [
  [
    "writing",
    "Writing and revisions",
    "Draft in Markdown with tables, task lists and code. Preview your work, restore a revision or schedule a post. Pin a story and set the order of your archive.",
    "Try the editor",
    "#editor",
  ],
  [
    "mcp",
    "Publishing with MCP",
    "Connect an assistant to draft articles, attach images and request publication. An administrator controls each key’s permissions and reviews submissions by default.",
    "Explore the tools",
    "/mcp/postforge-publisher",
  ],
  [
    "images",
    "Images and social cards",
    "Add a cover, caption, alt text and social image. PostForge creates responsive variants and serves them through media routes. Use private Blob storage for uploads on Vercel.",
    "Browse the archive",
    "/blog",
  ],
  [
    "search",
    "Search and migration",
    "Browse categories and tags, search inside articles and move between stories. Import a single URL or bring a Jekyll archive with redirects for old links.",
    "Search for Markdown",
    "/search?q=Markdown",
  ],
  [
    "seo",
    "SEO and distribution",
    "Tune titles, descriptions, canonical URLs and Open Graph cards per article. PostForge generates structured data, a sitemap, RSS and plain text for AI readers.",
    "Open the text index",
    "/llms.txt",
  ],
  [
    "analytics",
    "Audience and performance",
    "Track views per article in the dashboard. Connect GA4 to measure scroll depth, reading completion, navigation, image delivery and Web Vitals.",
    "Read the event reference",
    repo + "/blob/main/docs/analytics-events.md",
  ],
  [
    "deployment",
    "Accounts and deployment",
    "One administrator manages publishing. Configure sessions, passkeys, two-factor authentication, social login and email. Deploy with your own repository, PostgreSQL database and domain.",
    "Read the deployment guide",
    repo + "/blob/main/docs/deployment-vercel-neon.md",
  ],
];
export const Home: PublicTheme["Home"] = ({ config, featuredPost, recent }) => {
  const posts = featuredPost ? [featuredPost, ...recent] : recent;
  return (
    <>
      <section className="hero wrap">
        <div>
          <div className="kicker">
            <span className="dot" /> Open-source template <b>/</b> v{version}
          </div>
          <h1>
            Your blog,
            <br />
            <em>your rules.</em>
          </h1>
          <p>
            Go from Markdown to a live blog with PostForge. A Next.js template with a built-in editor,
            MCP publishing and a database you control.
          </p>
          <div className="actions">
            <a className="ink-btn" href={repo + "/generate"}>
              Use template <span>↗</span>
            </a>
            <a className="outline-btn" href="#editor">
              Try the editor <span>↓</span>
            </a>
          </div>
        </div>
        <Image
          className="press"
          src="/themes/showcase/press.webp"
          alt="Orange printing press turning Markdown into an illustrated newspaper"
          width={1254}
          height={1254}
          unoptimized
          preload
        />
      </section>
      <div className="strip">
        <div className="wrap">
          {["Next.js", "TypeScript", "PostgreSQL", "Drizzle ORM", "Markdown", "MCP"].map((x) => (
            <span key={x}>{x}</span>
          ))}
        </div>
      </div>
      <section id="features" className="wrap block-section features">
        <div>
          <div className="kicker">01 / Features</div>
          <h2>
            Inside the
            <br />
            printing press.
          </h2>
          <p>
            This site runs on PostForge. Explore the tools behind each edition, from the first draft to
            the reader’s screen.
          </p>
        </div>
        <div>
          {items.map(([feature, title, body, label, url], i) => (
            <details data-feature={feature} key={title} name="features" open={i === 0}>
              <summary>
                <small>0{i + 1}</small>
                {title}
              </summary>
              <p>{body}</p>
              <a href={url}>{label} ↗</a>
            </details>
          ))}
        </div>
      </section>
      <div className="darkroom">
        <Workshop delay={idlePilot() ? 24 : undefined} />
      </div>
      <section className="wrap block-section" id="articles">
        <div className="kicker">03 / Published articles</div>
        <h2>Hot off the press.</h2>
        {posts.length === 0 && <p>Published articles will appear here.</p>}
        <div className="editions">
          {posts.map(({ post, coverAsset, category }) => (
            <Link key={post.id} href={"/blog/" + post.slug} data-analytics-article-link="post_card">
              {coverAsset && (
                <div className="art">
                  <PostImage
                    src={coverAsset.publicUrl}
                    alt={coverAsset.altText ?? ""}
                    placement="compact"
                    width={coverAsset.width}
                    height={coverAsset.height}
                  />
                </div>
              )}
              {category || post.readingTimeMinutes ? (
                <small>
                  {category?.name}
                  {category && post.readingTimeMinutes ? " / " : null}
                  {post.readingTimeMinutes ? `${post.readingTimeMinutes} min` : null}
                </small>
              ) : null}
              <h3>{post.title} ↗</h3>
              <p>{post.excerpt}</p>
            </Link>
          ))}
        </div>
        <div className="shelf">
          <Link href="/blog">All articles ↗</Link>
          <Link href="/search">Search</Link>
          <Link href="/categories">Categories</Link>
          <Link href="/tags">Tags</Link>
          {config.rssEnabled && <a href="/rss.xml">RSS</a>}
          <a href="/sitemap.xml">Sitemap</a>
        </div>
      </section>
      <section className="start">
        <div className="wrap block-section">
          <div>
            <div className="kicker">04 / MIT license</div>
            <h2>Start your own edition.</h2>
            <p>
              Create your repository, connect PostgreSQL and publish your first story on your own domain.
            </p>
          </div>
          <div className="actions">
            <a className="ink-btn" href={repo + "/generate"}>
              Use template ↗
            </a>
            <a className="outline-btn" href={repo + "/blob/main/docs/CREATE_A_BLOG.md"}>
              Read the guide ↗
            </a>
            <a href="https://www.tgoliveira11.tech/consulting/ai-agent-integration" target="_blank" rel="noopener noreferrer">Independent AI workflow consulting ↗</a>
          </div>
        </div>
      </section>
    </>
  );
};
