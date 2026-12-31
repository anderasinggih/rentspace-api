"use client";

import type { ComponentProps } from "react";
import { ActivityWorkspace } from "@/components/activity/activity-workspace";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { useAdminSession } from "@/lib/admin-session-context";
import { useCachedQuery } from "@/lib/client-cache";
import { hasPermission } from "@/lib/rbac";

type ActivityPayload = ComponentProps<typeof ActivityWorkspace>["initialData"];

export default function ActivityPage() {
  const user = useAdminSession();
  const allowed = hasPermission(user.permissions, "activity.view");

  const { data, error, isLoading, refresh } = useCachedQuery<ActivityPayload>(
    allowed ? "activity:default" : null,
    allowed ? "/api/activity?page=1&limit=40" : null,
    { staleMs: 10_000 }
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

  return <ActivityWorkspace initialData={data} />;
}
