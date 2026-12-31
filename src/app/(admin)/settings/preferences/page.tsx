import { AdminAccountPanel } from "@/components/settings/admin-account-panel";
import { MyPreferencesPanel } from "@/components/settings/my-preferences-panel";
import { requireAdminSession } from "@/lib/auth";
import { listActivePreferenceBranches } from "@/services/admin-preference.service";

export const dynamic = "force-dynamic";

export default async function SettingsPreferencesPage() {
  const user = await requireAdminSession();
  const branchList = await listActivePreferenceBranches(user.allowedBranchIds);

  return (
    <div className="space-y-4">
      <MyPreferencesPanel
        initialPreferences={user.preferences}
        branches={branchList}
        roleName={user.roleName}
        permissions={user.permissions}
      />
      <AdminAccountPanel
        initialUsername={user.username}
        initialDisplayName={user.displayName}
      />
    </div>
  );
}
