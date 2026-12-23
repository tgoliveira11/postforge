import type { NextConfig } from "next";
import { getSecurityHeaders } from "./src/lib/security/http-security-headers";

const hostedShowcase = process.env.POSTFORGE_SHOWCASE_DEPLOYMENT === "1";

const nextConfig: NextConfig = {
  // The existing admin guards use forbidden() for pending and non-admin sessions.
  experimental: { authInterrupts: true },
  ...(hostedShowcase && {
    outputFileTracingIncludes: { "/api/**": ["./showcase/media/**/*"] },
  }),
  async redirects() {
    if (!hostedShowcase) return [];
    return [
      { source: "/categories/automacao", destination: "/categories/automation", permanent: true },
      { source: "/categories/escrita", destination: "/categories/writing", permanent: true },
      { source: "/categories/migracao", destination: "/categories/migration", permanent: true },
      { source: "/categories/distribuicao", destination: "/categories/distribution", permanent: true },
      { source: "/tags/imagens", destination: "/tags/images", permanent: true },
    ];
  },
  transpilePackages: ["next-auth"],
  serverExternalPackages: ["postgres", "bcryptjs", "@simplewebauthn/server"],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.public.blob.vercel-storage.com",
      },
      {
        protocol: "https",
        hostname: "*.blob.vercel-storage.com",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/blog-cover-worker.js",
        headers: [
          { key: "Cache-Control", value: "no-store" },
          { key: "Service-Worker-Allowed", value: "/blog" },
          { key: "Content-Security-Policy", value: "default-src 'none'; connect-src 'self'; script-src 'self'" },
        ],
      },
      { source: "/:path*", headers: getSecurityHeaders() },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/login",
          has: [
            {
              type: "header",
              key: "content-type",
              value: "(.*application/x-www-form-urlencoded.*)",
            },
          ],
          destination: "/api/auth/login/start-form",
        },
        {
          source: "/login/2fa",
          has: [
            {
              type: "header",
              key: "content-type",
              value: "(.*application/x-www-form-urlencoded.*)",
            },
          ],
          destination: "/api/auth/login/verify-2fa-form",
        },
      ],
    };
  },
};

export default nextConfig;
