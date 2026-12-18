"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { trackPublicInteraction } from "@/components/public/google-analytics";
import { listenForShowcaseEvents } from "./showcase-events";

export function ShowcaseEvents({ measurementId }: { measurementId: string }) {
  const path = usePathname();
  useEffect(() => {
    if (path === "/mcp/postforge-publisher") trackPublicInteraction(measurementId, "mcp_guide_view");
  }, [path, measurementId]);
  useEffect(
    () =>
      listenForShowcaseEvents(document, (name, component) =>
        trackPublicInteraction(measurementId, name, component)
      ),
    [measurementId]
  );
  return null;
}
