// Run from smoke.sh after a production build, with disposable local fixtures only.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { sql } from "drizzle-orm";
import sharp from "sharp";
import { closeDb, db } from "../../src/db/get-db";
import { LocalStorageProvider } from "../../src/modules/assets/local-storage-provider";
import { readCatalog } from "../../src/modules/public/catalog";
import { catalogTransaction } from "../../src/modules/public/catalog-writer";
import { insertRedirect, deleteRedirectById } from "../../src/modules/redirects/redirects.repository";

const host = "127.0.0.1";
const article = "/blog/smoke-three";
const paths = ["/", "/blog", "/tags/smoke-topic", "/categories/smoke-guides",
  "/sitemap.xml", "/rss.xml", "/llms.txt", "/llms-full.txt"];

async function withApp(port: number, check: (origin: string) => Promise<void>, offlineUrl?: string) {
  const origin = "http://" + host + ":" + port;
  const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", host, "-p", String(port)], {
    env: {
      ...process.env, APP_BASE_URL: origin, NEXTAUTH_URL: origin,
      ...(offlineUrl && { DATABASE_URL: offlineUrl, READER_WRITER_URL: offlineUrl }),
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  let output = "";
  app.stdout.setEncoding("utf8");
  app.stdout.on("data", chunk => { output = (output + chunk).slice(-4096); });
  try {
    for (let i = 0; i < 100 && !output.includes("Ready in"); i++) {
      assert.equal(app.exitCode, null, output);
      await wait(200);
    }
    assert.match(output, /Ready in/);
    await check(origin);
  } finally {
    app.kill();
  }
}

async function request(url: string, status = 200, init?: RequestInit) {
  const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(10000), ...init });
  assert.equal(response.status, status, url);
  return response;
}

async function visibility(origin: string, visible: boolean) {
  const page = await request(origin + article, visible ? 200 : 404);
  assert.equal((await page.text()).includes("Smoke three"), visible);
  for (const path of paths) {
    const response = await request(origin + path);
    assert.equal((await response.text()).includes(article), visible, path);
  }
}

