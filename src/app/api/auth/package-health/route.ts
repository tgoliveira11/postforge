import { secureAuth } from "@/lib/auth/secure-auth";

export async function GET() {
  const response = await secureAuth.routes.health.GET();
  if (response.ok) return response;

  // Older Secure Auth releases return database diagnostics in their error body.
  await response.body?.cancel();
  return Response.json(
    { ok: false, database: { ready: false, error: "Database unavailable" } },
    { status: 503 },
  );
}
