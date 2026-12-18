import "server-only";
import { isAdminEmail } from "@/modules/admin/is-admin-email";

/** Consumer-specific authorization in addition to Secure Auth's live role and status. */
export async function canAuthor(user: { id: string; email: string | null; role: string }) {
  return isAdminEmail(user.email);
}
