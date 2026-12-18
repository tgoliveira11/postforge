# Article images

Upload a still JPEG, PNG, WebP or GIF in the editor or via the article MCP. Use the returned relative Markdown reference on that same post. Set a separate social image when needed. Managed social previews use a separate JPEG up to 1200 pixels wide. Feeds retain the original URL. The original, private storage location and historical Markdown remain unchanged.

The server generates three private WebP files on upload with Sharp at quality 80, preserving proportions and orientation. Widths are capped at 480, 768 and 1200 pixels without enlarging smaller sources. Each key includes the encoder version, asset identity, source digest when available and width. Separate asset identities keep deletion independent. Upload and publication add storage operations and CPU time. Test text-heavy diagrams at mobile size and use an original link for close inspection.

## Publication policy

REQUIRE_OPTIMIZED_IMAGES defaults to true. Before publishing, scheduling, submitting an MCP request or approving it, the server checks the cover, social image and rendered inline references. It checks original integrity and decodes every size, rebuilding missing files. Drafts can be saved while repairs are needed. Live and scheduled edits validate newly referenced images. Re-upload external, cross-post, static or legacy images to this post before republishing. Replace animated, corrupt or oversized files with a supported still image within the upload limit, 16 MiB and 16 megapixels. No external images are downloaded by the optimizer.

Only the literal value false disables the publication check. It leaves automatic generation and MCP approval settings intact. Change server variables in the intended environment and redeploy. Test with a draft before enabling a new storage provider. Use private Blob or local storage outside the public tree with the default /api/assets base.

## Delivery and rollback

Public pictures use /api/media/v1/{width}/posts/{postId}/{filename}. Every request checks the current published timestamp and active reference before returning bytes or a conditional 304. Private browser revalidation and bounded per-instance memory reuse avoid shared CDN copies. Unsupported historical images fall back to original bytes without caching. Set RESPONSIVE_MEDIA_ENABLED=false to restore original delivery. READER_CACHE_ENABLED=false disables the 30-second per-instance related metadata cache. Public content and visibility still come from live queries. Authenticated pages, admin, MCP and original asset routes receive no new shared caching.

## Backfill

Run from a trusted workstation with a known HTTPS origin. Review discovery before adding --apply. Each batch reads the home page and public article pages listed in the sitemap, starting at the zero-based offset. Run on a stable sitemap and repeat a batch after errors. Each apply fetches three WebP sizes and one JPEG serially for each distinct managed image. Existing stored files are reused. Missing files are generated on demand. A generated response alone does not guarantee persistence. Check for stored responses on a cold instance and review storage permissions if generation repeats.

```sh
npx tsx scripts/warm-media.ts --origin https://example.org --offset 0 --limit 100
npx tsx scripts/warm-media.ts --origin https://example.org --offset 0 --limit 100 --apply
```

Verify X-Media-Cache, ETag and Server-Timing on a published image. Repeat with If-None-Match, then remove the reference in staging and expect 404 with the same validator. Run the integration suite with ARTICLE_MCP_TEST_DATABASE_URL pointing to a migrated disposable loopback database ending in _test. Compare five cold and repeat mobile loads per route. Review [transfer and billing](media-report.md) after seven full days and mobile LCP and CLS after 28 days. Keep DNS and storage on Vercel pending evidence of significant additional savings.

## First listing cover

The lead managed cover uses a high-priority preload with the same candidates and sizing as its picture. There is no fixed preload URL. The image waits for layout to avoid selecting a second resource against a temporary mobile viewport. Between 60 and 72 rem, where provisional desktop widths can fall, the browser selects the image directly at high priority after layout. Other cards stay lazy. Article headers and original URLs are unchanged.

To verify, use a fresh mobile browser context at 390 × 844 CSS pixels and DPR 2. Record the network before visiting /blog. Match requests by the first cover's post ID and filename. Expect one 768 px WebP and no request for the original or 1200 px variant. Repeat at DPR 3 expecting 1200 px, then at 1024 and 1440 CSS pixels. Check the rendered image, record LCP before scrolling and compare at least five cold and repeat visits. Revalidation on a later navigation is expected.

Verify that the responsive link appears inside the initial document head, before the theme script. Inspect the final HTML response time separately from HTTP 103 Early Hints. Compare it with the start of the selected cover request. Test on a cold connection with uncached stylesheets as well as on repeat visits.

## Returning to the blog index

The first cover loads through the normal responsive preload. Worker setup waits for a successful image load and two animation frame callbacks, allowing a paint between them. A failed image or an unmount cancels pending setup. Disabling the feature still allows immediate unregistration. A visitor who leaves before setup finishes uses normal delivery on the next visit.

On HTTPS or localhost, after the first managed cover decodes at /blog, the page can register /blog-cover-worker.js with scope /blog. It defers to existing service workers. The worker remembers only the same-origin path of the last selected variant in memory for up to one minute. A worker restart forgets it. No URL is written to cookies, local storage, IndexedDB or Cache Storage.

On a subsequent full navigation to exactly /blog, the worker starts one anonymous conditional GET alongside the document. The browser HTTP cache still revalidates with the server. The server checks the current publication time and active reference before any ETag match. Only an exact WebP with the private revalidation policy and a validator can satisfy the matching image request from that new document. The preload is single-use, expires after 1.5 seconds and cannot be shared between tabs. Four pending navigations are allowed. HTML, API calls, other pages, explicit range requests and authenticated content are never served by the worker. There is no offline image fallback.

A changed viewport or new lead post can waste one speculative request. A different URL, missing prediction, expired response, unsupported browser or stopped worker leaves normal image loading in place. On a hard reload or a return after a long idle period, expect the standard responsive preload. Never use a positive freshness lifetime or stale-while-revalidate on this route.

To disable registration, set NEXT_PUBLIC_BLOG_COVER_REVISITS=false before building and redeploy. The next eligible index render unregisters this worker only. Already controlled tabs can remain controlled until closed. The server remains authoritative throughout. In browser developer tools, verify the document and worker requests overlap, then verify the conditional network status in the worker target. Page Resource Timing alone does not count the worker's network transfer. In staging, warm the cover, unpublish the post and confirm the old URL returns 404 even with the previous validator. Check that a new cover, another tab and offline navigation never replay the previous image.
