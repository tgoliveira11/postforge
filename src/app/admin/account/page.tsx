import { requireAdminSession } from "@/modules/admin/authorization";
import { SecureAuthAdminPage } from "@/components/admin/secure-auth-admin-page";
import { AdminAccountSettingsPanel } from "@/components/admin/secure-auth-admin-settings";

export default async function AdminAccountPage() {
  await requireAdminSession();
  return (
    <SecureAuthAdminPage
      title="Account"
      description="Manage your profile, account details, and authentication preferences."
    >
      <AdminAccountSettingsPanel />
    </SecureAuthAdminPage>
  );
}
