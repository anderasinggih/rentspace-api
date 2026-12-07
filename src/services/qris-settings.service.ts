import "server-only";
import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { appSettings, paymentMethods } from "@/db/schema";
import { parseQRIS, validateQRIS } from "@/lib/qris";
import { upsertSetting } from "@/lib/settings";

export const QRIS_STATIC_SETTING_KEY = "qris_static_payload";

export interface StaticQrisInfo {
  payload: string;
  merchantName: string;
  merchantCity: string;
}

export async function getStaticQrisInfo(): Promise<StaticQrisInfo | null> {
  const [row] = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.settingKey, QRIS_STATIC_SETTING_KEY))
    .limit(1);

  if (!row || row.value.trim().length === 0) {
    return null;
  }

  const check = validateQRIS(row.value);
  if (!check.valid) {
    throw new Error(
      `Payload QRIS Statis tersimpan tidak valid: ${check.errors.join(" ")}`
    );
  }

  const parsed = parseQRIS(row.value);
  return {
    payload: row.value,
    merchantName: parsed.merchantName,
    merchantCity: parsed.merchantCity,
  };
}

export async function saveStaticQrisPayload(
  rawPayload: string
): Promise<StaticQrisInfo> {
  const cleaned = rawPayload.trim();
  const check = validateQRIS(cleaned);
  if (!check.valid) {
    throw new Error(check.errors.join(" "));
  }

  const parsed = parseQRIS(cleaned);

  await upsertSetting({
    settingKey: QRIS_STATIC_SETTING_KEY,
    settingGroup: "payments",
    label: "Payload QRIS Statis",
    value: cleaned,
    valueType: "string",
    isEncrypted: false,
  });

  return {
    payload: cleaned,
    merchantName: parsed.merchantName,
    merchantCity: parsed.merchantCity,
  };
}

export async function deleteStaticQrisPayload(): Promise<void> {
  await db
    .delete(appSettings)
    .where(eq(appSettings.settingKey, QRIS_STATIC_SETTING_KEY));
}

export async function getPaymentsSettingsData() {
  const [methods, staticQrisResult, ocrSettingRows] = await Promise.all([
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
  const ocrAutoValidate =
    ocrSettingMap.get("ocr_auto_validate_payment") === "1";
  const maxAutoRaw = ocrSettingMap.get("ocr_auto_validate_max_amount");
  if (maxAutoRaw === undefined) {
    throw new Error(
      "Pengaturan ocr_auto_validate_max_amount belum tersedia di database."
    );
  }
  const ocrMaxAutoAmount = Number.parseInt(maxAutoRaw, 10);
  if (!Number.isInteger(ocrMaxAutoAmount) || ocrMaxAutoAmount < 0) {
    throw new Error(
      "Pengaturan ocr_auto_validate_max_amount di database tidak valid."
    );
  }

  return {
    methods,
    staticQris: staticQrisResult.data,
    staticQrisError: staticQrisResult.error,
    ocrAutoValidate,
    ocrMaxAutoAmount,
  };
}
