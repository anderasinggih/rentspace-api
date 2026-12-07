import { NextRequest, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import {
  deleteWaMessage,
  getWaConversationDetail,
  listWaConversations,
  toggleMessageStar,
} from "@/services/whatsapp.service";

interface MessageRouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(
  request: NextRequest,
  context: MessageRouteContext
) {
  const { errorResponse } = await requireApiPermission("chat.reply");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const { id } = await context.params;
    const body = (await request.json()) as { isStarred?: unknown };
    if (typeof body.isStarred !== "boolean") {
      return NextResponse.json(
        { error: "Status bintang harus berupa boolean." },
        { status: 400 }
      );
    }

    const updated = await toggleMessageStar(Number(id), body.isStarred);
    const detail = await getWaConversationDetail(updated.conversationId, false);
    return NextResponse.json({ ok: true, updated, detail });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal memperbarui pesan.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: MessageRouteContext
) {
  const { errorResponse } = await requireApiPermission("chat.reply");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      scope?: unknown;
    };
    const scopeParam =
      typeof body.scope === "string"
        ? body.scope
        : request.nextUrl.searchParams.get("scope");

    if (scopeParam !== "me" && scopeParam !== "everyone") {
      return NextResponse.json(
        { error: 'Pilih mode hapus "me" atau "everyone".' },
        { status: 400 }
      );
    }

    const deleted = await deleteWaMessage(Number(id), scopeParam);
    const [detail, conversations] = await Promise.all([
      getWaConversationDetail(deleted.conversationId, false),
      listWaConversations(),
    ]);
    return NextResponse.json({ ok: true, deleted, detail, conversations });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal menghapus pesan.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
