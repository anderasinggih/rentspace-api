import { NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/api-auth";
import { listWaConversations } from "@/services/whatsapp.service";

export async function GET() {
  const { errorResponse } = await requireApiAdmin();
  if (errorResponse) {
    return errorResponse;
  }

  const conversations = await listWaConversations();
  return NextResponse.json({ conversations });
}
