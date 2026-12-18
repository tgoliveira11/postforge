// A navigation preload, never an offline cache. The last successful candidate
// is only a prediction. No URL or response is persisted across worker restarts.
const index = self.location.origin + "/blog";
const candidate = /^\/api\/media\/v1\/(480|768|1200)\/posts\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\/[\w.-]+$/i;
const navigations = new Map();
const maxAge = 1500;
let hint;
let expiry;

self.addEventListener("message", event => {
  if (event.origin !== self.location.origin) return;
  if (event.source?.url !== index || event.source.type !== "window") return;
  const path = event.data?.cover;
  if (typeof path !== "string" || path.length > 512 || !candidate.test(path) || path.includes("..")) return;
  hint = { url: self.location.origin + path, time: performance.now() };
  clearTimeout(expiry);
  expiry = setTimeout(() => { hint = undefined; }, 60000);
});

self.addEventListener("fetch", event => {
  const { request, resultingClientId, clientId } = event;
  if (request.method !== "GET") return;
  if (request.mode === "navigate" && request.url === index && resultingClientId) {
    if (!hint || performance.now() - hint.time > 60000 || navigations.size >= 4 ||
        request.cache === "reload" || request.cache === "no-store") return;
    // Do not intercept HTML. Start a credential-free conditional GET alongside
    // this navigation. The server still checks publication and the reference.
    const { url } = hint;
    const response = fetch(url, {
      cache: "no-cache", credentials: "omit", mode: "same-origin", redirect: "error",
      referrerPolicy: "no-referrer", priority: "high",
    }).catch(() => null);
    const entry = { url, response, started: performance.now() };
    navigations.set(resultingClientId, entry);
    setTimeout(() => {
      if (navigations.get(resultingClientId) === entry) navigations.delete(resultingClientId);
    }, maxAge);
    event.waitUntil(response.then(() => undefined));
    return;
  }

  // Only the resulting document can consume its preload, exactly once.
  const entry = navigations.get(clientId);
  if (!entry || request.destination !== "image" || request.url !== entry.url) return;
  navigations.delete(clientId);
  if (performance.now() - entry.started > maxAge || request.cache !== "default" ||
      request.headers.has("if-none-match") || request.headers.has("if-modified-since") ||
      request.headers.has("range") || request.headers.has("authorization")) return;
  event.respondWith(entry.response.then(result => {
    if (result?.status === 200 && result.url === request.url &&
        result.headers.get("content-type") === "image/webp" &&
        result.headers.get("cache-control") === "private, no-cache, must-revalidate" &&
        result.headers.has("etag")) return result;
    return fetch(request);
  }));
});
