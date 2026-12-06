import { asc } from "drizzle-orm";
import { AppShell } from "@/components/app-shell";
import { PaymentsSettingsPanel } from "@/components/settings/payments-settings-panel";
import { SettingsTabsNav } from "@/components/settings/settings-tabs-nav";
import { db } from "@/db";
import { paymentMethods } from "@/db/schema";
import { requireAdminSession } from "@/lib/auth";
import { resolveInitialTheme } from "@/lib/theme";
import { getStaticQrisInfo } from "@/services/qris-settings.service";

export const dynamic = "force-dynamic";

export default async function SettingsPaymentsPage() {
  const [session, initialTheme, methods, staticQrisResult] = await Promise.all([
    requireAdminSession(),
    resolveInitialTheme(),
    db.select().from(paymentMethods).orderBy(asc(paymentMethods.sortOrder)),
    getStaticQrisInfo()
      .then((data) => ({ data, error: null as string | null }))
      .catch((error: unknown) => ({
        data: null,
        error:
          error instanceof Error ? error.message : "QRIS statis tidak valid.",
      })),
  ]);

  return (
    <AppShell
      title="Pengaturan — Pembayaran"
      subtitle="Kelola metode pembayaran aktif, rekening transfer, dan sumber QRIS Statis."
      adminName={session.displayName}
      initialTheme={initialTheme}
    >
      <SettingsTabsNav />
      <PaymentsSettingsPanel
        initialMethods={methods}
        initialStaticQris={staticQrisResult.data}
        initialStaticQrisError={staticQrisResult.error}
      />
    </AppShell>
  );
}
