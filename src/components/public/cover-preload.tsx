"use client";

import { useEffect } from "react";
import { preload } from "react-dom";

// Register during HTML rendering. A server-only call may reach the client
// as a late Flight instruction, after the browser has discovered the image.
export function CoverPreload({ src, candidates, sizes }: {
  src: string;
  candidates: string;
  sizes: string;
}) {
  preload(src, {
    as: "image",
    media: "(max-width: 60rem), (min-width: 72rem)",
    imageSrcSet: candidates,
    imageSizes: sizes,
    fetchPriority: "high",
  });
  useEffect(() => {
    void rememberCover(src).catch(() => undefined);
  }, [src]);
  return null;
}

async function rememberCover(src: string) {
  if (!("serviceWorker" in navigator) || location.pathname !== "/blog" || location.search) return;
  const workers = navigator.serviceWorker;
  const script = new URL("/blog-cover-worker.js", location.origin).href;
  const previous = await workers.getRegistration("/blog");
  if (previous && [previous.active, previous.waiting, previous.installing].some(w => w && w.scriptURL !== script)) return;
  if (process.env.NEXT_PUBLIC_BLOG_COVER_REVISITS === "false") {
    if (previous?.active?.scriptURL === script) await previous.unregister();
    return;
  }

  const image = Array.from(document.images).find(img => img.getAttribute("src") === src);
  if (!image) return;
  await image.decode();
  const selected = new URL(image.currentSrc);
  if (selected.origin !== location.origin || selected.search || !selected.pathname.startsWith("/api/media/v1/")) return;
  if (!previous) await workers.register(script, { scope: "/blog", updateViaCache: "none" });
  const { active } = await workers.ready;
  if (active?.scriptURL === script && image.isConnected && location.pathname === "/blog" && !location.search) {
    active.postMessage({ cover: selected.pathname });
  }
}
