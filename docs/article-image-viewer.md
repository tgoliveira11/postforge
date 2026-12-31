# Article image viewer

Mount ArticleImageViewer inside a container dedicated to an article or preview. Pass a revision that changes when the preview content is replaced. The viewer enhances unlinked, noninteractive images within its parent. Keep the existing sanitized server HTML, access checks, cache policy and media routes. The Showcase inherits the default article. In a consumer, copy both article-image-viewer files from src/components/public and mount the component in the equivalent public article and authenticated preview, including live Markdown previews if appropriate. Do not relax an isolated review iframe's sandbox.

Press Enter or Space on a focused image, then use the buttons, +/- or arrows. Pinch and drag on the open canvas. Escape and Close restore focus and scroll. Native page zoom remains available outside the canvas. The viewer redraws the loaded image at the current viewport resolution with a bounded canvas. Animation is not replayed. Already delivered pixels cannot be withdrawn remotely. Closing clears the canvas. No image data is persisted.

HD is an explicit request for a same-origin 1200w candidate already listed for the same canonical public asset when displaying 480w or 768w. A private preview without those public candidates has no HD control. A server-side cache miss can still require authoritative reads. No original is prefetched. Rotation can trigger normal browser selection of a responsive source. Links retain their destinations.

## Reproduction

After a production build, run the existing scripts/reader-catalog/smoke.sh against a fresh disposable PostgreSQL container with PF_VIEWER_TEST=1 and PF_PLAYWRIGHT pointing at the absolute path of an installed Playwright index.mjs. Install Chromium in the test environment. For comparison, run the same harness against the previous build with PF_VIEWER_BASELINE=1. It traps attempted database connections while serving synthetic posts and media. Never use production credentials.

## Local measurements against 324e777

Chromium emulation at 400 × 808 and 1366 × 768, first visit and revisit. The browser chose the 480w candidate before and after. Initial requests increased from 25 to 27 on mobile and 32 to 34 on desktop. Opening, zooming, panning and closing generated no new requests, connections or SQL. HD fetched one 1200w derivative. Two-instance ETag and withdrawal checks passed. A separate 400 × 808 fixture using real local login, synthetic draft and TCP frame counting returned 307 for anonymous preview and 404 for anonymous media. Authorized preview used private no-store responses and 16 SQL commands on both builds per visit. Viewer interactions added zero. Physical iOS and Android devices have not been tested.
