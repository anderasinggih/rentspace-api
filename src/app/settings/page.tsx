import { asc } from "drizzle-orm";
import { AppShell } from "@/components/app-shell";
import { SettingsManager } from "@/components/settings-manager";
import { db } from "@/db";
import { paymentMethods } from "@/db/schema";
import { requireAdminSession } from "@/lib/auth";
import { listSettingsWithCatalog } from "@/lib/settings";
import { resolveInitialTheme } from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const [session, initialTheme, initialSettings, initialMethods] =
    await Promise.all([
      requireAdminSession(),
      resolveInitialTheme(),
      listSettingsWithCatalog(),
      db.select().from(paymentMethods).orderBy(asc(paymentMethods.sortOrder)),
    ]);

  return (
    <AppShell
      title="Pengaturan"
      subtitle="Konfigurasi usaha, aturan sewa, pengingat WhatsApp, dan model AI."
      adminName={session.displayName}
      initialTheme={initialTheme}
    >
      <SettingsManager
        initialSettings={initialSettings}
        initialMethods={initialMethods}
      />
    </AppShell>
  );
}
