import { NextRequest, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import {
  getWaBotStatus,
  triggerWaBotAction,
} from "@/services/wa-gateway.service";

export async function GET() {
  const { errorResponse } = await requireApiPermission("chat.view");
  if (errorResponse) {
    return errorResponse;
  }

  const bot = await getWaBotStatus();
  return NextResponse.json({ bot });
}

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("chat.reply");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as { action?: unknown };
    if (body.action !== "reconnect" && body.action !== "logout") {
      return NextResponse.json(
        { error: "Aksi bot harus bernilai 'reconnect' atau 'logout'." },
        { status: 400 }
      );
    }

    const bot = await triggerWaBotAction(body.action);
    return NextResponse.json({ ok: true, bot });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal mengirim perintah ke WhatsApp Bot.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
