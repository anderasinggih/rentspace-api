"use client";

import { useSearchParams } from "next/navigation";
import { type ComponentProps, Suspense } from "react";
import { OrdersWorkspace } from "@/components/orders/orders-workspace";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { useAdminSession } from "@/lib/admin-session-context";
import { useCachedQuery } from "@/lib/client-cache";
import { hasPermission } from "@/lib/rbac";

type OrdersProps = ComponentProps<typeof OrdersWorkspace>;

interface OrdersWorkspacePayload {
  orders: OrdersProps["initialOrders"];
  statuses: OrdersProps["statuses"];
  paymentMethods: OrdersProps["paymentMethods"];
  customers: OrdersProps["customers"];
  branches: OrdersProps["branches"];
  units: OrdersProps["units"];
  promos: OrdersProps["promos"];
  rentalPurposes: OrdersProps["rentalPurposes"];
}

function OrdersPageInner() {
  const user = useAdminSession();
  const searchParams = useSearchParams();
  const allowed = hasPermission(user.permissions, "orders.view");

  const { data, error, isLoading, refresh } =
    useCachedQuery<OrdersWorkspacePayload>(
      allowed ? "orders:workspace" : null,
      allowed ? "/api/orders?workspace=1" : null,
      { staleMs: 8_000 }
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

  const canWrite = hasPermission(user.permissions, "orders.write");
  const createParam = searchParams.get("create");
  const branchParam = searchParams.get("branchId");
  const unitParam = searchParams.get("unitId");
  const dateParam = searchParams.get("date");
  const parsedBranchId = branchParam ? Number(branchParam) : null;
  const parsedUnitId = unitParam ? Number(unitParam) : null;
  const validDate =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : null;

  const initialCreateDraft =
    canWrite && (createParam === "1" || parsedUnitId !== null)
      ? {
          branchId:
            parsedBranchId && Number.isInteger(parsedBranchId)
              ? parsedBranchId
              : null,
          unitId:
            parsedUnitId && Number.isInteger(parsedUnitId)
              ? parsedUnitId
              : null,
          date: validDate,
        }
      : null;

  return (
    <OrdersWorkspace
      initialOrders={data.orders}
      statuses={data.statuses}
      paymentMethods={data.paymentMethods}
      customers={data.customers}
      branches={data.branches}
      units={data.units}
      promos={data.promos}
      rentalPurposes={data.rentalPurposes}
      initialCreateDraft={initialCreateDraft}
      canWrite={canWrite}
      canWriteCustomer={hasPermission(user.permissions, "customers.write")}
      canProcess={hasPermission(user.permissions, "orders.process")}
    />
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <OrdersPageInner />
    </Suspense>
  );
}
