// Optional browser extension of the isolated reader smoke. No remote origins.
import assert from "node:assert/strict";

export async function checkViewer(origin, baseline = false) {
  assert.equal(new URL(origin).hostname, "127.0.0.1");
  const { chromium } = await import(process.env.PF_PLAYWRIGHT || "playwright");
  const browser = await chromium.launch({
    args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"],
  });
  try {
    for (const mobile of [true, false]) {
      const viewport = mobile ? { width: 400, height: 808 } : { width: 1366, height: 768 };
      const page = await browser.newPage({ viewport, hasTouch: mobile, isMobile: mobile });
      page.setDefaultTimeout(5000);
      const requests = [],
        errors = [];
      page.on("request", (r) => requests.push(new URL(r.url()).pathname));
      page.on("pageerror", (e) => errors.push(e.message));
      const image = page.locator("[data-article-content] img").first();
      const dialog = page.locator("dialog.pf-viewer");
      const cdp = await page.context().newCDPSession(page);
      for (const phase of ["cold", "warm"]) {
        requests.length = 0;
        const res = await page.goto(origin + "/blog/smoke-three", { waitUntil: "networkidle" });
        assert.equal(res.status(), 200);
        await image.scrollIntoViewIfNeeded();
        await image.evaluate((img) => img.decode());
        const media = () =>
          requests.filter((p) => p.startsWith("/api/assets/") || p.startsWith("/api/media/"));
        const loaded = media().map((p) => p.split("/").slice(0, 5).join("/"));
        assert(!loaded.some((p) => p.startsWith("/api/assets/")));
        const selected = await image.evaluate((img) => new URL(img.currentSrc).pathname.split("/")[4]);
        console.log({ phase, mobile, selected, loaded, requests: requests.length });
        if (baseline) continue;
        const y = await page.evaluate(() => scrollY);
        const count = requests.length;
        if (mobile) await image.tap();
        else await image.press("Enter");
        await dialog.waitFor();
        const canvas = dialog.locator("canvas");
        const zoom = dialog.locator("output");
        const button = (name) => dialog.getByRole("button", { name });
        assert(
          await canvas.evaluate(
            (c) => c.getContext("2d").getImageData(c.width / 2, c.height / 2, 1, 1).data[3] > 0,
          ),
        );
        if (mobile) {
          const touch = (type, points) =>
            cdp.send("Input.dispatchTouchEvent", {
              type,
              touchPoints: points.map((x, id) => ({ x, id, y: 330 })),
            });
          await touch("touchStart", [145, 255]);
          await touch("touchMove", [65, 335]);
          await touch("touchEnd", []);
          await page.waitForFunction(
            () => parseInt(document.querySelector(".pf-viewer output").value) > 180,
          );
          await touch("touchStart", [200]);
          await touch("touchMove", [140]);
          await touch("touchEnd", []);
        }
        await button("Zoom in").click();
        await page.keyboard.press("ArrowRight");
        await page.waitForTimeout(80);
        const level = parseInt(await zoom.textContent());
        assert(level > 100);
        await button("Zoom out").click();
        await page.waitForTimeout(80);
        assert(parseInt(await zoom.textContent()) < level);
        await page.keyboard.press("Escape");
        assert(await image.evaluate((img) => document.activeElement === img));
        assert.equal(await page.evaluate(() => scrollY), y);
        await image.click();
        await button("Close image viewer").click();
        await page.waitForTimeout(100);
        assert.deepEqual(requests.slice(count), []);
        if (phase === "warm") {
          await image.click();
          if (["480", "768"].includes(selected)) {
            await button("Load higher resolution").click();
            await dialog.getByText("High resolution").waitFor();
            assert.equal(media().length, loaded.length + 1);
            assert.equal(media().at(-1).split("/")[4], "1200");
          }
          if (mobile) {
            await page.setViewportSize({ width: 808, height: 400 });
            await page.waitForFunction(
              () => document.querySelector(".pf-viewer canvas").clientWidth >= 800,
            );
          }
          await button("Close image viewer").click();
        }
        assert.deepEqual(errors, []);
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
