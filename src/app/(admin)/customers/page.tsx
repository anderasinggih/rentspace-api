"use client";

import type { ComponentProps } from "react";
import { CustomersWorkspace } from "@/components/customers/customers-workspace";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { useAdminSession } from "@/lib/admin-session-context";
import { useCachedQuery } from "@/lib/client-cache";
import { hasPermission } from "@/lib/rbac";

type CustomersProps = ComponentProps<typeof CustomersWorkspace>;

interface CustomersWorkspacePayload {
  items: CustomersProps["initialCustomers"];
  summary: CustomersProps["initialSummary"];
  labels: CustomersProps["initialLabels"];
  statuses: CustomersProps["initialStatuses"];
  purposes: CustomersProps["initialPurposes"];
}

export default function CustomersPage() {
  const user = useAdminSession();
  const allowed = hasPermission(user.permissions, "customers.view");

  const { data, error, isLoading, refresh } =
    useCachedQuery<CustomersWorkspacePayload>(
      allowed ? "customers:workspace" : null,
      allowed ? "/api/customers?workspace=1" : null,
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

  return (
    <CustomersWorkspace
      initialCustomers={data.items}
      initialSummary={data.summary}
      initialLabels={data.labels}
      initialStatuses={data.statuses}
      initialPurposes={data.purposes}
      canWrite={hasPermission(user.permissions, "customers.write")}
    />
  );
}
