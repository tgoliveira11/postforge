import { describe, expect, it, vi } from "vitest";
import { listenForMediaDelivery, summarizeMedia } from "./media-telemetry";

const origin = "https://example.org";
const image = {
  name: origin + "/api/media/v1/768/posts/secret/image.jpg?dpl=dpl_example",
  initiatorType: "img", transferSize: 100, encodedBodySize: 80,
};

describe("public media telemetry", () => {
  it("counts only managed image timings and never forwards raw labels or URLs", () => {
    const entries = ["stored", "generated", "memory", "revalidated", "original", "secret"].map(description => ({
      ...image, serverTiming: [{ name: "media", description }],
    }));
    expect(summarizeMedia([
      ...entries,
      { ...image, initiatorType: "link", workerStart: 20, transferSize: 0 },
      { ...image, transferSize: 0, name: origin + "/api/assets/posts/secret/image.jpg" },
      { ...image, name: image.name.replace(origin, origin + ".evil") },
      { ...image, name: image.name.replace("/api/media", "/admin/media") },
      { ...image, name: image.name + "&token=secret" },
      { ...image, initiatorType: "fetch" },
    ], origin)).toEqual({
      media_worker: 1, media_count: 8, media_transfer_bytes: 600, media_encoded_bytes: 640, media_local: 1,
      media_stored: 1, media_generated: 1, media_memory: 1, media_revalidated: 1,
      media_original: 1, media_unknown: 3,
    });
    expect(summarizeMedia([], origin)).toBeNull();
  });

  it.each([["/", "/", 1], ["/admin", "/", 0], ["/", "/admin", 0]] as const)(
    "emits at most once from %s to %s, even after remount",
    (initial, pathname, expected) => {
      const browser = Object.assign(new EventTarget(), {
        location: { origin, pathname },
        performance: { getEntriesByType: (type: string) =>
          type === "navigation" ? [{ name: origin + initial }] : [image] },
      }) as unknown as Window;
      const emit = vi.fn();
      const mount = () => listenForMediaDelivery(browser, path => path === "/", emit);
      mount()();
      browser.dispatchEvent(new Event("pagehide"));
      expect(emit).not.toHaveBeenCalled();
      for (let i = 0; i < 2; i++) {
        mount();
        browser.dispatchEvent(new Event("pagehide"));
      }
      expect(emit).toHaveBeenCalledTimes(expected);
    },
  );
});
