import "server-only";
import { secureAuth } from "@/lib/auth/secure-auth";

export function articleMcpEnabled() {
  return process.env.ARTICLE_MCP_ENABLED === "true" && process.env.AUTH_API_KEYS_ENABLED === "true";
}

export function trustedOrigin(origin: string | null) {
  const base = process.env.APP_BASE_URL || process.env.NEXTAUTH_URL;
  if (!base || !origin) return false;
  try {
    const url = new URL(base);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    return (url.protocol === "https:" || (local && url.protocol === "http:")) && origin === url.origin;
  } catch {
    return false;
  }
}

// Recheck the current database role even when the session or bootstrap email grants dashboard access.
export async function adminKeyService(id: string) {
  const { apiKeyService, repos } = await secureAuth.getServices();
  const user = await repos.userRepository.findById(id);
  if (user?.status !== "active" || user.role !== "admin") return null;
  return apiKeyService;
}
