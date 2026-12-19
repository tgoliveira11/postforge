import { z } from "zod";
import { requireAdminApiSession } from "@/modules/admin/authorization";
import { ForbiddenError } from "@/lib/errors";
import { adminKeyService, articleMcpEnabled, trustedOrigin } from "@/app/admin/article-mcp/access";

const input = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("create"),
    name: z.string().trim().min(1).max(100),
    expiryDays: z.union([z.number().int().min(1).max(365), z.literal("never")]),
    scopes: z.array(z.enum(["articles:assets", "articles:taxonomy", "articles:publish"])).max(3).default([]),
  }),
  z.strictObject({ action: z.literal("revoke"), keyId: z.uuid() }),
]);

function reply(status: number, body: object = {}) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  if (!trustedOrigin(request.headers.get("origin")) || request.headers.has("authorization")) return reply(403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return reply(415);
  try {
    const { user } = await requireAdminApiSession();
    const service = await adminKeyService(user.id);
    if (!service) return reply(403);
    const parsed = input.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return reply(400);
    const data = parsed.data;
    if (data.action === "revoke") {
      const keys = await service.listKeys();
      if (!keys.some((key) => key.id === data.keyId && key.scopes.includes("articles:write"))) return reply(404);
      await service.revokeKey(data.keyId, user.id);
      return reply(200);
    }
    if (!articleMcpEnabled() || !service.isEnabled()) return reply(403);
    const { rawKey } = await service.createKey({
      name: data.name,
      scopes: ["articles:write", ...new Set(data.scopes)],
      expiryDays: data.expiryDays === "never" ? null : data.expiryDays,
      createdBy: user.id,
    });
    return reply(201, { rawKey });
  } catch (error) {
    return reply(error instanceof ForbiddenError ? 403 : 500);
  }
}
