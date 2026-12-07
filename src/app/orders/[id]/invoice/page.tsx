import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { InvoiceView } from "@/components/orders/invoice-view";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { resolveInitialTheme } from "@/lib/theme";
import { getOrderInvoiceData } from "@/services/invoice.service";

export const dynamic = "force-dynamic";

interface OrderInvoicePageProps {
  params: Promise<{ id: string }>;
}

export default async function OrderInvoicePage({
  params,
}: OrderInvoicePageProps) {
  const [{ id }, { user, allowed }] = await Promise.all([
    params,
    requirePagePermission("orders.view"),
  ]);
  const initialTheme = await resolveInitialTheme(
    user.preferences.themePreference
  );

  if (!allowed) {
    return (
      <AppShell
        title="Invoice"
        subtitle="Rincian tagihan & QRIS Dinamis."
        adminName={user.displayName}
        roleName={user.roleName}
        permissions={user.permissions}
        initialTheme={initialTheme}
      >
        <AccessDeniedView />
      </AppShell>
    );
  }

  const orderId = Number.parseInt(id, 10);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return (
      <AppShell
        title="Invoice Tidak Valid"
        subtitle="ID transaksi tidak ditemukan."
        adminName={user.displayName}
        roleName={user.roleName}
        permissions={user.permissions}
        initialTheme={initialTheme}
      >
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 text-xs dark:border-zinc-800 dark:bg-[#1c1c1e]">
          <p>ID transaksi tidak valid.</p>
          <Link
            href="/orders"
            className="mt-3 inline-block text-[#007aff] dark:text-[#0a84ff]"
          >
            Kembali ke daftar transaksi
          </Link>
        </div>
      </AppShell>
    );
  }

  let data: Awaited<ReturnType<typeof getOrderInvoiceData>> | null = null;
  let loadError: string | null = null;

  try {
    data = await getOrderInvoiceData(orderId);
  } catch (error) {
    loadError =
      error instanceof Error ? error.message : "Gagal memuat invoice.";
  }

  return (
    <AppShell
      title={data ? `Invoice ${data.order.bookingCode}` : "Invoice"}
      subtitle="Rincian tagihan & QRIS Dinamis."
      adminName={user.displayName}
      roleName={user.roleName}
      permissions={user.permissions}
      initialTheme={initialTheme}
    >
      {data ? (
        <InvoiceView data={data} />
      ) : (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
          <p>{loadError}</p>
          <Link href="/orders" className="mt-3 inline-block underline">
            Kembali ke daftar transaksi
          </Link>
        </div>
      )}
    </AppShell>
  );
}
