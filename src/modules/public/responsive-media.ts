import "server-only";

export const mediaSizes = {
  article: "(min-width: 51rem) 48rem, (min-width: 40rem) calc(100vw - 3rem), calc(100vw - 2rem)",
  featured: "(min-width: 72rem) 34.5rem, (min-width: 64rem) calc(50vw - 1.5rem), calc(100vw - 2rem)",
  compact: "(min-width: 72rem) 16.5rem, (min-width: 64rem) calc(25vw - 1.5rem), (min-width: 40rem) calc(50vw - 2rem), calc(100vw - 2rem)",
  stack: "(min-width: 72rem) 66rem, (min-width: 40rem) calc(100vw - 6rem), calc(100vw - 5rem)",
};

export function publicImageCandidates(src: string) {
  if (process.env.RESPONSIVE_MEDIA_ENABLED === "false") return;
  // Only canonical storage paths are safe to interpolate into the srcset grammar.
  if (!/^\/api\/assets\/posts\/[\w-]+\/[\w.-]+$/u.test(src) || src.includes("..")) return;
  const key = src.slice("/api/assets/".length);
  return [480, 768, 1200].map(width => `/api/media/v1/${width}/${key} ${width}w`).join(", ");
}

export function socialImage(src: string, postId: string) {
  return src.startsWith(`/api/assets/posts/${postId}/`) && publicImageCandidates(src)
    ? src.replace("/api/assets/", "/api/media/v1/social/") : src;
}
