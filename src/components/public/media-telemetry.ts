const managedImage = /^\/api\/(?:assets|media\/v1\/(?:480|768|1200))\/posts\/[\w-]+\/[\w.-]+$/;
const observed = new WeakSet<Window>();

type Resource = Pick<PerformanceResourceTiming, "name" | "initiatorType" | "transferSize" | "encodedBodySize"> & {
  workerStart?: number;
  serverTiming?: readonly Pick<PerformanceServerTiming, "name" | "description">[];
};

export function summarizeMedia(entries: Resource[], origin: string) {
  const totals = {
    media_worker: 0, media_count: 0, media_transfer_bytes: 0, media_encoded_bytes: 0, media_local: 0,
    media_stored: 0, media_generated: 0, media_memory: 0, media_revalidated: 0,
    media_original: 0, media_unknown: 0,
  };
  for (const entry of entries) {
    if ((entry.initiatorType !== "img" && entry.initiatorType !== "link") || !entry.name.startsWith(origin + "/api/")) continue;
    const url = new URL(entry.name);
    if (!managedImage.test(url.pathname) || (url.search && !/^\?dpl=[\w-]+$/.test(url.search))) continue;
    totals.media_count++;
    const { transferSize, encodedBodySize } = entry;
    if (Number.isSafeInteger(transferSize) && transferSize > 0) totals.media_transfer_bytes += transferSize;
    if (Number.isSafeInteger(encodedBodySize) && encodedBodySize > 0) {
      totals.media_encoded_bytes += encodedBodySize;
      if (transferSize === 0) {
        if (entry.workerStart && entry.workerStart > 0) totals.media_worker++;
        else totals.media_local++;
      }
    }

    const path = entry.serverTiming?.find(metric => metric.name === "media")?.description;
    switch (path) {
      case "stored": case "generated": case "memory": case "revalidated": case "original":
        totals[`media_${path}`]++;
        break;
      default:
        totals.media_unknown++;
    }
  }
  return totals.media_count ? totals : null;
}

export function listenForMediaDelivery(
  browser: Window,
  isPublic: (path: string) => boolean,
  emit: (fields: NonNullable<ReturnType<typeof summarizeMedia>>) => void,
) {
  const onHide = () => {
    if (observed.has(browser)) return;
    observed.add(browser);
    const { performance, location } = browser;
    if (!isPublic(location.pathname) || !performance?.getEntriesByType) return;
    const navigation = performance.getEntriesByType("navigation")[0];
    if (!navigation || !isPublic(new URL(navigation.name).pathname)) return;
    const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
    const fields = summarizeMedia(resources, location.origin);
    if (fields) emit(fields);
  };
  browser.addEventListener("pagehide", onHide, { once: true });
  return () => browser.removeEventListener("pagehide", onHide);
}
