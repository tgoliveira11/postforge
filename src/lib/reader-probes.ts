// Opt in only where these exact segments are reserved, including legacy paths.
export function rejectProbe(pathname: string) {
  if (process.env.READER_REJECT_PROBES !== "true") return false;
  try {
    const [root] = decodeURIComponent(pathname).split("/").slice(1);
    return /^(\.env(?:\..*)?|\.git|wp-includes|wp-admin)$/i.test(root);
  } catch {
    return false;
  }
}
