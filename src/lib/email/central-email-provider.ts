import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import type { EmailProvider } from "@tgoliveira/secure-auth/email";

const endpoint = "https://outpost-server.vercel.app/api/v1/messages";
const unavailable = () => new Error("Central account email unavailable");
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export function createCentralEmailProvider(): EmailProvider {
  return {
    async send({ to, subject, html, text }) {
      const key = process.env.OUTPOST_SERVER_KEY;
      const eventKey = process.env.OUTPOST_EVENT_KEY;
      if (process.env.VERCEL_ENV !== "production" ||
          !key || !/^sa_[\w-]{32}$/.test(key) ||
          !eventKey || !/^[\w-]{43,128}$/.test(eventKey) || key === eventKey) {
        throw unavailable();
      }
      // One authentication link is one occurrence. Distinct notices can have identical text.
      const link = (text ?? "").match(/[?&]token=([A-Za-z0-9_-]{43})(?![A-Za-z0-9_-])/);
      const id = createHmac("sha256", eventKey)
        .update(JSON.stringify(["secure-auth/v1", to, subject, link?.[1] ?? randomUUID()]))
        .digest("hex");
      const body = JSON.stringify({
        kind: "raw", to, subject, html, text, expiresAt: new Date(Date.now() + 300_000).toISOString(),
      });
      try {
        const response = await fetch(endpoint, {
          method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + key, "Idempotency-Key": id },
          body,
        });
        if (response.status !== 202 && response.status !== 200) {
          await response.body?.cancel();
          throw unavailable();
        }
        const receipt = await response.json();
        if (!uuid.test(receipt.messageId) || !uuid.test(receipt.correlationId) ||
            (response.status === 202 ? receipt.state !== "queued" : receipt.deduplicated !== true)) {
          throw unavailable();
        }
      } catch {
        // Never retry through a second transport or expose provider/request details.
        throw unavailable();
      }
    },
  };
}
