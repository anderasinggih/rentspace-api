import { NextRequest, NextResponse } from "next/server";
import { requireApiAnyPermission, requireApiPermission } from "@/lib/api-auth";
import {
  createWaLabel,
  deleteWaLabel,
  listWaConversations,
  listWaLabels,
} from "@/services/whatsapp.service";

export async function GET() {
  const { errorResponse } = await requireApiAnyPermission([
    "chat.view",
    "customers.view",
  ]);
  if (errorResponse) {
    return errorResponse;
  }

  const labels = await listWaLabels();
  return NextResponse.json({ labels });
}

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("chat.reply");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as {
      name?: unknown;
      colorTone?: unknown;
    };
    const created = await createWaLabel({
      name: String(body.name ?? ""),
      colorTone:
        typeof body.colorTone === "string" ? body.colorTone : undefined,
    });
    const labels = await listWaLabels();
    return NextResponse.json({ ok: true, created, labels }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal membuat label.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("chat.reply");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const idParam = request.nextUrl.searchParams.get("id");
    await deleteWaLabel(Number(idParam));
    const [labels, conversations] = await Promise.all([
      listWaLabels(),
      listWaConversations(),
    ]);
    return NextResponse.json({ ok: true, labels, conversations });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal menghapus label.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
