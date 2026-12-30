import { NextRequest, NextResponse } from "next/server";
import { getApiErrorStatus, requireApiPermission } from "@/lib/api-auth";
import { assertBranchAccess } from "@/lib/branch-scope";
import { getChatThreadHref } from "@/lib/route-slugs";
import { recordActivity } from "@/services/activity.service";
import { assertConversationBranchAccess } from "@/services/branch-guard.service";
import {
  getWaConversationDetail,
  listWaConversations,
  updateConversationMeta,
} from "@/services/whatsapp.service";

interface ConversationRouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(
  _request: NextRequest,
  context: ConversationRouteContext
) {
  const { session, errorResponse } = await requireApiPermission("chat.view");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const { id } = await context.params;
    const convId = Number(id);
    await assertConversationBranchAccess(session, convId);
    const detail = await getWaConversationDetail(convId, true);
    return NextResponse.json(detail);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal memuat percakapan.";
    return NextResponse.json(
      { error: message },
      { status: getApiErrorStatus(error) }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: ConversationRouteContext
) {
  const { session, errorResponse } = await requireApiPermission("chat.reply");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const { id } = await context.params;
    const conversationId = Number(id);
    await assertConversationBranchAccess(session, conversationId);
    const body = (await request.json()) as {
      mode?: unknown;
      isPinned?: unknown;
      isMarkedUnread?: unknown;
      adminNotes?: unknown;
      aiMemoryNotes?: unknown;
      branchId?: unknown;
      labelIds?: unknown;
    };

    const patch: Parameters<typeof updateConversationMeta>[0] = {
      conversationId,
    };
    let hasUpdate = false;

    if (body.mode !== undefined) {
      if (body.mode !== "ai_auto" && body.mode !== "human_takeover") {
        return NextResponse.json(
          { error: "Mode percakapan harus 'ai_auto' atau 'human_takeover'." },
          { status: 400 }
        );
      }
      patch.mode = body.mode;
      hasUpdate = true;
    }

    if (body.isPinned !== undefined) {
      if (typeof body.isPinned !== "boolean") {
        return NextResponse.json(
          { error: "Nilai pin harus berupa boolean." },
          { status: 400 }
        );
      }
      patch.isPinned = body.isPinned;
      hasUpdate = true;
    }

    if (body.isMarkedUnread !== undefined) {
      if (typeof body.isMarkedUnread !== "boolean") {
        return NextResponse.json(
          { error: "Nilai tanda belum dibaca harus berupa boolean." },
          { status: 400 }
        );
      }
      patch.isMarkedUnread = body.isMarkedUnread;
      hasUpdate = true;
    }

    if (body.adminNotes !== undefined) {
      if (body.adminNotes !== null && typeof body.adminNotes !== "string") {
        return NextResponse.json(
          { error: "Catatan admin harus berupa teks." },
          { status: 400 }
        );
      }
      patch.adminNotes = body.adminNotes;
      hasUpdate = true;
    }

    if (body.aiMemoryNotes !== undefined) {
      if (
        body.aiMemoryNotes !== null &&
        typeof body.aiMemoryNotes !== "string"
      ) {
        return NextResponse.json(
          { error: "Catatan memori konteks AI harus berupa teks." },
          { status: 400 }
        );
      }
      patch.aiMemoryNotes = body.aiMemoryNotes;
      hasUpdate = true;
    }

    if (body.branchId !== undefined) {
      if (body.branchId === null || body.branchId === "") {
        patch.branchId = null;
      } else {
        const nextBranchId = Number(body.branchId);
        if (!Number.isInteger(nextBranchId) || nextBranchId <= 0) {
          return NextResponse.json(
            { error: "ID cabang percakapan tidak valid." },
            { status: 400 }
          );
        }
        assertBranchAccess(session, nextBranchId, "Tautkan cabang chat");
        patch.branchId = nextBranchId;
      }
      hasUpdate = true;
    }

    if (body.labelIds !== undefined) {
      if (!Array.isArray(body.labelIds)) {
        return NextResponse.json(
          { error: "Daftar label harus berupa array." },
          { status: 400 }
        );
      }
      patch.labelIds = body.labelIds.map((item) => Number(item));
      hasUpdate = true;
    }

    if (!hasUpdate) {
      return NextResponse.json(
        { error: "Tidak ada perubahan yang dikirim." },
        { status: 400 }
      );
    }

    await updateConversationMeta(patch);
    const [detail, conversations] = await Promise.all([
      getWaConversationDetail(conversationId, false),
      listWaConversations(session.allowedBranchIds),
    ]);
    if (
      patch.mode !== undefined ||
      patch.adminNotes !== undefined ||
      patch.aiMemoryNotes !== undefined
    ) {
      const label =
        detail.conversation.customerName ??
        detail.conversation.displayName ??
        detail.conversation.phone;
      await recordActivity({
        actorType: "admin",
        actorUserId: session.userId,
        actorName: session.displayName,
        branchId: detail.conversation.branchId,
        module: "chat",
        action:
          patch.mode !== undefined
            ? "chat.mode_changed"
            : patch.aiMemoryNotes !== undefined
              ? "chat.memory_updated"
              : "chat.notes_updated",
        entityType: "conversation",
        entityId: detail.conversation.phone,
        entityLabel: label,
        entityHref: getChatThreadHref(detail.conversation),
        summary:
          patch.mode !== undefined
            ? `Mengubah mode chat ${label} ke ${patch.mode === "ai_auto" ? "AI Auto" : "Mode Admin"}`
            : patch.aiMemoryNotes !== undefined
              ? `Memperbarui memori konteks AI chat ${label}`
              : `Memperbarui catatan internal chat ${label}`,
      });
    }
    return NextResponse.json({ ok: true, detail, conversations });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal memperbarui percakapan.";
    return NextResponse.json(
      { error: message },
      { status: getApiErrorStatus(error) }
    );
  }
}
