import { recordCache } from "./showcase-metrics";

// One slot per loader, never keyed by user input. Expiry starts before I/O.
// No stale-while-revalidate, timers or background reads.
export function snapshot<T>(load: () => Promise<T>) {
  let entry: { until: number; pending: Promise<T> } | undefined;
  return {
    clear() { entry = undefined; },
    read() {
      const now = Date.now();
      if (entry && now < entry.until) {
        recordCache(true);
        return entry.pending;
      }
      recordCache(false);
      const pending = load();
      entry = { until: now + 4000, pending };
      pending.catch(() => {
        if (entry?.pending === pending) entry = undefined;
      });
      return pending;
    },
  };
}
