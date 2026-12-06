import { asc, inArray } from "drizzle-orm";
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
        .select({
          key: appSettings.settingKey,
          value: appSettings.value,
        })
        .from(appSettings)
        .where(
          inArray(appSettings.settingKey, [
            "ocr_auto_validate_payment",
            "ocr_auto_validate_max_amount",
          ])
        ),
    ]);

  const ocrSettingMap = new Map(
    ocrSettingRows.map((row) => [row.key, row.value])
  );
  const initialOcrAutoValidate =
    ocrSettingMap.get("ocr_auto_validate_payment") === "1";
  const maxAutoRaw = ocrSettingMap.get("ocr_auto_validate_max_amount");
  if (maxAutoRaw === undefined) {
    throw new Error(
      "Pengaturan ocr_auto_validate_max_amount belum tersedia di database."
    );
  }
  const initialOcrMaxAutoAmount = Number.parseInt(maxAutoRaw, 10);
  if (!Number.isInteger(initialOcrMaxAutoAmount) || initialOcrMaxAutoAmount < 0) {
    throw new Error(
      "Pengaturan ocr_auto_validate_max_amount di database tidak valid."
    );
  }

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
        initialOcrMaxAutoAmount={initialOcrMaxAutoAmount}
      />
    </AppShell>
  );
}
