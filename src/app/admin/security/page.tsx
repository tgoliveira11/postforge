import { requireAdminSession } from "@/modules/admin/authorization";
import { SecureAuthAdminPage } from "@/components/admin/secure-auth-admin-page";
import { AdminSecuritySettingsPanel } from "@/components/admin/secure-auth-admin-settings";

export default async function AdminSecurityPage() {
  await requireAdminSession();
  return (
    <SecureAuthAdminPage
      title="Security"
      description="Manage password, two-factor authentication, passkeys, and account protection."
    >
      <AdminSecuritySettingsPanel />
    </SecureAuthAdminPage>
  );
}
