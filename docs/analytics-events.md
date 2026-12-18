# Public Google Analytics events

PostForge uses the existing public GA4 integration, enabled by the blog
analytics setting and a consumer-provided Measurement ID.

| Event | Trigger | Event parameters |
| --- | --- | --- |
| `page_view` | Public route navigation | Sanitized page context |
| `view_search_results` | Public search with a nonblank query | Sanitized page context |
| `article_card_click` | Cover, title, or read link on a regular or featured card | `component` (`post_card` or `featured_post_card`), `article_slug`, `link_url` |
| `entry_article` | Direct or external article entry, once per browser session when session storage is available | `article_path` |
| `article_scroll_depth` | Downward scrolling reaches 25%, 50%, or 75% of the article body | `article_slug`, `scroll_depth` |
| `article_completion` | Downward scrolling reaches 90% of the article body | `article_slug`, `scroll_depth` |
| `article_navigation_click` | Previous or next link on an article | `component` (`previous_post` or `next_post`), `article_slug`, `link_url` |
| `CLS`, `FCP`, `INP`, `LCP`, `TTFB` | Next.js Web Vitals callback | Metric values and sanitized page context |

Article destinations must use the same origin and a supported article path.
The URL parameters omit query strings and fragments. Link text, document
titles, and search text are excluded from these click events. GA4 enhanced
measurement is configured by each consumer. The first-party article view
counter continues to use its existing endpoint and database.

Run `npm test -- src/components/public/analytics-clicks.test.tsx` to render
article links and exercise click tracking using an in-memory collector.
This test does not contact Google or use a production Measurement ID.

## Public media delivery

The existing GA4 opt-in also gates `media_delivery`. On the first `pagehide`
of a public document with managed image timings, the browser sends at most
one non-interaction event. It covers SPA navigation within that document.
The event uses the site root and an empty referrer. No resource names, article
paths, query strings, raw timing descriptions or identifiers are included.

- `media_count` counts same-origin managed image requests in the Resource Timing buffer.
- `media_transfer_bytes` sums transfer sizes including response headers. `media_encoded_bytes` sums encoded body sizes.
- `media_local` counts zero-transfer entries with a nonempty encoded body, a browser cache indicator.
- `media_worker` counts zero-transfer entries with a worker start and nonempty body separately. These may involve a network revalidation. Include managed image preload links when calculating totals. Page-level transfer sizes omit requests made by the worker itself.
- `media_stored`, `media_generated`, `media_memory`, `media_revalidated` and `media_original` count the corresponding `media` Server-Timing descriptions. `media_unknown` covers missing or unrecognized descriptions.

Sum these numeric parameters as event-scoped custom metrics. Divide the sum
of `media_local` by the sum of `media_count` for an approximate local reuse
rate. Cached responses can repeat earlier timing labels. Buffer limits,
browser support and dropped page exits can reduce coverage. Use provider
metrics for billing and origin traffic.

## Showcase event map

These additional events are enabled only for `POSTFORGE_THEME=showcase`
when analytics is enabled and a measurement ID is present. Use your own GA4 web stream. Set `GOOGLE_ANALYTICS_MEASUREMENT_ID`
in production only. The public layout loads one Google tag. Keep enhanced
history changes, site search, form interactions and outbound clicks off in
this stream. The site handles these explicitly. Never install another tag
for the same destination alongside this one.

| Event | Trigger |
| --- | --- |
| `template_click` | Use template in the hero or closing section. Suggested key event per click, no monetary value. GitHub repository creation is outside the site. |
| `repository_click`, `documentation_click`, `outbound_click` | Repository, project documentation or another external HTTP destination |
| `features_click`, `feature_open` | Jump to Features or expand a closed panel |
| `editor_click`, `editor_start`, `editor_reset` | Jump to the demo, first edit per mounted editor, or reset |
| `mcp_guide_click`, `mcp_guide_view`, `mcp_section_click` | Open the Publisher guide, view the guide, or follow its contents links |
| `navigation_click`, `pagination_click` | Public index link or pagination link |
| `category_click`, `tag_click` | Select a category or tag |
| `article_link_click` | Internal article link outside the instrumented cards and previous/next links |
| `search_submit` | Submit the search form. Results use the separate event above. |
| `rss_click`, `sitemap_click`, `llms_click` | Follow a feed, sitemap or plain text index link |

The interaction parameter `component` identifies a fixed placement or feature
name. The guide view uses page context only. Editor text, form values and
raw link destinations are excluded from these events. GA4 receives events
directly from the code. Do not add duplicate derived events for the same actions.

In your own property, mark `template_click` as a key event if desired. Register
`component`, `article_slug` and `scroll_depth` as event-scoped dimensions for
reporting. These settings belong to the property and are never provisioned by
the template. Confirm receipt in Realtime after opening a feature, editing the
demo and following the Publisher link. The editor sends only its first edit per
mount and explicit resets. The default theme keeps its existing event set.
