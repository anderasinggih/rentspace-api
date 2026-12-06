import { count, eq } from "drizzle-orm";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { db } from "@/db";
import {
  aiKnowledgeDocs,
  branches,
  customers,
  orders,
  promos,
  units,
} from "@/db/schema";
import { requireAdminSession } from "@/lib/auth";
import { resolveInitialTheme } from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function MonitoringPage() {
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
    branchList,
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
    db.select().from(branches),
  ]);

  const metrics = [
    {
      label: "Total Unit",
      value: unitCount?.total ?? 0,
      note: `${availableUnitCount?.total ?? 0} siap disewa`,
      href: "/units",
    },
    {
      label: "Cabang Aktif",
      value: branchCount?.total ?? 0,
      note: "Lokasi & operasional",
      href: "/units",
    },
    {
      label: "Transaksi Sewa",
      value: orderCount?.total ?? 0,
      note: "Kalender & invoice",
      href: "/orders",
    },
    {
      label: "Penyewa CRM",
      value: customerCount?.total ?? 0,
      note: "Data KTP & 08...",
      href: "/customers",
    },
    {
      label: "Promo Aktif",
      value: promoCount?.total ?? 0,
      note: "Diskon WA & admin",
      href: "/promos",
    },
    {
      label: "Dokumen AI .md",
      value: knowledgeCount?.total ?? 0,
      note: "Rules aktif Gemini",
      href: "/ai",
    },
  ];

  return (
    <AppShell
      title="Monitoring"
      subtitle="Ringkasan ketersediaan unit, cabang, dan status operasional."
      adminName={session.displayName}
      initialTheme={initialTheme}
    >
      <div className="space-y-6">
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {metrics.map((metric) => (
            <Link
              key={metric.label}
              href={metric.href}
              className="rounded-2xl border border-zinc-200 bg-white p-4 transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#1c1c1e] dark:hover:border-zinc-700"
            >
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {metric.label}
              </p>
              <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
                {metric.value}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                {metric.note}
              </p>
            </Link>
          ))}
        </section>

        <section className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#1c1c1e] lg:col-span-2">
            <div className="flex items-center justify-between gap-3 border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <div>
                <h2 className="text-sm font-semibold tracking-tight">
                  Kalender & Timeline Unit
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Tampilan timeline ketersediaan unit per cabang disiapkan pada Fase 5.
                </p>
              </div>
              <Link
                href="/orders"
                className="rounded-xl bg-[#007aff] px-3 py-1.5 text-xs font-medium text-white dark:bg-[#0a84ff]"
              >
                Transaksi
              </Link>
            </div>
            <div className="mt-4 rounded-xl border border-dashed border-zinc-300 px-4 py-8 text-center text-xs text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
              Belum ada jadwal transaksi aktif di timeline.
            </div>
          </div>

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
        </section>
      </div>
    </AppShell>
  );
}
