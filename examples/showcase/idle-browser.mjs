// Copy into a disposable directory with playwright-core installed.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: process.env.BROWSER_PATH, headless: true });
try {
  for (const width of [390,1440]) {
    for (const port of [3011,3012]) {
      const page = await browser.newPage({ viewport: { width, height: 850 } });
      const base = "http://127.0.0.1:" + port;
      await page.route("**/*", route => route.request().url().startsWith(base+"/") ? route.continue() : route.abort());
      const urls = [];
      page.on("request", req => urls.push(req.url()));
      await page.goto(base);
      await page.locator(".proof h2").waitFor();
      await page.locator("#draft").scrollIntoViewIfNeeded();
      await page.waitForLoadState("networkidle");
      const before = urls.length;
      const samples = await page.evaluate(async () => {
        const input = document.querySelector("#draft");
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set;
        const times = [];
        for (let i = 0; i < 30; i++) {
          const start = performance.now();
          setter.call(input, "## Sample " + i);
          input.dispatchEvent(new Event("input", { bubbles: true }));
          while (document.querySelector(".proof h2")?.textContent !== "Sample " + i) {
            if (performance.now() - start > 2000) throw new Error("Preview timeout");
            await new Promise(requestAnimationFrame);
          }
          times.push(performance.now() - start);
        }
        return times.sort((a,b) => a-b);
      });
      await page.getByRole("button",{name:/Reset/}).click();
      await page.locator(".proof h2").filter({hasText:"One idea a week"}).waitFor({ timeout: 3000 });
      await page.waitForTimeout(1000);
      console.log({ width, port, before, extra: urls.length-before, p95: Math.round(samples[28]) });
      assert.equal(urls.length, before);
      await page.clock.install();
      await page.clock.fastForward("30:00");
      await page.waitForTimeout(600);
      console.log({ afterClockJump: urls.length-before });
      await page.close();
    }
  }
} finally {
  await browser.close();
}
