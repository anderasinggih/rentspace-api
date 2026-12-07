import { NextRequest, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { assertNonEmpty } from "@/lib/validation";
import {
  deleteStaticQrisPayload,
  getStaticQrisInfo,
  saveStaticQrisPayload,
} from "@/services/qris-settings.service";

export async function GET() {
  const { errorResponse } = await requireApiPermission("settings.view");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const qris = await getStaticQrisInfo();
    return NextResponse.json({ qris });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal memuat QRIS statis.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PUT(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("settings.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as { payload?: unknown };
    const payload = assertNonEmpty(body.payload, "Payload QRIS statis");
    const qris = await saveStaticQrisPayload(payload);
    return NextResponse.json({ ok: true, qris });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal menyimpan QRIS statis.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE() {
  const { errorResponse } = await requireApiPermission("settings.write");
  if (errorResponse) {
    return errorResponse;
  }

  await deleteStaticQrisPayload();
  return NextResponse.json({ ok: true, qris: null });
}
