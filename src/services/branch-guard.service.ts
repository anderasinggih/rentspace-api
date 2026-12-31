import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  financialTransactions,
  orders,
  unitMaintenances,
  units,
  waConversations,
  waMessages,
} from "@/db/schema";
import {
  assertBranchAccess,
  isAllBranchesActor,
  type BranchScopeActor,
} from "@/lib/branch-scope";
import { assertPositiveInt } from "@/lib/validation";

export async function assertOrderBranchAccess(
  actor: BranchScopeActor,
  rawOrderId: unknown
): Promise<number> {
  const orderId = assertPositiveInt(rawOrderId, "ID transaksi");
  const [row] = await db
    .select({ branchId: orders.branchId })
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1);

  if (!row) {
    throw new Error("Transaksi tidak ditemukan.");
  }

  assertBranchAccess(actor, row.branchId, `Transaksi #${orderId}`);
  return row.branchId;
}

export async function assertUnitBranchAccess(
  actor: BranchScopeActor,
  rawUnitId: unknown
): Promise<number> {
  const unitId = assertPositiveInt(rawUnitId, "ID unit");
  const [row] = await db
    .select({ branchId: units.branchId })
    .from(units)
    .where(eq(units.id, unitId))
    .limit(1);

  if (!row) {
    throw new Error("Unit tidak ditemukan.");
  }

  assertBranchAccess(actor, row.branchId, `Unit #${unitId}`);
  return row.branchId;
}

export async function assertMaintenanceBranchAccess(
  actor: BranchScopeActor,
  rawMaintenanceId: unknown
): Promise<number> {
  const maintId = assertPositiveInt(rawMaintenanceId, "ID maintenance");
  const [row] = await db
    .select({ branchId: units.branchId })
    .from(unitMaintenances)
    .innerJoin(units, eq(unitMaintenances.unitId, units.id))
    .where(eq(unitMaintenances.id, maintId))
    .limit(1);

  if (!row) {
    throw new Error("Jadwal maintenance tidak ditemukan.");
  }

  assertBranchAccess(actor, row.branchId, `Maintenance #${maintId}`);
  return row.branchId;
}

export async function assertFinanceEntryBranchAccess(
  actor: BranchScopeActor,
  rawEntryId: unknown
): Promise<number> {
  const entryId = assertPositiveInt(rawEntryId, "ID transaksi keuangan");
  const [row] = await db
    .select({ branchId: financialTransactions.branchId })
    .from(financialTransactions)
    .where(eq(financialTransactions.id, entryId))
    .limit(1);

  if (!row) {
    throw new Error("Catatan keuangan tidak ditemukan.");
  }

  assertBranchAccess(actor, row.branchId, `Catatan kas #${entryId}`);
  return row.branchId;
}

export async function assertConversationBranchAccess(
  actor: BranchScopeActor,
  rawConversationId: unknown
): Promise<number | null> {
  const conversationId = assertPositiveInt(rawConversationId, "ID percakapan");
  const [row] = await db
    .select({ branchId: waConversations.branchId })
    .from(waConversations)
    .where(eq(waConversations.id, conversationId))
    .limit(1);

  if (!row) {
    throw new Error("Percakapan WhatsApp tidak ditemukan.");
  }

  if (!isAllBranchesActor(actor) && row.branchId !== null) {
    assertBranchAccess(actor, row.branchId, `Percakapan #${conversationId}`);
  }
  return row.branchId;
}

export async function assertMessageBranchAccess(
  actor: BranchScopeActor,
  rawMessageId: unknown
): Promise<{ conversationId: number; branchId: number | null }> {
  const messageId = assertPositiveInt(rawMessageId, "ID pesan");
  const [msg] = await db
    .select({ conversationId: waMessages.conversationId })
    .from(waMessages)
    .where(eq(waMessages.id, messageId))
    .limit(1);

  if (!msg) {
    throw new Error("Pesan WhatsApp tidak ditemukan.");
  }

  const branchId = await assertConversationBranchAccess(
    actor,
    msg.conversationId
  );
  return { conversationId: msg.conversationId, branchId };
}

export async function assertMediaFileBranchAccess(
  actor: BranchScopeActor,
  fileName: string
): Promise<void> {
  if (isAllBranchesActor(actor)) {
    return;
  }
  const mediaPath = `/api/whatsapp/media/${fileName}`;
  const [row] = await db
    .select({ branchId: waConversations.branchId })
    .from(waMessages)
    .innerJoin(
      waConversations,
      eq(waMessages.conversationId, waConversations.id)
    )
    .where(and(eq(waMessages.mediaUrl, mediaPath)))
    .limit(1);

  if (row && row.branchId !== null) {
    assertBranchAccess(actor, row.branchId, `Media ${fileName}`);
  }
}
