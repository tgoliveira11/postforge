import { rejectProbe } from "@/lib/reader-probes";
import { NextResponse, type NextRequest } from "next/server";
import { reservedDiscovery } from "@/lib/showcase-idle";
import {
  buildMiddlewareConfigFromUi,
  createSecureAuthMiddleware,
} from "@tgoliveira/secure-auth/next/middleware";
import { secureAuth } from "@/lib/auth/secure-auth";

const nextAuthSecret = process.env.NEXTAUTH_SECRET;

if (!nextAuthSecret) {
  throw new Error("NEXTAUTH_SECRET is required for secure-auth proxy");
}

const secureProxy = createSecureAuthMiddleware({
  ...buildMiddlewareConfigFromUi(secureAuth.uiConfig, nextAuthSecret),
});

export function proxy(request: NextRequest) {
  if ((request.method === "GET" || request.method === "HEAD") &&
      (reservedDiscovery(request.nextUrl.pathname) || rejectProbe(request.nextUrl.pathname))) {
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  return secureProxy(request);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
