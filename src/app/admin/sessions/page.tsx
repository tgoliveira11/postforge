import { requireAdminSession } from "@/modules/admin/authorization";
import { SecureAuthAdminPage } from "@/components/admin/secure-auth-admin-page";
import { AdminSessionsSettingsPanel } from "@/components/admin/secure-auth-admin-settings";

export default async function AdminSessionsPage() {
  await requireAdminSession();
  return (
    <SecureAuthAdminPage
      title="Sessions"
      description="Review and revoke active sessions."
    >
      <AdminSessionsSettingsPanel />
    </SecureAuthAdminPage>
  );
}
