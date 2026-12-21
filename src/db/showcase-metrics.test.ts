import { EventEmitter } from "node:events";
import type { IncomingMessage, ServerResponse } from "node:http";
import { expect, it, vi } from "vitest";
import { family, installMetrics, logQuery, observe, recordCache } from "./showcase-metrics";

it("reports only normalized request counts and isolates concurrent requests", async () => {
  const output = vi.spyOn(console, "info").mockImplementation(() => {});
  installMetrics();
  installMetrics();
  await Promise.all(["/blog/private", "/search?q=private"].map(async (url, i) => {
    const response = new EventEmitter() as ServerResponse;
    response.statusCode = 200;
    observe({ request: {url, headers: {}, method: "GET"} as IncomingMessage, response });
    await Promise.resolve();
    if (i) logQuery("UPDATE private");
    logQuery("SELECT private");
    recordCache(!i);
    response.emit("finish");
  }));
  const results = output.mock.calls.map(([s]) => JSON.parse(s));
  output.mockRestore();
  expect(JSON.stringify(results)).not.toContain("private");
  expect(results).toMatchObject([
    {route:"blog", reads:1, writesOrOther:0, hits:1},
    {route:"/search", reads:1, writesOrOther:1, misses:1},
  ]);
  expect(family("/admin/private")).toBe("other");
});
