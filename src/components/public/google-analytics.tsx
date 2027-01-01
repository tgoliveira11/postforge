"use client";

import { listenForMediaDelivery } from "./media-telemetry";
import { Suspense, useCallback, useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Script from "next/script";
import { useReportWebVitals } from "next/web-vitals";
import { articleMilestones, isEntryArticle, recordArticleEntry } from "@/modules/public/article-engagement";
import { getArticleClick, listenForArticleClicks } from "@/modules/public/analytics-clicks";
import { buildPublicAnalyticsContext } from "@/modules/public/analytics-context";

type GtagArguments =
  | ["set", Record<string, unknown>]
  | ["js", Date]
  | ["config", string, Record<string, unknown>?]
  | ["event", string, Record<string, unknown>?];

type WebVitalsMetric = Parameters<Parameters<typeof useReportWebVitals>[0]>[0];

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: GtagArguments) => void;
    __postforgeGoogleAnalyticsInitialized?: Record<string, boolean>;
    __postforgeGoogleAnalyticsPreviousLocation?: string;
  }
}

type GoogleAnalyticsProps = {
  measurementId?: string | null;
  enabled?: boolean;
};

export function getGoogleAnalyticsInitScript(measurementId: string): string {
  const encodedMeasurementId = JSON.stringify(measurementId).replace(/</g, "\\u003c");

  return `
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function gtag(){ window.dataLayer.push(arguments); };
    window.__postforgeGoogleAnalyticsInitialized = window.__postforgeGoogleAnalyticsInitialized || {};
    if (!window.__postforgeGoogleAnalyticsInitialized[${encodedMeasurementId}]) {
      window.gtag("set", {
        page_location: window.location.origin + "/", page_referrer: "", page_title: "/",
        send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false
      });
      window.gtag("js", new Date());
      window.gtag("config", ${encodedMeasurementId}, {
        page_location: window.location.origin + "/",
        page_path: "/",
        page_referrer: "",
        page_title: "/",
        send_page_view: false,
        transport_type: "beacon"
      });
      window.__postforgeGoogleAnalyticsInitialized[${encodedMeasurementId}] = true;
    }
  `;
}

function ensureGoogleAnalytics(measurementId: string): void {
  window.dataLayer = window.dataLayer || [];
  window.gtag =
    window.gtag ||
    function gtag() {
      // The Google tag queue consumes Arguments objects even before gtag.js loads.
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer?.push(arguments);
    };
  window.__postforgeGoogleAnalyticsInitialized =
    window.__postforgeGoogleAnalyticsInitialized || {};

  if (window.__postforgeGoogleAnalyticsInitialized[measurementId]) {
    return;
  }

  window.gtag("set", {
    ...getPageContext(window.location.pathname),
    send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false,
  });
  window.gtag("js", new Date());
  window.gtag("config", measurementId, {
    ...getPageContext(window.location.pathname),
    send_page_view: false,
    transport_type: "beacon",
  });
  window.__postforgeGoogleAnalyticsInitialized[measurementId] = true;
}

function getPageContext(pathname: string) {
  return buildPublicAnalyticsContext(
    pathname,
    window.location.origin,
    window.__postforgeGoogleAnalyticsPreviousLocation || document.referrer,
  );
}

function GoogleAnalyticsRouteEvents({ measurementId }: { measurementId: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (!pathname) return;

    ensureGoogleAnalytics(measurementId);
    const previous = window.__postforgeGoogleAnalyticsPreviousLocation || document.referrer;
    const context = getPageContext(pathname);
    window.gtag?.("config", measurementId, { ...context, update: true, send_page_view: false });
    window.gtag?.("event", "page_view", {
      ...context,
      send_to: measurementId,
    });
    if (isEntryArticle(context.page_path, window.location.origin, previous) &&
      recordArticleEntry(() => window.sessionStorage, `postforge:entry:${measurementId}`)) {
      window.gtag?.("event", "entry_article", {
        ...context, article_path: context.page_path, send_to: measurementId,
      });
    }
    window.__postforgeGoogleAnalyticsPreviousLocation = context.page_location;

    if (pathname === "/search" && searchParams.get("q")?.trim()) {
      window.gtag?.("event", "view_search_results", {
        ...context,
        send_to: measurementId,
      });
    }
  }, [measurementId, pathname, searchParams]);

  return null;
}

