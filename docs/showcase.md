# PostForge Showcase

The [live Showcase](https://postforge.tgoliveira11.tech/) is an English
publication built with the [Showcase theme](themes.md). The same template can
host an engineering journal, a collection of tutorials, a curated magazine or
a migrated Jekyll archive. Each installation owns its content, branding,
database, domain and credentials.

[Try four articles locally](../examples/showcase/README.md) or see the
[official deployment guide](showcase-vercel.md). Selecting the theme alone
keeps the site's existing authentication, storage and mail settings.

## Explore the publication

| Try this | What it demonstrates |
| --- | --- |
| Type Markdown on the homepage and reset the sample | A browser preview. This playground never saves a post. |
| Open an issue from the shelf | Featured articles, manual order, excerpts, reading time, related posts and adjacent articles |
| Search for Markdown, then browse a category and a tag | PostgreSQL search across titles, excerpts and bodies, pagination, taxonomy and permanent redirects |
| Resize a cover | [Responsive delivery](image-delivery.md), alternative text, WebP and JPEG variants, local files or optional Vercel Blob storage |
| Follow the RSS link or inspect the sitemap | Syndication, canonical URLs, Open Graph, social cards, structured data, robots and plain-text editions |
| Open the [Publisher guide](article-mcp.md) | Scoped machine credentials, article previews, drafts, assets, taxonomy, submission and editorial review |

## Behind the public pages

- **Editing.** The [admin workspace](CURRENT_PRODUCT_SURFACE.md) supports autosave,
  manual saves, duplication, preview, publication, unpublishing, archiving,
  scheduling, history, pinning, cover and social images. Markdown supports
  tables, task lists, quotes, links and code. Rendered output is sanitized.
- **Access.** A single configured publisher manages the site. Secure Auth
  handles verification, passwords, passkeys, two-factor authentication and
  session management. Machine keys require an active admin role. In production
  the official Showcase requires editorial approval. The MCP client supplies
  the writing model.
- **Delivery.** [Mail providers](EMAIL_PROVIDERS.md) include local console
  delivery, Resend and the optional PostgreSQL Outpost queue. The hosted
  Showcase sends all account messages to [Outpost Server](central-mail.md),
  which handles delivery, retries and retention.
- **Measurement.** Built-in dashboards report views, daily trends and popular
  articles. Optional [GA4 events](analytics-events.md) cover discovery,
  reading, media delivery, the editor and outbound actions.
- **Migration.** [Import GitHub Pages or Jekyll](GITHUB_PAGES_MIGRATION.md)
  from a URL or local files, preserve old paths and validate links, assets
  and taxonomy before launch. Review the [consumer sync contract](consumer-sync.md)
  before applying changes to independent sites.

## Why MIT

PostForge keeps the [MIT license](../LICENSE) so publishers can modify,
redistribute and commercialize independent sites while retaining the required
copyright and permission notices. A visible footer credit is optional.
The project does not require derivatives to use the same license. Review
rights to editorial content, trademarks, images and third-party packages
separately before reusing them.
