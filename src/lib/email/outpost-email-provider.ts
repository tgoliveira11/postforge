import "server-only";
import { after } from "next/server";

import type { EmailProvider } from "@tgoliveira/secure-auth/email";

export function createOutpostEmailProvider(): EmailProvider {
  return {
    async send({ to, subject, html, text }) {
      const { getOutpost } = await import("./outpost");
      const outpost = getOutpost();
      await outpost.send({ to, subject, html, text, idempotencyKey: crypto.randomUUID() });
      // Dispatch after the response. Cron recovers interrupted or delayed jobs.
      if (process.env.POSTFORGE_SHOWCASE_DEPLOYMENT === "1" && process.env.VERCEL_ENV === "production") {
        after(async () => {
          try {
            await outpost.send_worker.tick();
          } catch {
            console.error("Outpost dispatch interrupted. A scheduled worker will retry.");
          }
        });
      }
    },
  };
}
