import { AccessControlPanel } from "@/components/settings/access-control-panel";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requireAnyPagePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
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

  if (!allowed) {
    return <AccessDeniedView />;
  }

  const canManageRoles = hasPermission(user.permissions, "roles.manage");
  const canManageUsers = hasPermission(user.permissions, "users.manage");

  const [roles, users, branches] = await Promise.all([
    listRolesWithPermissions(),
    canManageUsers ? listUsersWithRoles() : Promise.resolve([]),
    canManageUsers ? listBranchesForAccessControl() : Promise.resolve([]),
  ]);

  return (
    <AccessControlPanel
      initialRoles={roles}
      initialUsers={users}
      branches={branches}
      currentUserId={user.userId}
      canManageRoles={canManageRoles}
      canManageUsers={canManageUsers}
    />
  );
}
