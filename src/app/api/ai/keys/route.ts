import { NextRequest, NextResponse } from "next/server";
import { getMysqlErrorMessage, requireApiPermission } from "@/lib/api-auth";
import { assertNonEmpty, assertPositiveInt } from "@/lib/validation";
import {
  clearAiApiKeySlot,
  listAiApiKeySlots,
  resetAiApiKeyCooldown,
  saveAiApiKeySlot,
} from "@/services/ai-keys.service";

export async function GET() {
  const { errorResponse } = await requireApiPermission("ai.view");
  if (errorResponse) {
    return errorResponse;
  }
  const slots = await listAiApiKeySlots();
  return NextResponse.json({ slots });
}

export async function PUT(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("ai.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const slotOrder = assertPositiveInt(body.slotOrder, "Nomor slot");
    const label = assertNonEmpty(body.label, "Label slot");
    const apiKey = typeof body.apiKey === "string" ? body.apiKey : null;
    const isActive = body.isActive !== false;

    await saveAiApiKeySlot({
      slotOrder,
      label,
      apiKey,
      isActive,
    });

    const slots = await listAiApiKeySlots();
    return NextResponse.json({ ok: true, slots });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menyimpan API Key Gemini.") },
      { status: 400 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("ai.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const slotOrder = assertPositiveInt(body.slotOrder, "Nomor slot");
    await resetAiApiKeyCooldown(slotOrder);
    const slots = await listAiApiKeySlots();
    return NextResponse.json({ ok: true, slots });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal mereset cooldown API Key.") },
      { status: 400 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("ai.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const slotOrder = assertPositiveInt(
      request.nextUrl.searchParams.get("slotOrder"),
      "Nomor slot"
    );
    await clearAiApiKeySlot(slotOrder);
    const slots = await listAiApiKeySlots();
    return NextResponse.json({ ok: true, slots });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menghapus API Key.") },
      { status: 400 }
    );
  }
}
