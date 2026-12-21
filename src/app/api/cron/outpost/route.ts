// Reserve the retired URL so stale callers cannot reach the database-backed legacy redirect lookup.
export const dynamic = "force-static";

export function GET() {
  return new Response(null, { status: 404 });
}
