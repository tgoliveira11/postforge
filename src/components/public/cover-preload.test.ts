import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { afterCoverPaint } from "./cover-preload";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("requestAnimationFrame", (callback: () => void) => setTimeout(callback, 16));
  vi.stubGlobal("cancelAnimationFrame", clearTimeout);
});

function fixture(complete = true, naturalWidth = 768) {
  const image = Object.assign(new EventTarget(), { complete, naturalWidth, isConnected: true });
  const run = vi.fn();
  const cancel = afterCoverPaint(image as HTMLImageElement, run);
  return { image, run, cancel };
}

it.each([true, false])("leaves a paint opportunity after load (complete=%s)", complete => {
  const { image, run } = fixture(complete);
  if (!complete) {
    vi.advanceTimersByTime(64);
    image.complete = true;
    image.dispatchEvent(new Event("load"));
  }
  vi.advanceTimersByTime(16);
  expect(run).not.toHaveBeenCalled();
  vi.advanceTimersByTime(16);
  expect(run).toHaveBeenCalledOnce();
});

it("skips broken, detached and unmounted covers", () => {
  const broken = fixture(true, 0);
  const detached = fixture();
  const pending = fixture(false);
  const scheduled = fixture();
  pending.cancel();
  pending.image.complete = true;
  pending.image.dispatchEvent(new Event("load"));
  vi.advanceTimersByTime(16);
  scheduled.cancel();
  detached.image.isConnected = false;
  vi.runAllTimers();
  for (const { run } of [broken, detached, pending, scheduled]) expect(run).not.toHaveBeenCalled();
});
