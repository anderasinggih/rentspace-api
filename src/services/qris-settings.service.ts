import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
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
