import { AsyncLocalStorage } from "node:async_hooks";
import { channel } from "node:diagnostics_channel";
import type { IncomingMessage, ServerResponse } from "node:http";

type Counts = { reads: number; writesOrOther: number; hits: number; misses: number; firstMs: number | null; start: number };
const runtime = globalThis as typeof globalThis & { pfMetrics?: AsyncLocalStorage<Counts> };

export function family(path: string) {
  const key = path.split("?")[0];
  if (["/", "/blog", "/search", "/api/mcp", "/mcp/postforge-publisher",
    "/rss.xml", "/sitemap.xml", "/llms.txt", "/llms-full.txt"].includes(key)) return key;
  return key.match(/^\/(blog|tags|categories|api\/media|api\/assets|\.well-known)(?:\/|$)/)?.[1] ?? "other";
}

export function observe({ request, response }: {request: IncomingMessage; response: ServerResponse}) {
  const counts: Counts = { start: performance.now(), firstMs: null, reads: 0, writesOrOther: 0, hits: 0, misses: 0 };
  runtime.pfMetrics?.enterWith(counts);
  const route = family(request.url ?? "");
  const method = /^(GET|HEAD|POST|PUT|DELETE|PATCH|OPTIONS)$/.test(request.method ?? "") ? request.method : "other";
  const origin = request.headers["next-router-prefetch"] ? "prefetch" :
    request.headers.rsc ? "rsc" : request.headers["sec-fetch-mode"] === "navigate" ? "navigation" : "other";
  response.once("finish", () => {
    const { start, ...metrics } = counts;
    console.info(JSON.stringify({ event: "showcase.sql", utc: new Date().toISOString(),
      route, method, origin, status: response.statusCode, ...metrics, durationMs: Math.round(performance.now() - start) }));
  });
}

export function installMetrics() {
  if (runtime.pfMetrics) return;
  runtime.pfMetrics = new AsyncLocalStorage<Counts>();
  channel("http.server.request.start").subscribe(message => observe(message as Parameters<typeof observe>[0]));
}

export function recordCache(hit: boolean) {
  const counts = runtime.pfMetrics?.getStore();
  if (counts) counts[hit ? "hits" : "misses"]++;
}

export function logQuery(query: string) {
  const counts = runtime.pfMetrics?.getStore();
  if (!counts) return;
  counts.firstMs ??= Math.round(performance.now() - counts.start);
  counts[/^\s*select\b/i.test(query) ? "reads" : "writesOrOther"]++;
}
