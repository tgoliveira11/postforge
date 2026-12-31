import { createServer, connect } from "node:net";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import assert from "node:assert/strict";
const host = "127.0.0.1",
  url = new URL(process.env.DATABASE_URL);
assert.equal(url.hostname, host);
assert.equal(url.search, "");
assert.equal(url.protocol, "postgres:");
assert.ok(!process.env.VERCEL);
assert.equal(url.pathname, "/reader_catalog_test");
assert.equal(process.env.READER_CATALOG_STORE, "fixture");
const routes = [
  "/",
  "/blog",
  "/tags",
  "/tags/smoke-topic",
  "/categories",
  "/categories/smoke-guides",
  "/blog/smoke-three",
  "/rss.xml",
  "/sitemap.xml",
  "/search",
  "/absent-legacy",
  "/blog/absent",
  "/tags/absent",
  "/categories/absent",
  "/smoke-legacy",
  "/search?q=smoke",
];
const coldPath = process.env.PF_FIXTURE_COLD_PATH;
if (coldPath) assert.ok(routes.includes(coldPath));
let connections = 0,
  sql = [];
// PostgreSQL v3 on an isolated plaintext loopback fixture only. Count Bind
// and simple Query frames. Never record parameters or full statements.
const proxy = createServer((socket) => {
  connections++;
  const upstream = connect(+url.port, host);
  upstream.pipe(socket);
  socket.pipe(upstream);
  for (const s of [socket, upstream])
    s.on("error", () => {
      socket.destroy();
      upstream.destroy();
    });
  let startup = true,
    buf = Buffer.alloc(0),
    statements = new Map();
  socket.on("data", (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 5) {
      const length = buf.readUInt32BE(startup ? 0 : 1) + (startup ? 0 : 1);
      if (buf.length < length) return;
      if (!startup) {
        const type = String.fromCharCode(buf[0]);
        if (["P", "B", "Q"].includes(type)) {
          const fields = buf.subarray(5, length).toString().split("\0", 2);
          const table = (s) => s.match(/(?:from|into|update)\s+"?(\w+)/i)?.[1] ?? "other";
          if (type === "P") statements.set(fields[0], table(fields[1]));
          if (type === "B") sql.push(statements.get(fields[1]) ?? "other");
          if (type === "Q") sql.push(table(fields[0]));
        }
      }
      buf = buf.subarray(length);
      startup = false;
    }
  });
});
proxy.listen(0, host);
await once(proxy, "listening");
const db = new URL(url);
db.port = String(proxy.address().port);
const origin = "http://127.0.0.1:35191";
const app = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", host, "-p", "35191"],
  {
    env: { ...process.env, DATABASE_URL: db.href, READER_WRITER_URL: db.href },
    stdio: ["ignore", "pipe", "inherit"],
  },
);
let out = "";
app.stdout.on("data", (d) => {
  out = (out + d).slice(-1024);
});
try {
  for (let i = 0; i < 100 && !out.includes("Ready in"); i++) await wait(100);
  assert.match(out, /Ready in/);
  for (const mode of coldPath ? ["first"] : ["first", "warm", "HEAD", "prefetch", "RSC"])
    for (const path of coldPath ? [coldPath] : routes) {
      connections = 0;
      sql = [];
      const t = performance.now();
      let r = await fetch(origin + path, {
        redirect: "manual",
        method: mode === "HEAD" ? "HEAD" : "GET",
        headers:
          mode === "prefetch"
            ? { RSC: "1", "Next-Router-Prefetch": "1" }
            : mode === "RSC"
              ? { RSC: "1" }
              : {},
      });
      if (r.status === 307 && (mode === "prefetch" || mode === "RSC")) {
        const canonical = new URL(r.headers.get("location"), origin);
        assert.equal(canonical.origin, origin);
        assert.equal(canonical.pathname, new URL(path, origin).pathname);
        r = await fetch(canonical, {
          redirect: "manual",
          headers: mode === "prefetch" ? { RSC: "1", "Next-Router-Prefetch": "1" } : { RSC: "1" },
        });
      }
      await r.arrayBuffer();
      if (mode !== "prefetch" && mode !== "RSC") {
        assert.equal(r.status, path.includes("absent") ? 404 : path === "/smoke-legacy" ? 308 : 200, path);
      } else {
        assert.ok([200, 308, 404].includes(r.status), path);
      }
      if (process.env.READER_PREPARE_ON_WRITE === "true" && !path.includes("?q=")) {
        assert.equal(connections, 0, mode + " " + path);
        assert.equal(sql.length, 0, mode + " " + path);
      }
      console.log(
        [
          mode,
          path,
          r.status,
          connections,
          sql.length,
          Math.round(performance.now() - t),
          sql.join(","),
        ].join("\t"),
      );
    }
  if (process.env.PF_FIXTURE_BROWSER === "1") {
    const { chromium } = await import(process.env.PF_PLAYWRIGHT || "playwright");
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      await page.route("**/*", (route) =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
      );
      for (const path of [
        "/",
        "/blog",
        "/tags/smoke-topic",
        "/categories/smoke-guides",
        "/blog/smoke-three",
        "/search",
        "/blog/absent",
      ]) {
        connections = 0;
        sql = [];
        const t = performance.now();
        const response = await page.goto(origin + path, { waitUntil: "networkidle" });
        assert.equal(response.status(), path.endsWith("absent") ? 404 : 200);
        assert.equal(connections + sql.length, 0, path);
        assert.ok(!(await page.content()).includes("Draft body marker."));
        console.log(
          [
            "browser",
            path,
            response.status(),
            connections,
            sql.length,
            Math.round(performance.now() - t),
            sql.join(","),
          ].join("\t"),
        );
        if (path === "/search" && process.env.READER_SEARCH_NAVIGATION === "true") {
          const token = await page.evaluate(() => performance.timeOrigin);
          await page.getByRole("searchbox").fill("smoke");
          await page.getByRole("searchbox").press("Enter");
          await page.waitForURL(origin + "/search?q=smoke", { timeout: 5000 });
          await page.locator("#search-results-heading").waitFor({ state: "attached" });
          assert.equal(await page.evaluate(() => performance.timeOrigin), token);
          assert.ok(!(await page.content()).includes("Draft body marker."));
          await page.waitForLoadState("networkidle");
          console.log("search navigation", { connections, statements: sql.length });
        }
        if (path === "/blog") {
          connections = 0;
          sql = [];
          const start = performance.now();
          await page.locator('a[href="/blog/smoke-three"]').first().click({ timeout: 5000 });
          await page.waitForURL(origin + "/blog/smoke-three", { timeout: 5000 });
          await wait(600);
          assert.equal(connections + sql.length, 0, "article navigation");
          console.log(
            [
              "click",
              "/blog/smoke-three",
              200,
              connections,
              sql.length,
              Math.round(performance.now() - start),
              sql.join(","),
            ].join("\t"),
          );
        }
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  app.kill();
  proxy.close();
}
