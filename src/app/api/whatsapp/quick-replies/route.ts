import { NextRequest, NextResponse } from "next/server";
import { getMysqlErrorMessage, requireApiPermission } from "@/lib/api-auth";
import {
  deleteWaQuickReply,
  listWaQuickReplies,
  upsertWaQuickReply,
} from "@/services/wa-quick-reply.service";

export async function GET() {
  const { errorResponse } = await requireApiPermission("chat.view");
  if (errorResponse) {
    return errorResponse;
  }
  const items = await listWaQuickReplies();
  return NextResponse.json({ items });
}

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("chat.reply");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const items = await upsertWaQuickReply(body);
    return NextResponse.json({ ok: true, items }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menyimpan template cepat.") },
      { status: 400 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("chat.reply");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const items = await deleteWaQuickReply(
      request.nextUrl.searchParams.get("id")
    );
    return NextResponse.json({ ok: true, items });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menghapus template cepat.") },
      { status: 400 }
    );
  }
}
