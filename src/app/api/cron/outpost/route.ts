import { timingSafeEqual } from "node:crypto";
import { getOutpost } from "@/lib/email/outpost";
import { readEnv } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (readEnv("POSTFORGE_SHOWCASE_DEPLOYMENT") !== "1") return new Response(null, { status: 404 });
  const central = readEnv("EMAIL_PROVIDER") === "outpost-server";
  if (central) return new Response(null, { status: 404 });
  const key = readEnv("CRON_SECRET");
  const received = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${key}`);
  if (!key || received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return new Response(null, { status: 401 });
  }
  if (!central && readEnv("EMAIL_PROVIDER") !== "outpost") return new Response(null, { status: 503 });

  const outpost = getOutpost();
  const { claimed } = await outpost.send_worker.tick();
  const { operationalProcessed } = await outpost.retention_worker.tick();
  return Response.json(
    { claimed, purged: operationalProcessed },
    {
      headers: { "Cache-Control": "private, no-store" },
    }
  );
}
