"use client";

import type { ComponentProps } from "react";
import { PromosWorkspace } from "@/components/promos/promos-workspace";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { useAdminSession } from "@/lib/admin-session-context";
import { useCachedQuery } from "@/lib/client-cache";
import { hasPermission } from "@/lib/rbac";

type PromosProps = ComponentProps<typeof PromosWorkspace>;

interface PromosOverviewPayload {
  promos: PromosProps["initialPromos"];
  branches: PromosProps["branches"];
  models: PromosProps["models"];
}

export default function PromosPage() {
  const user = useAdminSession();
  const allowed = hasPermission(user.permissions, "promos.view");

  const { data, error, isLoading, refresh } =
    useCachedQuery<PromosOverviewPayload>(
      allowed ? "promos:overview" : null,
      allowed ? "/api/promos" : null,
      { staleMs: 15_000 }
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

  return (
    <PromosWorkspace
      initialPromos={data.promos}
      branches={data.branches}
      models={data.models}
      canWrite={hasPermission(user.permissions, "promos.write")}
    />
  );
}