async function offline(images: string[]) {
  let connections = 0;
  const trap = createServer(socket => { connections++; socket.destroy(); });
  trap.listen(0, host);
  try {
    await once(trap, "listening");
    const address = trap.address();
    assert.ok(address && typeof address !== "string");
    const url = new URL(process.env.DATABASE_URL!);
    url.port = String(address.port);
    await withApp(35194, async origin => {
      await request(origin + "/api/analytics/post-view", 204, {
        method: "POST", headers: { "User-Agent": "Googlebot" },
      });
      for (const path of ["/.env.local", "/.git/config", "/absent-legacy"]) {
        await request(origin + path, 404);
        assert.equal(connections, 0, path);
      }
      for (const method of ["GET", "HEAD"]) {
        for (const path of ["/blog/absent", "/blog/smoke-private-draft", "/tags/absent", "/categories/absent"]) {
          await request(origin + path, 404, { method });
        }
        const alias = await request(origin + "/smoke-legacy", 308, { method });
        assert.equal(new URL(alias.headers.get("location")!, origin).pathname, article);
      }
      await visibility(origin, true);
      for (const path of ["/search", "/blog?page=2", "/tags", "/categories"]) {
        const response = await request(origin + path);
        assert.match(await response.text(), /smoke-(one|two|three|topic|guides)/);
      }
      for (const path of images) {
        const response = await request(origin + path);
        assert.match(response.headers.get("content-type") ?? "", /^image\//);
        assert.ok((await response.arrayBuffer()).byteLength);
      }
      if (images.length && process.env.PF_VIEWER_TEST === "1") {
        const { checkViewer } = await import(join(process.cwd(), "e2e/article-image-viewer.mjs"));
        await checkViewer(origin, process.env.PF_VIEWER_BASELINE === "1");
        assert.equal(connections, 0, "Image viewer attempted a database connection");
      }
      assert.equal(connections, 0, "A warm reader attempted a database connection");
    }, url.href);
  } finally {
    trap.close();
  }
}

async function check(first: string, second: string) {
  const origins = [first, second];
  const sourcePath = "/absent-legacy";
  await offline([]);
  await assert.rejects(db.execute(sql`update redirects set target_path=target_path where false`));
  for (const origin of origins) await request(origin + sourcePath, 404);
  const redirect = await insertRedirect({ sourcePath, targetPath: "/blog", statusCode: 308 });
  for (const origin of origins) {
    const response = await request(origin + sourcePath, 308);
    assert.equal(new URL(response.headers.get("location")!, origin).pathname, "/blog");
  }
  assert.ok(await deleteRedirectById(redirect.id));
  for (const origin of origins) await request(origin + sourcePath, 404);

  const id = (await readCatalog())?.cards.find(card => card.post.slug === "smoke-three")?.post.id;
  assert.ok(id);
  const key = "posts/" + id + "/inline.png";
  const original = "/api/assets/" + key;
  const variant = "/api/media/v1/480/" + key;
  const image = await sharp({ create: { width: 640, height: 400, channels: 3, background: "blue" } }).png().toBuffer();
  await new LocalStorageProvider().upload({ storageKey: key, buffer: image, mimeType: "image/png" });
  await catalogTransaction(async tx => {
    await tx.execute(sql`insert into assets(id,post_id,storage_provider,storage_key,public_url,original_filename,
      safe_filename,mime_type,file_size_bytes,created_by) values (${randomUUID()},${id},'local',${key},
      ${original},'inline.png','inline.png','image/png',${image.length},'00000000-0000-4000-8000-000000000001')`);
    await tx.execute(sql`update posts set content_html_cache=${'<img src="' + original + '">'} where id=${id}`);
  });
  const before = await request(first + variant);
  const validator = before.headers.get("etag");
  assert.ok(validator);
  const headers = { "If-None-Match": validator };
  await request(second + variant, 304, { headers });
  await catalogTransaction(tx => tx.execute(sql`update posts set content_html_cache=${'<div data-src="' + original + '">Detached</div>'} where id=${id}`));
  for (const origin of origins) for (const path of [original, variant]) await request(origin + path, 404, { headers });

  await catalogTransaction(tx => tx.execute(sql`update posts set content_html_cache=null,
    content_markdown=${"![Inline](" + original + ")"} where id=${id}`));
  for (const origin of origins) await visibility(origin, true);
  assert.ok((await (await request(first + article)).text()).includes(original));
  await request(first + original);
  await request(first + sourcePath, 404);
  await offline([original, variant]);
  await assert.rejects(catalogTransaction(async tx => {
    await tx.execute(sql`update posts set status='draft' where id=${id}`);
    throw Error("fixture rollback");
  }), /fixture rollback/);
  await visibility(second, true);
  await catalogTransaction(tx => tx.execute(sql`update posts set status='unpublished' where id=${id}`));
  for (const origin of origins) {
    await visibility(origin, false);
    await request(origin + variant, 404, { headers });
  }
  await catalogTransaction(tx => tx.execute(sql`update posts set status='published', published_at=now()+interval '1 day' where id=${id}`));
  assert.equal(await readCatalog(), undefined);
  await visibility(second, false);
  await catalogTransaction(tx => tx.execute(sql`update posts set published_at='2025-01-03T00:00:00Z' where id=${id}`));
  await visibility(first, true);
  await request(second + original);
  console.log("Reader HTTP isolation, warm offline reads, redirect fencing and image revocation passed");
}

async function main() {
  assert.ok(!process.env.VERCEL);
  for (const connection of [process.env.DATABASE_URL, process.env.READER_WRITER_URL]) {
    const url = new URL(connection!);
    assert.equal(url.hostname, host);
    assert.equal(url.search, "");
    assert.equal(url.hash, "");
    assert.equal(url.pathname, "/reader_catalog_test");
  }
  assert.equal(process.env.READER_CATALOG_STORE, "fixture");
  assert.equal(process.env.READER_CATALOG, "true");
  assert.equal(process.env.READER_CATALOG_READS, "true");
  const uploads = await mkdtemp(join(tmpdir(), "reader-fixture-"));
  Object.assign(process.env, {
    UPLOAD_LOCAL_DIR: uploads, UPLOAD_PROVIDER: "local", PUBLIC_POSTS_PAGE_SIZE: "2",
    READER_PREPARE_ON_WRITE: "true", READER_INLINE_MEDIA: "true", READER_ARTICLES: "true", READER_REDIRECT_INDEX: "true",
    READER_DISCOVERY: "true", READER_REJECT_PROBES: "true", ANALYTICS_SKIP_CRAWLERS: "true",
  });
  try {
    await withApp(35192, first => withApp(35193, second => check(first, second)));
  } finally {
    await rm(uploads, { recursive: true, force: true });
  }
}

main().finally(closeDb);
