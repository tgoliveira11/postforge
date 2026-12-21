import { measureSql } from "@/lib/showcase-idle";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && measureSql()) {
    (await import("./db/showcase-metrics")).installMetrics();
  }
}
