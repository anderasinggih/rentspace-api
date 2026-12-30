import { AppShell } from "@/components/app-shell";
import { ActivityWorkspace } from "@/components/activity/activity-workspace";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { resolveInitialTheme } from "@/lib/theme";
import { listActivityFeed } from "@/services/activity.service";

export const dynamic = "force-dynamic";

export default async function ActivityPage() {
  const { user, allowed } = await requirePagePermission("activity.view");
  const initialTheme = await resolveInitialTheme(
    user.preferences.themePreference
  );

  if (!allowed) {
    return (
      <AppShell
        title="Activity"
        adminName={user.displayName}
        roleName={user.roleName}
        permissions={user.permissions}
        initialTheme={initialTheme}
      >
        <AccessDeniedView />
      </AppShell>
    );
  }

  const initialData = await listActivityFeed({
    page: 1,
    limit: 40,
    allowedBranchIds: user.allowedBranchIds,
    actorUserId: user.userId,
  });

  return (
    <AppShell
      title="Activity"
      adminName={user.displayName}
      roleName={user.roleName}
      permissions={user.permissions}
      initialTheme={initialTheme}
    >
      <ActivityWorkspace initialData={initialData} />
    </AppShell>
  );
}
