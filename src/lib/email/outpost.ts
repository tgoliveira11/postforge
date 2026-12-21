import { createOutpost } from "@tgoliveira/outpost";
import { ResendEmailProvider } from "@tgoliveira/outpost/adapters";
import {
  DrizzleApiKeyRepository,
  DrizzleAuditRepository,
  DrizzleOutboxRepository,
  DrizzleSuppressionRepository,
  DrizzleWebhookEventRepository,
  type OutpostDb,
} from "@tgoliveira/outpost/drizzle";
import { db } from "@/db/get-db";
import { readEmailFrom, readEnv, readResendApiKey } from "@/lib/env";

let outpost: ReturnType<typeof createOutpost> | undefined;

export function getOutpost() {
  // Also guard the standalone CLI and any direct calls, before accessing the pool.
  if (readEnv("POSTFORGE_SHOWCASE_DEPLOYMENT") === "1") {
    throw new Error("Embedded Outpost is disabled on the hosted Showcase");
  }
  if (outpost) return outpost;

  const apiKey = readResendApiKey();
  const from = readEmailFrom();
  if (!apiKey || !from) {
    throw new Error("RESEND_API_KEY and EMAIL_FROM are required for Outpost");
  }

  const recipientHmacKey = readEnv("OUTPOST_RECIPIENT_HMAC_KEY");
  const encryptionKey = readEnv("OUTPOST_ENCRYPTION_KEY");
  if (!recipientHmacKey || recipientHmacKey.length < 32) {
    throw new Error("OUTPOST_RECIPIENT_HMAC_KEY must have at least 32 characters");
  }
  if (!encryptionKey || !/^[a-f0-9]{64}$/i.test(encryptionKey)) {
    throw new Error("OUTPOST_ENCRYPTION_KEY must be a 64-character hex key");
  }

  // Outpost repositories use these table definitions directly, not db.query.
  const outpostDb = db as unknown as OutpostDb;
  outpost = createOutpost({
    repositories: {
      outbox: new DrizzleOutboxRepository(outpostDb),
      suppressions: new DrizzleSuppressionRepository(outpostDb),
      audit: new DrizzleAuditRepository(outpostDb),
      apiKeys: new DrizzleApiKeyRepository(outpostDb),
      webhookEvents: new DrizzleWebhookEventRepository(outpostDb),
    },
    providers: [new ResendEmailProvider({ apiKey, from })],
    recipientHmacKey,
    encryption: { mode: "symmetric", key: Buffer.from(encryptionKey, "hex") },
  });
  return outpost;
}
