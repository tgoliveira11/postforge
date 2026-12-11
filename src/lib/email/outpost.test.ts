import { afterAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { closeDb, db } from "@/db/get-db";
import { outpostOutbox } from "@/db/schema";
import { createEmailProvider } from "./email-provider-factory";
import { getOutpost } from "./outpost";

describe.skipIf(process.env.TEST_OUTPOST_DATABASE !== "1")("Outpost email with PostgreSQL", () => {
  afterAll(closeDb);

  it("persists encrypted email and delivers it on the next worker tick", async () => {
    const host = new URL(process.env.DATABASE_URL ?? "").hostname;
    expect(["localhost", "127.0.0.1"]).toContain(host);
    expect(await db.select({ id: outpostOutbox.id }).from(outpostOutbox).limit(1)).toEqual([]);
    vi.stubEnv("EMAIL_PROVIDER", "outpost");
    vi.stubEnv("EMAIL_FROM", "PostForge <sender@example.com>");
    vi.stubEnv("RESEND_API_KEY", "fixture");
    vi.stubEnv("OUTPOST_RECIPIENT_HMAC_KEY", "fixture-hmac-key-at-least-32-characters");
    vi.stubEnv("OUTPOST_ENCRYPTION_KEY", "a1".repeat(32));
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ id: "resend-fixture" }));
    vi.stubGlobal("fetch", fetchMock);
    const subject = `PostForge fixture ${crypto.randomUUID()}`;
    try {
      await createEmailProvider().send({
        to: "reader@example.com",
        subject,
        html: "<p>private reset link</p>",
        text: "private reset link",
      });
      const [queued] = await db.select().from(outpostOutbox).where(eq(outpostOutbox.subject, subject));
      expect(queued?.state).toBe("queued");
      expect(JSON.stringify(queued)).toContain("aes-256-gcm");
      expect(JSON.stringify(queued)).not.toContain("private reset link");
      expect(JSON.stringify(queued)).not.toContain("reader@example.com");
      expect(fetchMock).not.toHaveBeenCalled();

      await getOutpost().send_worker.tick();
      const [sent] = await db.select().from(outpostOutbox).where(eq(outpostOutbox.subject, subject));
      expect(sent?.state).toBe("sent");
      expect(await getOutpost().retention_worker.tick()).toMatchObject({ operationalProcessed: 0 });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
        to: "reader@example.com",
        subject,
      });
    } finally {
      await db.delete(outpostOutbox).where(eq(outpostOutbox.subject, subject));
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });
});
