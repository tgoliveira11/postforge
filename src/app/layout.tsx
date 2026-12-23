import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getServerSession } from "next-auth";
import "./globals.css";
import { Providers } from "@/components/providers";
import { ThemeScript } from "@/components/theme/theme-script";
import { secureAuth } from "@/lib/auth/secure-auth";
import { readPublicSiteTheme } from "@/lib/env";

export const metadata: Metadata = {
  ...(process.env.POSTFORGE_THEME === "showcase" && { icons: { icon: "/themes/showcase/icon.svg" } }),
  title: "PostForge",
  description: "Markdown-based blog publishing platform",
};

export const dynamic = "force-dynamic";

async function initialSession() {
  // Anonymous readers should not initialize auth services or wake the database.
  const jar = await cookies();
  if (!jar.getAll().some(({ name }) => /^(?:__Secure-)?next-auth\.session-token(?:\.\d+)?$/.test(name))) {
    return null;
  }

  const session = await getServerSession((await secureAuth.getServices()).getAuthOptions());
  // Only seed pending OAuth challenges. Keep normal session refresh client-side.
  if (!session) return null;
  if (!("twoFactorPending" in session) || session.twoFactorPending !== true) return undefined;
  return {
    expires: session.expires,
    user: { email: session.user?.email },
    twoFactorPending: true,
    twoFactorVerified: false,
    emailVerificationRequired:
      "emailVerificationRequired" in session && session.emailVerificationRequired === true,
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const forcedPublicTheme = readPublicSiteTheme();

  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <ThemeScript forcedPublicTheme={forcedPublicTheme} />
        <Providers
          uiConfig={secureAuth.uiConfig}
          initialSession={await initialSession()}
          forcedPublicTheme={forcedPublicTheme}
        >
          {children}
        </Providers>
      </body>
    </html>
  );
}
