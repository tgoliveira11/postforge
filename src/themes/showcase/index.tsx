import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/space-grotesk";
import "@fontsource/ibm-plex-mono/500.css";
import "./showcase.css";
import { SiteFooter } from "@/components/public/site-footer";
import { PUBLIC_CONTENT_MAX_WIDTH_CLASS } from "@/components/public/public-layout-constants";
import { defaultTheme } from "../default";
import type { PublicTheme } from "../types";
import { SiteHeader } from "./header";
import { Home } from "./home";
import { ShowcaseEvents } from "./tracker";

export const showcaseTheme = {
  ...defaultTheme,
  Home,
  Layout({ config, children, home }) {
    const measurementId = config.googleAnalyticsMeasurementId?.trim();
    return (
      <div className="public-site pf-showcase flex min-h-screen flex-col">
        {config.analyticsEnabled && measurementId && <ShowcaseEvents measurementId={measurementId} />}
        <SiteHeader config={config} />
        <main
          className={
            home
              ? "flex-1"
              : `mx-auto w-full ${PUBLIC_CONTENT_MAX_WIDTH_CLASS} flex-1 px-4 py-10 sm:px-6`
          }
        >
          {children}
        </main>
        <SiteFooter config={config} showRss={config.rssEnabled} />
      </div>
    );
  },
} satisfies PublicTheme;