export function trackGoogleAnalyticsArticleClick(
  measurementId: string,
  href: string,
  component: string | undefined,
) {
  const click = getArticleClick(href, component, window.location);
  if (!click) return;

  ensureGoogleAnalytics(measurementId);
  window.gtag?.("event", click.name, {
    ...getPageContext(window.location.pathname),
    ...click.fields,
    send_to: measurementId,
  });
}

function GoogleAnalyticsReadingProgress({ measurementId }: { measurementId: string }) {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname?.startsWith("/blog/")) return;
    const context = getPageContext(pathname);
    if (!context.page_path.startsWith("/blog/")) return;

    const recorded = new Set<number>();
    let previousScroll = window.scrollY;
    function onScroll() {
      const currentScroll = window.scrollY;
      const scrollingDown = currentScroll > previousScroll;
      previousScroll = currentScroll;
      if (!scrollingDown) return;

      const content = document.querySelector("[data-article-content]");
      if (!content) return;
      const { top, height } = content.getBoundingClientRect();
      for (const threshold of articleMilestones(window.innerHeight, top, height, recorded)) {
        ensureGoogleAnalytics(measurementId);
        window.gtag?.("event", threshold === 90 ? "article_completion" : "article_scroll_depth", {
          ...context,
          article_slug: context.page_path.slice("/blog/".length),
          scroll_depth: threshold,
          send_to: measurementId,
        });
      }
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [measurementId, pathname]);

  return null;
}

export function trackPublicInteraction(measurementId: string, name: string, component?: string) {
  const context = getPageContext(window.location.pathname);
  if (context.page_path === "/404") return;
  ensureGoogleAnalytics(measurementId);
  window.gtag?.("event", name, {
    ...context,
    ...(component ? { component } : {}),
    send_to: measurementId,
  });
}

function GoogleAnalyticsArticleClicks({ measurementId }: { measurementId: string }) {
  useEffect(() => listenForArticleClicks(document, (anchor) => {
    trackGoogleAnalyticsArticleClick(measurementId, anchor.href, anchor.dataset.analyticsArticleLink);
  }), [measurementId]);

  return null;
}

function GoogleAnalyticsWebVitals({ measurementId }: { measurementId: string }) {
  useEffect(() => listenForMediaDelivery(
    window,
    (path) => getPageContext(path).page_path !== "/404",
    (fields) => {
      window.gtag?.("event", "media_delivery", {
        ...fields,
        page_location: window.location.origin + "/",
        page_path: "/",
        page_title: "/",
        page_referrer: "",
        non_interaction: true,
        send_to: measurementId,
        transport_type: "beacon",
      });
    },
  ), [measurementId]);

  const reportWebVitals = useCallback(
    (metric: WebVitalsMetric) => {
      ensureGoogleAnalytics(measurementId);

      window.gtag?.("event", metric.name, {
        ...getPageContext(window.location.pathname),
        event_category: "Web Vitals",
        event_label: metric.id,
        metric_delta: metric.delta,
        metric_id: metric.id,
        metric_name: metric.name,
        metric_navigation_type: metric.navigationType,
        metric_rating: metric.rating,
        metric_value: metric.value,
        non_interaction: true,
        send_to: measurementId,
        value: Math.round(metric.name === "CLS" ? metric.value * 1000 : metric.value),
      });
    },
    [measurementId]
  );

  useReportWebVitals(reportWebVitals);
  return null;
}

export function GoogleAnalytics({ measurementId, enabled = true }: GoogleAnalyticsProps) {
  const normalizedMeasurementId = measurementId?.trim();
  if (!enabled || !normalizedMeasurementId) {
    return null;
  }

  return (
    <>
      <Script
        id="postforge-google-analytics-src"
        src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(
          normalizedMeasurementId
        )}`}
        strategy="afterInteractive"
      />
      <Script
        id="postforge-google-analytics-init"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: getGoogleAnalyticsInitScript(normalizedMeasurementId),
        }}
      />
      <Suspense fallback={null}>
        <GoogleAnalyticsRouteEvents measurementId={normalizedMeasurementId} />
      </Suspense>
      <GoogleAnalyticsReadingProgress measurementId={normalizedMeasurementId} />
      <GoogleAnalyticsArticleClicks measurementId={normalizedMeasurementId} />
      <GoogleAnalyticsWebVitals measurementId={normalizedMeasurementId} />
    </>
  );
}
