import { NextRequest, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { exportKnowledgeMarkdown } from "@/services/ai-knowledge.service";

interface ExportRouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(
  _request: NextRequest,
  context: ExportRouteContext
) {
  const { errorResponse } = await requireApiPermission("ai.view");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const { id } = await context.params;
    const exported = await exportKnowledgeMarkdown(id);
    return new NextResponse(exported.contentMd, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${exported.filename}"`,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal mengekspor dokumen Markdown.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
