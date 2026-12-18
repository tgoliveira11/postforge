import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { z } from "zod";

const metrics = z.object({
  summary: z.array(z.object({
    route: z.string(),
    vercel_function_invocation_fot_total_bytes_sum: z.number().int().nonnegative(),
  })),
  meta: z.object({
    effectiveTimeRange: z.object({ start: z.iso.datetime(), end: z.iso.datetime() }).optional(),
  }).optional(),
});
const service = z.object({ product: z.string(), name: z.string(), cost: z.number() });

function category(route: string) {
  if (/^\/api\/assets(?:\/|$)/.test(route)) return "originalAssets";
  if (/^\/api\/media(?:\/|$)/.test(route)) return "derivatives";
  if (/^\/admin\/posts\/[^/]+\/edit\/?$/.test(route)) return "editor";
  if (/^\/admin(?:\/|$)/.test(route)) return "otherAdmin";
  if (/^\/api(?:\/|$)/.test(route)) return "otherApi";
  if (route === "/") return "home";
  if (/^\/blog(?:\/|$)/.test(route)) return "blog";
  return "other";
}

export function transferReport(data: unknown, views?: number) {
  const parsed = metrics.parse(data);
  const bytes = { originalAssets: 0, derivatives: 0, editor: 0, otherAdmin: 0, otherApi: 0, home: 0, blog: 0, other: 0 };
  for (const row of parsed.summary) bytes[category(row.route)] += row.vercel_function_invocation_fot_total_bytes_sum;
  const totals = { ...bytes, total: Object.values(bytes).reduce((sum, count) => sum + count, 0) };
  if (views !== undefined && (!Number.isSafeInteger(views) || views < 1)) throw new Error("Invalid view count.");
  return {
    effectiveTimeRange: parsed.meta?.effectiveTimeRange,
    returnedRoutes: parsed.summary.length,
    possiblyTruncated: parsed.summary.length >= 100,
    bytes: totals,
    views,
    bytesPerThousandViews: views ? Object.fromEntries(Object.entries(totals)
      .map(([key, count]) => [key, Math.round(count * 1000 / views)])) : undefined,
  };
}

// Vercel returns nested billing groups for the whole scope. Never print the raw response.
export function billingReport(data: unknown, project: string) {
  const matches: unknown[] = [];
  function visit(value: unknown) {
    if (!value || typeof value !== "object") return;
    const row = value as Record<string, unknown>;
    if (Array.isArray(row.services) && (row.name === project || row.project === project)) {
      matches.push(...row.services);
      return;
    }
    for (const child of Object.values(row)) visit(child);
  }
  visit(data);
  if (!matches.length) return null;
  const services = z.array(service).parse(matches);
  const total = services.reduce((sum, item) => sum + item.cost, 0);
  return { total, services };
}

function query(args: string[]): unknown {
  const stdout = execFileSync("vercel", [...args, "--json"], {
    encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 60000, maxBuffer: 16 * 1024 * 1024,
  });
  return JSON.parse(stdout);
}

function main() {
  const { values } = parseArgs({ options: { project: { type: "string" }, views: { type: "string" } } });
  const project = values.project ?? process.env.VERCEL_PROJECT_NAME ??
    JSON.parse(readFileSync(".vercel/project.json", "utf8")).projectName;
  if (typeof project !== "string" || !/^[a-z0-9][a-z0-9._-]{0,99}$/.test(project)) throw new Error();
  const transfer = transferReport(query([
    "metrics", "vercel.function_invocation.fot_total_bytes", "-p", project, "-e", "production",
    "--since", "7d", "--granularity", "1d", "--group-by", "route", "--limit", "100",
  ]), values.views === undefined ? undefined : Number(values.views));
  let billing = null;
  try {
    billing = billingReport(query(["billing", "usage", "--group-by", "project", "--since", "30d"]), project);
  } catch {
    // Missing billing access must not expose the CLI error, environment or other projects.
  }
  console.log(JSON.stringify({ project, productionTransfer7d: transfer, projectBilling30d: billing }, null, 2));
  if (!billing) {
    console.error("Billing unavailable. Verify billing access and the exact project name.");
    process.exitCode = 2;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch {
    console.error("Cannot report metrics. Verify Vercel CLI authentication, --project <name> and optional --views <positive integer>.");
    process.exitCode = 1;
  }
}
