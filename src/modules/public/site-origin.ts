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
