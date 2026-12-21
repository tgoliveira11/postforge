// Use only with the disposable four-article database. Deliberately bypasses
// invalidation to test another instance after a failed notification.
import postgres from "postgres";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { setTimeout as pause } from "node:timers/promises";
import { probe } from "./idle-probe.mjs";

const url = process.env.DEMO_DATABASE_URL ?? "";
assert.match(url, /^postgres:\/\/postforge_demo:[a-zA-Z0-9_-]+@127\.0\.0\.1:55439\/postforge_demo_test$/);
const sql = postgres(url);
const ports = [3012,3014];
const original = "brief-to-feed";
const renamed = "idle-synthetic";
const source = "/idle-" + randomUUID();
const [post] = await sql`select p.id,p.published_at,p.title,p.status,a.public_url from posts p
  join assets a on p.cover_asset_id=a.id where p.slug=${original}`;
assert.equal(post?.status, "published");
async function verify(slug, visible) {
  for (const port of ports) {
    const article = await probe(port,"/blog/"+slug);
    assert.equal(article.status,visible ? 200 : 404, slug);
    if (visible) assert.ok(article.body.includes("IdleSynthetic"));
    for (const path of ["/", "/blog", "/search?q=IdleSynthetic", "/rss.xml", "/sitemap.xml", "/llms.txt", "/llms-full.txt"]) {
      const res = await probe(port,path);
      assert.equal(res.status,200,path);
      assert.equal(res.body.includes("/blog/"+slug),visible,path);
    }
    assert.equal((await probe(port,post.public_url)).status,visible ? 200 : 404,"cover");
  }
}
try {
  assert.equal((await probe(3014,source)).status,404);
  await sql`insert into redirects(source_path,target_path) values(${source},'/blog')`;
  await sql`update posts set status='draft', title='IdleSynthetic' where id=${post.id}`;
  await verify(original,false);
  await sql`update posts set status='published', published_at=now()+interval '1 hour' where id=${post.id}`;
  await verify(original,false);
  await sql`update posts set published_at=now() where id=${post.id}`;
  await verify(original,true);
  await sql`update posts set slug=${renamed} where id=${post.id}`;
  await verify(renamed,true);
  assert.equal((await probe(3014,"/blog/"+original)).status,404);
  await sql`update posts set status='unpublished' where id=${post.id}`;
  await verify(renamed,false);
  await pause(4100);
  assert.equal((await probe(3014,source)).status,308);
  await sql`delete from redirects where source_path=${source}`;
  assert.equal((await probe(3014,source)).status,404);
  console.log("Passed visibility and redirect checks across two processes.");
} finally {
  await sql`delete from redirects where source_path=${source}`;
  await sql`update posts set slug=${original},title=${post.title},status='published',published_at=${post.published_at} where id=${post.id}`;
  await sql.end();
}
