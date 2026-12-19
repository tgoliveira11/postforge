import { secureAuth } from "@/lib/auth/secure-auth";
import { readAdminEmail } from "@/lib/env";

// This showcase has one invited publisher. Never expose the configured address to the client.
export async function POST(request: Request) {
  if (process.env.POSTFORGE_SHOWCASE_DEPLOYMENT !== "1") {
    return secureAuth.routes.register.POST(request);
  }
  const admin = readAdminEmail();
  const body = await request
    .clone()
    .json()
    .catch(() => null);
  if (!admin || typeof body?.email !== "string" || body.email.trim().toLowerCase() !== admin) {
    return Response.json(
      { error: "Registration is reserved for the invited publisher." },
      { status: 403 }
    );
  }
  return secureAuth.routes.register.POST(request);
}
