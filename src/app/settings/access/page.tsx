import { AppShell } from "@/components/app-shell";
import { AccessControlPanel } from "@/components/settings/access-control-panel";
import { SettingsTabsNav } from "@/components/settings/settings-tabs-nav";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requireAnyPagePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { resolveInitialTheme } from "@/lib/theme";
import {
  listBranchesForAccessControl,
  listRolesWithPermissions,
  listUsersWithRoles,
} from "@/services/access-control.service";

export const dynamic = "force-dynamic";

export default async function SettingsAccessPage() {
  const { user, allowed } = await requireAnyPagePermission([
    "roles.manage",
    "users.manage",
  ]);
  const initialTheme = await resolveInitialTheme(
    user.preferences.themePreference
  );

  if (!allowed) {
    return (
      <AppShell
        title="Pengaturan"
        subtitle="Manajemen Role, Privilege, & Akun Pengguna."
        adminName={user.displayName}
        roleName={user.roleName}
        permissions={user.permissions}
        initialTheme={initialTheme}
      >
        <SettingsTabsNav permissions={user.permissions} />
        <AccessDeniedView />
      </AppShell>
    );
  }

  const canManageRoles = hasPermission(user.permissions, "roles.manage");
  const canManageUsers = hasPermission(user.permissions, "users.manage");

  const [roles, users, branches] = await Promise.all([
    listRolesWithPermissions(),
    canManageUsers ? listUsersWithRoles() : Promise.resolve([]),
    canManageUsers ? listBranchesForAccessControl() : Promise.resolve([]),
  ]);

  return (
    <AppShell
      title="Pengaturan"
      subtitle="Manajemen Role, Privilege, & Akun Pengguna."
      adminName={user.displayName}
      roleName={user.roleName}
      permissions={user.permissions}
      initialTheme={initialTheme}
    >
      <SettingsTabsNav permissions={user.permissions} />
      <AccessControlPanel
        initialRoles={roles}
        initialUsers={users}
        branches={branches}
        currentUserId={user.userId}
        canManageRoles={canManageRoles}
        canManageUsers={canManageUsers}
      />
    </AppShell>
  );
}
