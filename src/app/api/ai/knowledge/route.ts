import { NextRequest, NextResponse } from "next/server";
import { getMysqlErrorMessage, requireApiPermission } from "@/lib/api-auth";
import {
  createKnowledgeDoc,
  deleteKnowledgeDoc,
  importMarkdownKnowledge,
  listKnowledgeDocs,
  updateKnowledgeDoc,
} from "@/services/ai-knowledge.service";

export async function GET() {
  const { errorResponse } = await requireApiPermission("ai.view");
  if (errorResponse) {
    return errorResponse;
  }

  const docs = await listKnowledgeDocs();
  return NextResponse.json({ docs });
}

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("ai.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as {
      mode?: string;
      filename?: string;
      replaceDocId?: number | null;
      title?: string;
      slug?: string;
      contentMd?: string;
      isActive?: boolean;
    };

    const doc =
      body.mode === "import"
        ? await importMarkdownKnowledge({
            filename: String(body.filename ?? ""),
            contentMd: String(body.contentMd ?? ""),
            replaceDocId: body.replaceDocId ? Number(body.replaceDocId) : null,
          })
        : await createKnowledgeDoc({
            title: String(body.title ?? ""),
            slug: body.slug ? String(body.slug) : undefined,
            contentMd: String(body.contentMd ?? ""),
            isActive: body.isActive ?? true,
          });

    const docs = await listKnowledgeDocs();
    return NextResponse.json({ ok: true, doc, docs }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        error: getMysqlErrorMessage(
          error,
          "Gagal menyimpan dokumen knowledge .md."
        ),
      },
      { status: 400 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("ai.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as {
      id?: number;
      title?: string;
      contentMd?: string;
      isActive?: boolean;
    };

    const doc = await updateKnowledgeDoc({
      id: Number(body.id),
      title: String(body.title ?? ""),
      contentMd: String(body.contentMd ?? ""),
      isActive: Boolean(body.isActive),
    });

    const docs = await listKnowledgeDocs();
    return NextResponse.json({ ok: true, doc, docs });
  } catch (error) {
    return NextResponse.json(
      {
        error: getMysqlErrorMessage(
          error,
          "Gagal memperbarui dokumen knowledge .md."
        ),
      },
      { status: 400 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("ai.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as { id?: number };
    await deleteKnowledgeDoc(Number(body.id));
    const docs = await listKnowledgeDocs();
    return NextResponse.json({ ok: true, docs });
  } catch (error) {
    return NextResponse.json(
      {
        error: getMysqlErrorMessage(
          error,
          "Gagal menghapus dokumen knowledge .md."
        ),
      },
      { status: 400 }
    );
  }
}
