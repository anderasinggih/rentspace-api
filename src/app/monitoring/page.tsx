import { asc } from "drizzle-orm";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { db } from "@/db";
import { branches, units } from "@/db/schema";
import { requireAdminSession } from "@/lib/auth";
import { resolveInitialTheme } from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function MonitoringPage() {
  const [session, initialTheme, branchList, unitList] = await Promise.all([
    requireAdminSession(),
    resolveInitialTheme(),
    db.select().from(branches).orderBy(asc(branches.id)),
    db.query.units.findMany({
      with: { branch: true, unitModel: true },
      orderBy: [asc(units.unitCode)],
    }),
  ]);

  return (
    <AppShell
      title="Monitoring Operasional"
      subtitle="Kalender timeline unit dan alur proses karyawan (validasi pembayaran, serah terima, pengembalian)."
      adminName={session.displayName}
      initialTheme={initialTheme}
    >
      <div className="space-y-6">
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4 dark:border-zinc-800 dark:bg-[#1c1c1e]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-3 dark:border-zinc-800">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">
                Timeline Kalender & Business Process ({unitList.length} Unit ·{" "}
                {branchList.length} Cabang)
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Alur proses interaktif (pending → paid → rent → completed/cancel) diaktifkan penuh pada Fase 5.
              </p>
            </div>
            <Link
              href="/orders"
              className="rounded-xl bg-[#007aff] px-3.5 py-2 text-xs font-medium text-white dark:bg-[#0a84ff]"
            >
              Daftar Transaksi
            </Link>
          </div>

          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {unitList.map((unit) => (
              <div
                key={unit.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold">{unit.unitCode}</span>{" "}
                  <span className="font-medium">
                    {unit.unitModel.name} ({unit.unitModel.storageSpec})
                  </span>
                  <p className="text-zinc-500 dark:text-zinc-400">
                    {unit.branch.name} · {unit.color}
                  </p>
                </div>
                <span className="text-zinc-500 dark:text-zinc-400">
                  {unit.operationalStatus === "available"
                    ? "Siap dijadwalkan"
                    : unit.operationalStatus}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
