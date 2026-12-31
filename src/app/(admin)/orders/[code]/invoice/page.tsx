import Link from "next/link";
import { redirect } from "next/navigation";
import { InvoiceView } from "@/components/orders/invoice-view";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { canAccessBranch } from "@/lib/branch-scope";
import { hasPermission } from "@/lib/rbac";
import {
  getOrderInvoiceData,
  resolveOrderInvoiceByRouteSegment,
} from "@/services/invoice.service";

export const dynamic = "force-dynamic";

interface OrderInvoicePageProps {
  params: Promise<{ code: string }>;
}

export default async function OrderInvoicePage({
  params,
}: OrderInvoicePageProps) {
  const [{ code }, { user, allowed }] = await Promise.all([
    params,
    requirePagePermission("orders.view"),
  ]);

  if (!allowed) {
    return <AccessDeniedView />;
  }

  const resolved = await resolveOrderInvoiceByRouteSegment(code);
  if (!resolved) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-6 text-xs dark:border-zinc-800 dark:bg-[#1c1c1e]">
        <p>Kode booking transaksi tidak ditemukan.</p>
        <Link
          href="/orders"
          className="mt-3 inline-block text-[#007aff] dark:text-[#0a84ff]"
        >
          Kembali ke daftar transaksi
        </Link>
      </div>
    );
  }

  if (resolved.redirectTo) {
    redirect(resolved.redirectTo);
  }

  let data: Awaited<ReturnType<typeof getOrderInvoiceData>> | null = null;
  let loadError: string | null = null;

  try {
    data = await getOrderInvoiceData(resolved.orderId);
  } catch (error) {
    loadError =
      error instanceof Error ? error.message : "Gagal memuat invoice.";
  }

  if (data && !canAccessBranch(user, data.order.branch.id)) {
    return <AccessDeniedView />;
  }

  if (!data) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
        <p>{loadError}</p>
        <Link href="/orders" className="mt-3 inline-block underline">
          Kembali ke daftar transaksi
        </Link>
      </div>
    );
  }

  return (
    <InvoiceView
      data={data}
      canProcess={hasPermission(user.permissions, "orders.process")}
    />
  );
}
