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
