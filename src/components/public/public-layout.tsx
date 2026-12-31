import type { ReactNode } from "react";
import { PUBLIC_CONTENT_MAX_WIDTH_CLASS } from "./public-layout-constants";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";
import type { BlogConfig } from "@/modules/public/blog-config";

export function PublicLayout({
  config,
  children,
}: {
  config: BlogConfig;
  children: ReactNode;
}) {
  return (
    <div className="public-site flex min-h-screen flex-col">
      <a href="#main-content" className="sr-only focus:not-sr-only">Skip to main content</a>
      <SiteHeader config={config} />
      <main id="main-content" tabIndex={-1} className={`mx-auto w-full ${PUBLIC_CONTENT_MAX_WIDTH_CLASS} flex-1 px-4 py-10 sm:px-6`}>
        {children}
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
