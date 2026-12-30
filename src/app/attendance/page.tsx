import { AppShell } from "@/components/app-shell";
import { AttendanceWorkspace } from "@/components/attendance/attendance-workspace";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { resolveScopedBranchFilter } from "@/lib/branch-scope";
import { hasPermission } from "@/lib/rbac";
import { resolveInitialTheme } from "@/lib/theme";
import { getAttendanceWorkspaceData } from "@/services/attendance.service";

export const dynamic = "force-dynamic";

export default async function AttendancePage() {
  const { user, allowed } = await requirePagePermission("attendance.view");
  const initialTheme = await resolveInitialTheme(
    user.preferences.themePreference
  );

  if (!allowed) {
    return (
      <AppShell
        title="Absensi"
        subtitle="Kehadiran harian & jadwal shift karyawan."
        adminName={user.displayName}
        roleName={user.roleName}
        permissions={user.permissions}
        initialTheme={initialTheme}
      >
        <AccessDeniedView />
      </AppShell>
    );
  }

  const canManage = hasPermission(user.permissions, "attendance.manage");
  const scoped = resolveScopedBranchFilter(
    user,
    user.preferences.defaultBranchId
  );
  const initialData = await getAttendanceWorkspaceData({
    userId: user.userId,
    roleCode: user.roleCode,
    branchScope: user.branchScope,
    allowedBranchIds: scoped.allowedBranchIds,
    selectedBranchId: scoped.selectedBranchId,
    canManage,
  });

  return (
    <AppShell
      title="Absensi"
      subtitle="Kehadiran harian & jadwal shift karyawan."
      adminName={user.displayName}
      roleName={user.roleName}
      permissions={user.permissions}
      initialTheme={initialTheme}
    >
      <AttendanceWorkspace initialData={initialData} canManage={canManage} />
    </AppShell>
  );
}
