"use client";

import type { ComponentProps } from "react";
import { AiWorkspace } from "@/components/ai/ai-workspace";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { useAdminSession } from "@/lib/admin-session-context";
import { useCachedQuery } from "@/lib/client-cache";
import { hasPermission } from "@/lib/rbac";

type AiProps = ComponentProps<typeof AiWorkspace>;

interface AiOverviewPayload {
  config: AiProps["initialConfig"];
  slots: AiProps["initialSlots"];
  docs: AiProps["initialDocs"];
  logs: AiProps["initialLogs"];
}

export default function AiPage() {
  const user = useAdminSession();
  const allowed = hasPermission(user.permissions, "ai.view");

  const { data, error, isLoading, refresh } =
    useCachedQuery<AiOverviewPayload>(
      allowed ? "ai:overview" : null,
      allowed ? "/api/ai/overview" : null,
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
    <AiWorkspace
      initialConfig={data.config}
      initialSlots={data.slots}
      initialDocs={data.docs}
      initialLogs={data.logs}
    />
  );
}
