"use client";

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
  return null;
}
