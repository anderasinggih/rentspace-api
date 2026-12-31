"use client";

import { MonitoringWorkspace } from "@/components/monitoring/monitoring-workspace";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { useAdminSession } from "@/lib/admin-session-context";
import { useCachedQuery } from "@/lib/client-cache";
import { hasPermission } from "@/lib/rbac";
import type { MonitoringWorkspaceData } from "@/components/monitoring/monitoring-workspace";

export default function MonitoringPage() {
  const user = useAdminSession();
  const allowed = hasPermission(user.permissions, "monitoring.view");
  const branchId = user.preferences.defaultBranchId;
  const cacheKey = allowed ? `monitoring:${branchId ?? "all"}` : null;
  const url = allowed
    ? branchId
      ? `/api/monitoring?branchId=${branchId}`
      : "/api/monitoring"
    : null;

  const { data, error, isLoading, refresh } =
    useCachedQuery<MonitoringWorkspaceData>(cacheKey, url, { staleMs: 8_000 });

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
    <MonitoringWorkspace
      initialData={data}
      canProcess={hasPermission(user.permissions, "orders.process")}
    />
  );
}
