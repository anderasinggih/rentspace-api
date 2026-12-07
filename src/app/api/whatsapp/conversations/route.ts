import { NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import {
  listWaConversations,
  listWaLabels,
} from "@/services/whatsapp.service";

export async function GET() {
  const { errorResponse } = await requireApiPermission("chat.view");
  if (errorResponse) {
    return errorResponse;
  }

  const [conversations, labels] = await Promise.all([
    listWaConversations(),
    listWaLabels(),
  ]);
  return NextResponse.json({ conversations, labels });
}
