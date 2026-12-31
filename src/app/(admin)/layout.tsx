import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { AdminSessionProvider } from "@/lib/admin-session-context";
import { requireAdminSession } from "@/lib/auth";
import { resolveInitialTheme } from "@/lib/theme";

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await requireAdminSession();
  const initialTheme = await resolveInitialTheme(
    user.preferences.themePreference
  );

  return (
    <AdminSessionProvider user={user}>
      <AppShell
        adminName={user.displayName}
        roleName={user.roleName}
        permissions={user.permissions}
        initialTheme={initialTheme}
        defaultBranchId={user.preferences.defaultBranchId}
        defaultDashboardTimeframe={user.preferences.defaultDashboardTimeframe}
      >
        {children}
      </AppShell>
    </AdminSessionProvider>
  );
}
