import { NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import {
  listWaConversations,
  listWaLabels,
} from "@/services/whatsapp.service";

export async function GET() {
  const { session, errorResponse } = await requireApiPermission("chat.view");
  if (errorResponse || !session) {
    return errorResponse;
  }

  const [conversations, labels] = await Promise.all([
    listWaConversations(session.allowedBranchIds),
    listWaLabels(),
  ]);
  return NextResponse.json({ conversations, labels });
}
