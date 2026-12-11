import "server-only";

import type { EmailProvider } from "@tgoliveira/secure-auth/email";

export function createOutpostEmailProvider(): EmailProvider {
  return {
    async send({ to, subject, html, text }) {
      const { getOutpost } = await import("./outpost");
      await getOutpost().send({ to, subject, html, text, idempotencyKey: crypto.randomUUID() });
    },
  };
}
