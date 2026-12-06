import { asc, eq } from "drizzle-orm";
import { AppShell } from "@/components/app-shell";
import { PaymentsSettingsPanel } from "@/components/settings/payments-settings-panel";
import { SettingsTabsNav } from "@/components/settings/settings-tabs-nav";
import { db } from "@/db";
import { appSettings, paymentMethods } from "@/db/schema";
import { requireAdminSession } from "@/lib/auth";
import { resolveInitialTheme } from "@/lib/theme";
import { getStaticQrisInfo } from "@/services/qris-settings.service";

export const dynamic = "force-dynamic";

export default async function SettingsPaymentsPage() {
  const [session, initialTheme, methods, staticQrisResult, ocrSettingRows] =
    await Promise.all([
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
      db
        .select({ value: appSettings.value })
        .from(appSettings)
        .where(eq(appSettings.settingKey, "ocr_auto_validate_payment"))
        .limit(1),
    ]);

  const initialOcrAutoValidate = ocrSettingRows[0]?.value === "1";

  return (
    <AppShell
      title="Pengaturan"
      subtitle="Metode bayar, QRIS Statis, & OCR bukti transfer."
      adminName={session.displayName}
      initialTheme={initialTheme}
    >
      <SettingsTabsNav />
      <PaymentsSettingsPanel
        initialMethods={methods}
        initialStaticQris={staticQrisResult.data}
        initialStaticQrisError={staticQrisResult.error}
        initialOcrAutoValidate={initialOcrAutoValidate}
      />
    </AppShell>
  );
}
