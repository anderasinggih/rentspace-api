import { asc } from "drizzle-orm";
import { AppShell } from "@/components/app-shell";
import { PaymentsSettingsPanel } from "@/components/settings/payments-settings-panel";
import { SettingsTabsNav } from "@/components/settings/settings-tabs-nav";
import { db } from "@/db";
import { paymentMethods } from "@/db/schema";
import { requireAdminSession } from "@/lib/auth";
import { resolveInitialTheme } from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function SettingsPaymentsPage() {
  const [session, initialTheme, methods] = await Promise.all([
    requireAdminSession(),
    resolveInitialTheme(),
    db.select().from(paymentMethods).orderBy(asc(paymentMethods.sortOrder)),
  ]);

  return (
    <AppShell
      title="Pengaturan — Pembayaran"
      subtitle="Kelola metode pembayaran aktif, rekening transfer, dan instruksi QRIS."
      adminName={session.displayName}
      initialTheme={initialTheme}
    >
      <SettingsTabsNav />
      <PaymentsSettingsPanel initialMethods={methods} />
    </AppShell>
  );
}
