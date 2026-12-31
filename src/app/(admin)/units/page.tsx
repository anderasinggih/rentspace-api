"use client";

import { AccessDeniedView } from "@/components/ui/access-denied";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { UnitsWorkspace } from "@/components/units/units-workspace";
import { useAdminSession } from "@/lib/admin-session-context";
import { useCachedQuery } from "@/lib/client-cache";
import { hasPermission } from "@/lib/rbac";
import type { UnitsOverviewDto } from "@/components/units/types";

export default function UnitsPage() {
  const user = useAdminSession();
  const allowed = hasPermission(user.permissions, "units.view");

  const { data, error, isLoading, refresh } = useCachedQuery<UnitsOverviewDto>(
    allowed ? "units:overview" : null,
    allowed ? "/api/units/overview" : null,
    { staleMs: 12_000 }
  );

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

  return <UnitsWorkspace initialData={data} />;
}
