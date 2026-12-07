import { asc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { waQuickReplies } from "@/db/schema";
import { requireApiPermission } from "@/lib/api-auth";
import { assertNonEmpty, assertPositiveInt } from "@/lib/validation";

export interface WaQuickReplyDto {
  id: number;
  shortcut: string;
  title: string;
  content: string;
}

function normalizeShortcut(raw: unknown): string {
  const cleaned = assertNonEmpty(raw, "Shortcut")
    .trim()
    .toLowerCase()
    .replace(/^\/+/, "")
    .replace(/[^a-z0-9_-]+/g, "")
    .slice(0, 48);
  if (!cleaned || cleaned === "validate") {
    throw new Error(
      'Shortcut wajib huruf/angka (misal "lokasi") dan tidak boleh "validate".'
    );
  }
  return cleaned;
}

async function listQuickReplies(): Promise<WaQuickReplyDto[]> {
  const rows = await db
    .select({
      id: waQuickReplies.id,
      shortcut: waQuickReplies.shortcut,
      title: waQuickReplies.title,
      content: waQuickReplies.content,
    })
    .from(waQuickReplies)
    .orderBy(asc(waQuickReplies.shortcut), asc(waQuickReplies.id));
  return rows;
}

export async function GET() {
  const { errorResponse } = await requireApiPermission("chat.view");
  if (errorResponse) {
    return errorResponse;
  }
  const items = await listQuickReplies();
  return NextResponse.json({ items });
}

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("chat.reply");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const shortcut = normalizeShortcut(body.shortcut);
    const title = assertNonEmpty(body.title, "Judul template").slice(0, 120);
    const content = assertNonEmpty(body.content, "Isi pesan template");
    const now = new Date();

    await db
      .insert(waQuickReplies)
      .values({
        shortcut,
        title,
        content,
        createdAt: now,
        updatedAt: now,
      })
      .onDuplicateKeyUpdate({
        set: {
          title,
          content,
          updatedAt: now,
        },
      });

    const items = await listQuickReplies();
    return NextResponse.json({ ok: true, items }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal menyimpan template cepat.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("chat.reply");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const rawId = request.nextUrl.searchParams.get("id");
    const id = assertPositiveInt(rawId, "ID template");
    await db.delete(waQuickReplies).where(eq(waQuickReplies.id, id));
    const items = await listQuickReplies();
    return NextResponse.json({ ok: true, items });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal menghapus template cepat.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
