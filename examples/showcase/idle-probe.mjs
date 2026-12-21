// Local only. Requires the four demo articles and the redirect from the audit.
import assert from "node:assert/strict";
import { request } from "node:http";

export function probe(port, path, method = "GET") {
  return new Promise((resolve, reject) => {
    const req = request({
      hostname: "127.0.0.1", port, path, method,
      headers: { host: "127.0.0.1:3011" },
    }, res => {
      const data = [];
      res.on("data", chunk => data.push(chunk));
      res.on("end", () => resolve({
        status: res.statusCode, body: Buffer.concat(data).toString(),
        location: res.headers.location, type: res.headers["content-type"],
      }));
    });
    req.on("error", reject);
    req.end();
  });
}

const discovery = "/.well-known/oauth-protected-resource/api/mcp";
const cases = [
  [discovery,404], ["/api/mcp",401,"POST"], ["/api/mcp",405],
  ["/unknown-example",404], ["/another-miss",404], ["/old-post",308],
  ["/",200], ["/blog",200], ["/blog/brief-to-feed",200],
  ["/blog/editing-desk",200], ["/search?q=Markdown",200],
  ["/tags",200], ["/categories",200], ["/rss.xml",200], ["/sitemap.xml",200],
  ["/mcp/postforge-publisher",200], ["/llms.txt",200],
];

if (import.meta.main) {
  for (const [path, status, method] of cases.slice(0,3)) {
    assert.equal((await probe(3013,path,method)).status, status, path);
  }
  for (let i = 0; i < 101; i++) {
    for (const [path, status, method] of cases) {
      const responses = await Promise.all([3011,3012].map(port => probe(port,path,method)));
      for (const res of responses) {
        assert.equal(res.status, status, path);
        if (path === "/old-post") assert.equal(res.location, "/blog");
      }
      const links = res => [...res.body.matchAll(/(?:href|src)="([^"]+)"/g)].map(m => m[1]).filter(url => !url.startsWith("/_next/"));
      if (path !== discovery) {
        // Next can stream metadata before or after the body.
        assert.deepEqual(links(responses[0]).sort(), links(responses[1]).sort(), path);
        const anchors = res => [...res.body.matchAll(/<a [^>]*href="([^"]+)"/g)].map(m => m[1]);
        assert.deepEqual(anchors(responses[0]), anchors(responses[1]), path);
      }
      if (path === "/") {
        const images = links(responses[0]).filter(src => src.startsWith("/api/"));
        assert.equal(images.length, 4);
        for (const image of images) {
          const covers = await Promise.all([3011,3012].map(port => probe(port,image)));
          for (const cover of covers) assert.match(cover.type, /^image\//);
        }
      }
    }
  }
  console.log("Passed offline checks and 101 paired rounds.");
}
