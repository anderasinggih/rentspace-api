import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { waQuickReplies } from "@/db/schema";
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

export async function listWaQuickReplies(): Promise<WaQuickReplyDto[]> {
  return db
    .select({
      id: waQuickReplies.id,
      shortcut: waQuickReplies.shortcut,
      title: waQuickReplies.title,
      content: waQuickReplies.content,
    })
    .from(waQuickReplies)
    .orderBy(asc(waQuickReplies.shortcut), asc(waQuickReplies.id));
}

export async function upsertWaQuickReply(
  body: Record<string, unknown>
): Promise<WaQuickReplyDto[]> {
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

  return listWaQuickReplies();
}

export async function deleteWaQuickReply(
  rawId: unknown
): Promise<WaQuickReplyDto[]> {
  const id = assertPositiveInt(rawId, "ID template");
  await db.delete(waQuickReplies).where(eq(waQuickReplies.id, id));
  return listWaQuickReplies();
}
