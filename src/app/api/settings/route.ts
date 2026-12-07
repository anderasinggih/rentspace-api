import { NextRequest, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import {
  listSettingsWithCatalog,
  SETTING_CATALOG,
  upsertSetting,
} from "@/lib/settings";
import { assertNonEmpty, assertPhone08 } from "@/lib/validation";
import { recordActivity } from "@/services/activity.service";

async function saveOneSetting(
  settingKey: string,
  rawValue: string
): Promise<void> {
  const catalogMatch = SETTING_CATALOG.find(
    (entry) => entry.settingKey === settingKey
  );
  if (!catalogMatch) {
    throw new Error(`Pengaturan "${settingKey}" tidak dikenali.`);
  }

  if (settingKey === "business_phone") {
    assertPhone08(rawValue, "Nomor WhatsApp Admin");
  }
  if (
    settingKey === "notification_group_jid" &&
    rawValue.length > 0 &&
    !rawValue.endsWith("@g.us")
  ) {
    throw new Error(
      "ID Grup Notifikasi harus berakhiran @g.us (dapatkan dengan ketik !getid di grup WA)."
    );
  }
  if (
    settingKey === "default_theme" &&
    rawValue !== "dark" &&
    rawValue !== "light"
  ) {
    throw new Error("Tema default harus bernilai 'dark' atau 'light'.");
  }
  if (
    catalogMatch.valueType === "number" &&
    (!Number.isFinite(Number(rawValue)) || Number(rawValue) < 0)
  ) {
    throw new Error(`${catalogMatch.label} harus berupa angka >= 0.`);
  }
  if (
    catalogMatch.valueType === "boolean" &&
    rawValue !== "1" &&
    rawValue !== "0"
  ) {
    throw new Error(`${catalogMatch.label} tidak valid.`);
  }

  await upsertSetting({
    settingKey: catalogMatch.settingKey,
    settingGroup: catalogMatch.settingGroup,
    label: catalogMatch.label,
    value: rawValue,
    valueType: catalogMatch.valueType,
    isEncrypted: catalogMatch.isEncrypted,
  });
}

export async function GET() {
  const { errorResponse } = await requireApiPermission("settings.view");
  if (errorResponse) {
    return errorResponse;
  }
  const items = await listSettingsWithCatalog();
  return NextResponse.json({ items });
}

const OPTIONAL_SETTING_KEYS = new Set([
  "public_app_url",
  "notification_group_jid",
  "agreement_first_party_role",
]);

function normalizeSettingValue(key: string, rawValue: string): string {
  const trimmed = rawValue.trim();
  if (key === "public_app_url" && trimmed.length > 0) {
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new Error(
        "URL Publik Aplikasi tidak valid. Contoh: https://domainkamu.com"
      );
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error("URL Publik Aplikasi harus diawali http:// atau https://.");
    }
    return parsed.origin;
  }
  return trimmed;
}

export async function PUT(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("settings.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const updatedKeys: string[] = [];

    if (Array.isArray(body.entries)) {
      for (const entry of body.entries) {
        const record = entry as Record<string, unknown>;
        const key = assertNonEmpty(record.settingKey, "Kunci pengaturan");
        const val = OPTIONAL_SETTING_KEYS.has(key)
          ? normalizeSettingValue(key, String(record.value ?? ""))
          : assertNonEmpty(record.value, "Nilai pengaturan");
        await saveOneSetting(key, val);
        updatedKeys.push(key);
      }
    } else {
      const settingKey = assertNonEmpty(body.settingKey, "Kunci pengaturan");
      const rawValue = OPTIONAL_SETTING_KEYS.has(settingKey)
        ? normalizeSettingValue(settingKey, String(body.value ?? ""))
        : assertNonEmpty(body.value, "Nilai pengaturan");
      await saveOneSetting(settingKey, rawValue);
      updatedKeys.push(settingKey);
    }

    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "settings",
      action: "settings.updated",
      entityType: "settings",
      entityId: updatedKeys[0] ?? "system",
      entityLabel:
        updatedKeys.length === 1
          ? updatedKeys[0]
          : `${updatedKeys.length} pengaturan`,
      entityHref: "/settings",
      summary: `Memperbarui ${updatedKeys.length} pengaturan sistem (${updatedKeys.slice(0, 3).join(", ")})`,
    });

    const items = await listSettingsWithCatalog();
    return NextResponse.json({ ok: true, items });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal menyimpan pengaturan.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
