import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { branches, customers, orders, waConversations } from "@/db/schema";
import { assertNonEmpty, assertPositiveInt } from "@/lib/validation";

export interface QrisAttachment {
  orderId: number;
  imageDataUrl: string;
  caption: string;
}

export interface AiToolExecutionInput {
  name: string;
  args: Record<string, unknown>;
  conversationId?: number | null;
  senderPhone?: string | null;
  requestOrigin?: string | null;
  onOrderCreated?: (orderId: number) => void;
  onQrisAttachment?: (attachment: QrisAttachment) => void;
}

export async function findActiveBranch(branchQuery: string) {
  const cleaned = assertNonEmpty(branchQuery, "Cabang").toLowerCase();
  const branchRows = await db
    .select()
    .from(branches)
    .where(eq(branches.isActive, true))
    .orderBy(asc(branches.id));

  const matched = branchRows.find(
    (b) =>
      b.code.toLowerCase() === cleaned ||
      b.name.toLowerCase() === cleaned ||
      b.name.toLowerCase().includes(cleaned)
  );

  if (!matched) {
    throw new Error(
      `Cabang "${branchQuery}" tidak ditemukan. Cabang tersedia: ${branchRows.map((b) => `${b.name} (${b.code})`).join(", ")}.`
    );
  }
  return matched;
}

export function parseScheduleRange(
  startAtIso: string,
  durationHoursRaw: unknown
): { startAt: Date; endAt: Date; durationHours: number } {
  const startAt = new Date(assertNonEmpty(startAtIso, "Waktu mulai sewa"));
  if (Number.isNaN(startAt.getTime())) {
    throw new Error("Format waktu mulai sewa tidak valid.");
  }
  const durationHours = assertPositiveInt(durationHoursRaw, "Durasi jam sewa");
  const endAt = new Date(startAt.getTime() + durationHours * 3_600_000);
  return { startAt, endAt, durationHours };
}

export async function resolveConversationCustomerId(
  conversationId?: number | null
): Promise<number | null> {
  if (!conversationId) {
    return null;
  }

  const [conv] = await db
    .select({
      customerId: waConversations.customerId,
      phone: waConversations.phone,
    })
    .from(waConversations)
    .where(eq(waConversations.id, conversationId))
    .limit(1);

  if (conv?.customerId) {
    return conv.customerId;
  }
  if (!conv?.phone) {
    return null;
  }

  const [matchedCustomer] = await db
    .select({ id: customers.id })
    .from(customers)
    .where(eq(customers.phone, conv.phone))
    .limit(1);

  return matchedCustomer?.id ?? null;
}

export async function resolveOwnedOrder(input: {
  bookingCode?: string;
  conversationId?: number | null;
}) {
  const conversationCustomerId = await resolveConversationCustomerId(
    input.conversationId
  );
  const rawCode = (input.bookingCode ?? "").trim().toUpperCase();

  if (rawCode) {
    const matched = await db.query.orders.findFirst({
      where: eq(orders.bookingCode, rawCode),
      with: { status: true, items: true },
    });
    if (
      matched &&
      input.conversationId &&
      matched.customerId !== conversationCustomerId
    ) {
      throw new Error(
        "Pesanan tersebut bukan milik nomor WhatsApp ini. Setiap nomor hanya dapat mengakses pesanannya sendiri."
      );
    }
    return matched ?? null;
  }

  if (!conversationCustomerId) {
    return null;
  }

  const customerOrders = await db.query.orders.findMany({
    where: eq(orders.customerId, conversationCustomerId),
    with: { status: true, items: true },
    orderBy: [desc(orders.id)],
    limit: 5,
  });

  return (
    customerOrders.find(
      (ord) => ord.status.code !== "cancel" && ord.status.code !== "completed"
    ) ?? null
  );
}
