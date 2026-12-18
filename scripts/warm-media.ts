import { parseArgs } from "node:util";
import { load } from "cheerio";

async function main() {
  const { values } = parseArgs({ options: {
    origin: { type: "string" }, apply: { type: "boolean" },
    offset: { type: "string", default: "0" }, limit: { type: "string", default: "300" },
  } });
  const origin = new URL(values.origin ?? "");
  const start = Number(values.offset), limit = Number(values.limit);
  if (origin.href !== origin.origin + "/" || origin.protocol !== "https:" ||
      !Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 300) {
    throw new Error("Supply a bare HTTPS origin, non-negative offset and limit of 1–300");
  }
  async function read(path: string) {
    const url = new URL(path, origin);
    if (url.origin !== origin.origin) throw new Error("Unexpected host");
    const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return response;
  }
  const xml = load(await (await read("/sitemap.xml")).text(), { xml: true });
  const pages = new Set(["/"]);
  for (const item of xml("loc").toArray()) {
    const url = new URL(xml(item).text(), origin);
    url.pathname = url.pathname.replace("/api/media/v1/social/", "/api/assets/");
        if (url.origin === origin.origin && /^\/blog\/[\w-]+$/.test(url.pathname)) pages.add(url.pathname);
  }
  const images = new Set<string>();
  const counts = { pages: 0, pageErrors: 0, webp: 0, jpeg: 0, original: 0, failed: 0, bytes: 0 };
  for (const page of Array.from(pages).slice(start, start + limit)) {
    try {
      const $ = load(await (await read(page)).text());
      for (const element of $("img[src],meta[property='og:image']").toArray()) {
        const url = new URL($(element).attr("src") || $(element).attr("content") || "/", origin);
        url.pathname = url.pathname.replace("/api/media/v1/social/", "/api/assets/");
        if (url.origin === origin.origin && /^\/api\/assets\/posts\/[\w-]+\/[\w.-]+$/.test(url.pathname)) {
          images.add(url.pathname.slice("/api/assets/".length));
        }
      }
      counts.pages++;
    } catch { counts.pageErrors++; console.error("Failed page index", Array.from(pages).indexOf(page)); }
  }
  if (values.apply) {
    for (const key of images) {
      for (const width of [768, 480, 1200, "social"]) {
        try {
          const response = await read("/api/media/v1/" + width + "/" + key);
          const bytes = Buffer.from(await response.arrayBuffer());
          if (response.headers.get("x-media-cache") === "original") counts.original++;
          else if (width === "social" && response.headers.get("content-type") === "image/jpeg" && bytes.readUInt16BE() === 0xffd8) counts.jpeg++;
          else if (width !== "social" && response.headers.get("content-type") === "image/webp" && bytes.toString("ascii", 8, 12) === "WEBP") counts.webp++;
          else throw new Error("Unexpected media");
          counts.bytes += bytes.length;
        } catch { counts.failed++; console.error("Failed variant", key, width); }
      }
    }
  }
  console.log(JSON.stringify({ apply: Boolean(values.apply), discoveredPages: pages.size, images: images.size, ...counts }));
  if (counts.failed || counts.pageErrors || counts.original) process.exitCode = 1;
}
main().catch(() => { console.error("Check the HTTPS origin, sitemap and batch arguments."); process.exitCode = 1; });
