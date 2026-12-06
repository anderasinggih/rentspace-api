import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import {
  listSettingsWithCatalog,
  SETTING_CATALOG,
  upsertSetting,
} from "@/lib/settings";
import { assertNonEmpty, assertPhone08 } from "@/lib/validation";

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
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json(
      { error: "Sesi admin tidak valid." },
      { status: 401 }
    );
  }
  const items = await listSettingsWithCatalog();
  return NextResponse.json({ items });
}

export async function PUT(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json(
      { error: "Sesi admin tidak valid." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;

    if (Array.isArray(body.entries)) {
      for (const entry of body.entries) {
        const record = entry as Record<string, unknown>;
        const key = assertNonEmpty(record.settingKey, "Kunci pengaturan");
        const val =
          key === "public_app_url"
            ? String(record.value ?? "").trim()
            : assertNonEmpty(record.value, "Nilai pengaturan");
        await saveOneSetting(key, val);
      }
    } else {
      const settingKey = assertNonEmpty(body.settingKey, "Kunci pengaturan");
      const rawValue =
        settingKey === "public_app_url"
          ? String(body.value ?? "").trim()
          : assertNonEmpty(body.value, "Nilai pengaturan");
      await saveOneSetting(settingKey, rawValue);
    }

    const items = await listSettingsWithCatalog();
    return NextResponse.json({ ok: true, items });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal menyimpan pengaturan.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
