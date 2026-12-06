import { count, eq, sql } from "drizzle-orm";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { db } from "@/db";
import {
  aiKnowledgeDocs,
  branches,
  customers,
  financialTransactions,
  orders,
  promos,
  units,
  waConversations,
} from "@/db/schema";
import { requireAdminSession } from "@/lib/auth";
import { formatRupiah } from "@/lib/format";
import { resolveInitialTheme } from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const [
    session,
    initialTheme,
    [branchCount],
    [unitCount],
    [availableUnitCount],
    [customerCount],
    [promoCount],
    [orderCount],
    [knowledgeCount],
    [incomeSum],
    [expenseSum],
    [unreadWaSum],
    branchList,
    activePromos,
  ] = await Promise.all([
    requireAdminSession(),
    resolveInitialTheme(),
    db.select({ total: count() }).from(branches),
    db.select({ total: count() }).from(units),
    db
      .select({ total: count() })
      .from(units)
      .where(eq(units.operationalStatus, "available")),
    db.select({ total: count() }).from(customers),
    db
      .select({ total: count() })
      .from(promos)
      .where(eq(promos.isActive, true)),
    db.select({ total: count() }).from(orders),
    db
      .select({ total: count() })
      .from(aiKnowledgeDocs)
      .where(eq(aiKnowledgeDocs.isActive, true)),
    db
      .select({
        total: sql<number>`coalesce(sum(${financialTransactions.amount}), 0)`,
      })
      .from(financialTransactions)
      .where(eq(financialTransactions.direction, "income")),
    db
      .select({
        total: sql<number>`coalesce(sum(${financialTransactions.amount}), 0)`,
      })
      .from(financialTransactions)
      .where(eq(financialTransactions.direction, "expense")),
    db
      .select({
        total: sql<number>`coalesce(sum(${waConversations.unreadCount}), 0)`,
      })
      .from(waConversations),
    db.select().from(branches),
    db.select().from(promos).where(eq(promos.isActive, true)),
  ]);

  const netCash = Number(incomeSum?.total ?? 0) - Number(expenseSum?.total ?? 0);
  const unreadWa = Number(unreadWaSum?.total ?? 0);

  const metrics = [
    {
      label: "Total Unit",
      value: String(unitCount?.total ?? 0),
      note: `${availableUnitCount?.total ?? 0} siap disewa`,
      href: "/units",
    },
    {
      label: "Cabang Aktif",
      value: String(branchCount?.total ?? 0),
      note: "Lokasi & operasional",
      href: "/units",
    },
    {
      label: "Transaksi Sewa",
      value: String(orderCount?.total ?? 0),
      note: "Order & invoice",
      href: "/orders",
    },
    {
      label: "Penyewa CRM",
      value: String(customerCount?.total ?? 0),
      note: "Data KTP & 08...",
      href: "/customers",
    },
    {
      label: "Promo Aktif",
      value: String(promoCount?.total ?? 0),
      note: "Voucher siap pakai",
      href: "/promos",
    },
    {
      label: "Live Chat WA",
      value: String(unreadWa),
      note: unreadWa > 0 ? "Pesan belum dibaca" : "Semua terbaca",
      href: "/chat",
    },
    {
      label: "Kas Bersih",
      value: formatRupiah(netCash),
      note: `${knowledgeCount?.total ?? 0} dokumen AI .md`,
      href: "/finance",
    },
  ];

  return (
    <AppShell
      title="Dashboard"
      subtitle="Ringkasan eksekutif ketersediaan armada, cabang, transaksi, dan kas."
      adminName={session.displayName}
      initialTheme={initialTheme}
    >
      <div className="space-y-6">
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
          {metrics.map((metric) => (
            <Link
              key={metric.label}
              href={metric.href}
              className="rounded-2xl border border-zinc-200 bg-white p-4 transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#1c1c1e] dark:hover:border-zinc-700"
            >
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {metric.label}
              </p>
              <p className="mt-2 truncate text-xl font-semibold tracking-tight tabular-nums">
                {metric.value}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                {metric.note}
              </p>
            </Link>
          ))}
        </section>

        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#1c1c1e]">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <h2 className="text-sm font-semibold tracking-tight">
                Cabang Terdaftar
              </h2>
              <Link
                href="/units"
                className="text-xs font-medium text-[#007aff] dark:text-[#0a84ff]"
              >
                Kelola
              </Link>
            </div>
            <ul className="mt-3 divide-y divide-zinc-200 text-xs dark:divide-zinc-800">
              {branchList.map((branch) => (
                <li
                  key={branch.id}
                  className="flex items-center justify-between py-2.5"
                >
                  <div>
                    <p className="font-medium">{branch.name}</p>
                    <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      {branch.code} · {branch.phone}
                    </p>
                  </div>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {branch.isActive ? "Aktif" : "Nonaktif"}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#1c1c1e]">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <h2 className="text-sm font-semibold tracking-tight">
                Voucher & Promo Aktif
              </h2>
              <Link
                href="/promos"
                className="text-xs font-medium text-[#007aff] dark:text-[#0a84ff]"
              >
                Kelola
              </Link>
            </div>
            <ul className="mt-3 divide-y divide-zinc-200 text-xs dark:divide-zinc-800">
              {activePromos.map((promo) => (
                <li
                  key={promo.id}
                  className="flex items-center justify-between py-2.5"
                >
                  <div>
                    <p className="font-mono font-semibold">{promo.code}</p>
                    <p className="text-zinc-500 dark:text-zinc-400">
                      {promo.name}
                    </p>
                  </div>
                  <span className="tabular-nums text-[11px] text-zinc-500 dark:text-zinc-400">
                    {promo.usageCount}
                    {promo.usageLimit !== null ? ` / ${promo.usageLimit}` : ""} pakai
                  </span>
                </li>
              ))}
              {activePromos.length === 0 && (
                <li className="py-4 text-center text-zinc-500 dark:text-zinc-400">
                  Belum ada promo aktif.
                </li>
              )}
            </ul>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
