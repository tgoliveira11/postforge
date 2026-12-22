import { NextResponse } from "next/server";
import { requireAdminApiSession } from "@/modules/admin/authorization";
import { getAssetDeliveryRecord, readAssetForDelivery } from "@/modules/assets/assets.service";

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

export const dynamic = "force-dynamic";

const cacheControl = "private, no-store";

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const record = await getAssetDeliveryRecord((await params).path);
    if (record) {
      if (!record.published || !record.referenced) await requireAdminApiSession();
      const content = await readAssetForDelivery(record.asset);

      return new NextResponse(Buffer.isBuffer(content) ? new Uint8Array(content) : content, {
        headers: {
          "Content-Type": record.asset.mimeType,
          "Cache-Control": cacheControl,
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
  } catch {
    // Keep unpublished and missing asset responses indistinguishable.
  }
  return new NextResponse("Not found", {
    status: 404,
    headers: { "Cache-Control": cacheControl },
  });
}
