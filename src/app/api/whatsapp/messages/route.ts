import { NextRequest, NextResponse } from "next/server";
import { getApiErrorStatus, requireApiPermission } from "@/lib/api-auth";
import {
  assertConversationBranchAccess,
  assertOrderBranchAccess,
} from "@/services/branch-guard.service";
import {
  getWaConversationDetail,
  listWaConversations,
  sendAdminChatMessage,
  sendAdminMediaMessage,
  sendOrderInvoiceToChat,
} from "@/services/whatsapp.service";

export async function POST(request: NextRequest) {
  const { session, errorResponse } = await requireApiPermission("chat.reply");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const conversationId = Number(formData.get("conversationId"));
      await assertConversationBranchAccess(session, conversationId);
      const file = formData.get("file");
      const caption = String(formData.get("caption") ?? "");
      const ptt = formData.get("ptt") === "1" || formData.get("ptt") === "true";
      const rawReplyId = formData.get("replyToMessageId");
      const replyToMessageId =
        rawReplyId && String(rawReplyId).trim().length > 0
          ? Number(rawReplyId)
          : null;

      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "File media wajib dilampirkan." },
          { status: 400 }
        );
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      await sendAdminMediaMessage({
        conversationId,
        buffer,
        mimeType: file.type || null,
        fileName: file.name || null,
        caption,
        ptt,
        replyToMessageId,
      });

      const [detail, conversations] = await Promise.all([
        getWaConversationDetail(conversationId, true),
        listWaConversations(session.allowedBranchIds),
      ]);
      return NextResponse.json({ ok: true, detail, conversations });
    }

    const body = (await request.json()) as {
      type?: unknown;
      conversationId?: unknown;
      text?: unknown;
      orderId?: unknown;
      replyToMessageId?: unknown;
    };

    const conversationId = Number(body.conversationId);
    await assertConversationBranchAccess(session, conversationId);
    const forwardedProto = request.headers.get("x-forwarded-proto");
    const forwardedHost = request.headers.get("x-forwarded-host");
    const requestOrigin =
      forwardedProto && forwardedHost
        ? `${forwardedProto}://${forwardedHost}`
        : request.nextUrl.origin;

    if (body.type === "invoice") {
      await assertOrderBranchAccess(session, body.orderId);
      const result = await sendOrderInvoiceToChat({
        conversationId,
        orderId: Number(body.orderId),
        requestOrigin,
      });
      const [detail, conversations] = await Promise.all([
        getWaConversationDetail(conversationId, true),
        listWaConversations(session.allowedBranchIds),
      ]);
      return NextResponse.json({ ok: true, ...result, detail, conversations });
    }

    const replyToMessageId =
      body.replyToMessageId !== undefined && body.replyToMessageId !== null
        ? Number(body.replyToMessageId)
        : null;

    await sendAdminChatMessage({
      conversationId,
      text: String(body.text ?? ""),
      replyToMessageId,
      requestOrigin,
    });
    const [detail, conversations] = await Promise.all([
      getWaConversationDetail(conversationId, true),
      listWaConversations(session.allowedBranchIds),
    ]);
    return NextResponse.json({ ok: true, detail, conversations });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal mengirim pesan WhatsApp.";
    return NextResponse.json(
      { error: message },
      { status: getApiErrorStatus(error) }
    );
  }
}
