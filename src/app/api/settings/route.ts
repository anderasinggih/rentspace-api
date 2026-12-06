import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import {
  listSettingsWithCatalog,
  SETTING_CATALOG,
  upsertSetting,
} from "@/lib/settings";
import { assertNonEmpty, assertPhone08 } from "@/lib/validation";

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
    const settingKey = assertNonEmpty(body.settingKey, "Kunci pengaturan");
    const rawValue = assertNonEmpty(body.value, "Nilai pengaturan");

    if (settingKey === "business_phone") {
      assertPhone08(rawValue, "Nomor WhatsApp Admin");
    }

    if (settingKey === "default_theme" && rawValue !== "dark" && rawValue !== "light") {
      return NextResponse.json(
        { error: "Tema default harus bernilai 'dark' atau 'light'." },
        { status: 400 }
      );
    }

    const catalogMatch = SETTING_CATALOG.find(
      (entry) => entry.settingKey === settingKey
    );

    if (catalogMatch) {
      await upsertSetting({
        settingKey: catalogMatch.settingKey,
        settingGroup: catalogMatch.settingGroup,
        label: catalogMatch.label,
        value: rawValue,
        valueType: catalogMatch.valueType,
        isEncrypted: catalogMatch.isEncrypted,
      });
    } else {
      const settingGroup = assertNonEmpty(body.settingGroup, "Grup pengaturan");
      const label = assertNonEmpty(body.label, "Label pengaturan");
      const valueType = assertNonEmpty(body.valueType, "Tipe nilai") as
        | "string"
        | "number"
        | "boolean"
        | "json"
        | "secret";
      if (!["string", "number", "boolean", "json", "secret"].includes(valueType)) {
        return NextResponse.json(
          { error: "Tipe nilai pengaturan tidak valid." },
          { status: 400 }
        );
      }
      await upsertSetting({
        settingKey,
        settingGroup,
        label,
        value: rawValue,
        valueType,
        isEncrypted: Boolean(body.isEncrypted) || valueType === "secret",
      });
    }

    const items = await listSettingsWithCatalog();
    return NextResponse.json({ ok: true, items });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal menyimpan pengaturan.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
