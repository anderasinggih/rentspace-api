import { NextRequest, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { listAiApiKeySlots } from "@/services/ai-keys.service";
import {
  generateRentalAiReply,
  listRecentAiLogs,
  type GeminiChatMessage,
} from "@/services/gemini.service";

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("ai.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as {
      prompt?: unknown;
      includeLiveContext?: unknown;
      enableTools?: unknown;
      history?: unknown;
    };

    const history: GeminiChatMessage[] = Array.isArray(body.history)
      ? body.history
          .filter(
            (item): item is { role: "user" | "model"; text: string } =>
              typeof item === "object" &&
              item !== null &&
              ((item as { role?: unknown }).role === "user" ||
                (item as { role?: unknown }).role === "model") &&
              typeof (item as { text?: unknown }).text === "string"
          )
          .slice(-12)
      : [];

    const result = await generateRentalAiReply({
      prompt: String(body.prompt ?? ""),
      history,
      includeLiveContext: body.includeLiveContext !== false,
      enableTools: body.enableTools === true,
    });

    const [slots, logs] = await Promise.all([
      listAiApiKeySlots(),
      listRecentAiLogs(30),
    ]);

    return NextResponse.json({ ok: true, result, slots, logs });
  } catch (error) {
    const [slots, logs] = await Promise.all([
      listAiApiKeySlots(),
      listRecentAiLogs(30),
    ]);
    const message =
      error instanceof Error
        ? error.message
        : "Gagal menguji respons Gemini AI.";
    return NextResponse.json(
      { error: message, slots, logs },
      { status: 400 }
    );
  }
}
