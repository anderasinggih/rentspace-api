import { NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { listAiApiKeySlots } from "@/services/ai-keys.service";
import { listKnowledgeDocs } from "@/services/ai-knowledge.service";
import { getGeminiConfig, listRecentAiLogs } from "@/services/gemini.service";

export async function GET() {
  const { errorResponse } = await requireApiPermission("ai.view");
  if (errorResponse) {
    return errorResponse;
  }

  const [config, slots, docs, logs] = await Promise.all([
    getGeminiConfig(),
    listAiApiKeySlots(),
    listKnowledgeDocs(),
    listRecentAiLogs(30),
  ]);

  return NextResponse.json({ config, slots, docs, logs });
}
