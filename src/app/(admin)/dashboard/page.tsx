"use client";

import { DashboardWorkspace } from "@/components/dashboard/dashboard-workspace";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { useAdminSession } from "@/lib/admin-session-context";
import { useCachedQuery } from "@/lib/client-cache";
import { hasPermission } from "@/lib/rbac";
import type { DashboardOverviewData } from "@/services/dashboard.service";

export default function DashboardPage() {
  const user = useAdminSession();
  const allowed = hasPermission(user.permissions, "dashboard.view");
  const timeframe = user.preferences.defaultDashboardTimeframe;
  const branchId = user.preferences.defaultBranchId;
  const qs = new URLSearchParams({ timeframe });
  if (branchId) {
    qs.set("branchId", String(branchId));
  }

  const cacheKey = allowed
    ? `dashboard:${timeframe}:${branchId ?? "all"}`
    : null;
  const url = allowed ? `/api/dashboard?${qs.toString()}` : null;
  const { data, error, isLoading, refresh } =
    useCachedQuery<DashboardOverviewData>(cacheKey, url, { staleMs: 8_000 });

  if (!allowed) {
    return <AccessDeniedView />;
  }

  if (isLoading || !data) {
    if (error) {
      return (
        <div className="space-y-3 py-6 text-center">
          <p className="text-xs font-medium text-red-600 dark:text-red-400">
            {error}
          </p>
          <button
            type="button"
            onClick={() => void refresh()}
            className="cursor-pointer rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
          >
            Coba Lagi
          </button>
        </div>
      );
    }
    return <PageSkeleton />;
  }

  return (
    <DashboardWorkspace
      initialData={data}
      canWriteFinance={hasPermission(user.permissions, "finance.write")}
    />
  );
}
