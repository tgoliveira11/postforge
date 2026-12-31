export function parsePublicHttpUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password) {
      return url;
    }
  } catch {
    // Invalid settings must not leak into public metadata.
  }
  return null;
}

export function publicOrigin(...candidates: (string | null | undefined)[]) {
  for (const value of candidates) {
    const url = value && parsePublicHttpUrl(value);
    if (url) return url.origin;
  }
  return "http://localhost:3000";
}
