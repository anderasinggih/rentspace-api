import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { adminUsers } from "@/db/schema";
import { assertPositiveInt } from "@/lib/validation";

export type ChatFontSize = "xs" | "sm" | "md" | "lg";

const ALLOWED_FONT_SIZES = new Set<ChatFontSize>(["xs", "sm", "md", "lg"]);

export function assertChatFontSize(value: unknown): ChatFontSize {
  if (
    typeof value !== "string" ||
    !ALLOWED_FONT_SIZES.has(value as ChatFontSize)
  ) {
    throw new Error("Ukuran chat harus salah satu dari: xs, sm, md, lg.");
  }
  return value as ChatFontSize;
}

export async function getAdminChatFontSize(
  adminUserId: number
): Promise<ChatFontSize> {
  const id = assertPositiveInt(adminUserId, "ID akun admin");
  const [row] = await db
    .select({ chatFontSize: adminUsers.chatFontSize })
    .from(adminUsers)
    .where(eq(adminUsers.id, id))
    .limit(1);

  if (!row) {
    throw new Error("Akun admin tidak ditemukan.");
  }
  return row.chatFontSize;
}

export async function updateAdminChatFontSize(
  adminUserId: number,
  chatFontSize: ChatFontSize
): Promise<ChatFontSize> {
  const id = assertPositiveInt(adminUserId, "ID akun admin");
  const validSize = assertChatFontSize(chatFontSize);

  const [existing] = await db
    .select({ id: adminUsers.id })
    .from(adminUsers)
    .where(eq(adminUsers.id, id))
    .limit(1);

  if (!existing) {
    throw new Error("Akun admin tidak ditemukan.");
  }

  await db
    .update(adminUsers)
    .set({
      chatFontSize: validSize,
      updatedAt: new Date(),
    })
    .where(eq(adminUsers.id, id));

  return validSize;
}
