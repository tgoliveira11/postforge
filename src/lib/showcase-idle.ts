function hosted() {
  return process.env.POSTFORGE_SHOWCASE_DEPLOYMENT === "1" &&
    process.env.POSTFORGE_THEME?.trim() === "showcase";
}

export function idlePilot() {
  return hosted() && process.env.POSTFORGE_SHOWCASE_IDLE === "1";
}

export function measureSql() {
  return process.env.READER_CATALOG_METRICS === "true" || (hosted() && process.env.POSTFORGE_SHOWCASE_SQL_METRICS === "1");
}

// The hosted bearer-only server has no OAuth or OIDC discovery documents.
// Keep this list exact. Other well-known documents can be legitimate redirects.
export function reservedDiscovery(path: string) {
  return idlePilot() &&
    /^\/\.well-known\/(oauth-protected-resource|oauth-authorization-server|openid-configuration)(\/api\/mcp)?$/.test(path);
}
