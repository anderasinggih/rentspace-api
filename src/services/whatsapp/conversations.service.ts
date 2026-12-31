import "server-only";
import { and, asc, desc, eq, inArray, isNotNull, isNull, lte, or } from "drizzle-orm";
import { db } from "@/db";
import {
  branches,
  orders,
  waConversationLabels,
  waConversations,
  waLabels,
  waMessages,
} from "@/db/schema";
import { saveChatMediaBuffer } from "@/lib/media-storage";
import { isWaGroupJid } from "@/lib/route-slugs";
import { assertNonEmpty, assertPositiveInt } from "@/lib/validation";
import { updateConversationMemoryManual } from "../conversation-memory.service";
import { hydrateConversations, hydrateOrders } from "../db-hydrate.service";
import { fetchWaProfilePicture } from "../wa-gateway.service";
import {
  formatMessagePreview,
  getTakeoverDeadlineFromSettings,
} from "./shared";
import type {
  WaConversationDetailView,
  WaConversationSummaryView,
  WaLabelView,
} from "./types";

const ALLOWED_LABEL_TONES = new Set([
  "zinc",
  "blue",
  "emerald",
  "amber",
  "rose",
  "violet",
]);

function slugifyLabelName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

export async function listWaLabels(): Promise<WaLabelView[]> {
  const rows = await db
    .select()
    .from(waLabels)
    .orderBy(asc(waLabels.name), asc(waLabels.id));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    colorTone: row.colorTone,
  }));
}

export async function createWaLabel(input: {
  name: string;
  colorTone?: string;
}): Promise<WaLabelView> {
  const name = assertNonEmpty(input.name, "Nama label/grup").slice(0, 64);
  const slug = slugifyLabelName(name);
  if (!slug) {
    throw new Error("Nama label/grup harus mengandung huruf atau angka.");
  }

  const rawTone = (input.colorTone ?? "zinc").trim().toLowerCase();
  if (!ALLOWED_LABEL_TONES.has(rawTone)) {
    throw new Error("Pilihan warna label tidak valid.");
  }

  const [existing] = await db
    .select({ id: waLabels.id })
    .from(waLabels)
    .where(eq(waLabels.slug, slug))
    .limit(1);

  if (existing) {
    throw new Error(`Label "${name}" sudah ada.`);
  }

  const [inserted] = await db
    .insert(waLabels)
    .values({
      name,
      slug,
      colorTone: rawTone,
      createdAt: new Date(),
    })
    .$returningId();

  return {
    id: inserted.id,
    name,
    slug,
    colorTone: rawTone,
  };
}

export async function deleteWaLabel(labelId: number): Promise<void> {
  const id = assertPositiveInt(labelId, "ID label");
  const [existing] = await db
    .select({ id: waLabels.id })
    .from(waLabels)
    .where(eq(waLabels.id, id))
    .limit(1);

  if (!existing) {
    throw new Error("Label tidak ditemukan.");
  }

  await db.delete(waLabels).where(eq(waLabels.id, id));
}

export async function expireStaleHumanTakeovers(
  now = new Date()
): Promise<void> {
  await db
    .update(waConversations)
    .set({
      mode: "ai_auto",
      humanTakeoverUntil: null,
      updatedAt: now,
    })
    .where(
      and(
        eq(waConversations.mode, "human_takeover"),
        isNotNull(waConversations.humanTakeoverUntil),
        lte(waConversations.humanTakeoverUntil, now)
      )
    );
}

export async function listWaConversations(
  allowedBranchIds?: number[] | null
): Promise<WaConversationSummaryView[]> {
  await expireStaleHumanTakeovers();
  const scopedIds = Array.isArray(allowedBranchIds) ? allowedBranchIds : null;
  const whereClause =
    scopedIds === null
      ? undefined
      : scopedIds.length > 0
        ? or(
            isNull(waConversations.branchId),
            inArray(waConversations.branchId, scopedIds)
          )
        : isNull(waConversations.branchId);

  const rawRows = await db
    .select()
    .from(waConversations)
    .where(whereClause)
    .orderBy(
      desc(waConversations.isPinned),
      desc(waConversations.lastMessageAt),
      desc(waConversations.id)
    );

  const hydrated = await hydrateConversations(rawRows);
  const convIds = hydrated.map((r) => r.id);
  const branchIds = Array.from(
    new Set(
      hydrated
        .map((r) => r.branchId)
        .filter((id): id is number => id !== null)
    )
  );
  const [branchRows, allConvMessages] = await Promise.all([
    branchIds.length > 0
      ? db.select().from(branches).where(inArray(branches.id, branchIds))
      : Promise.resolve([]),
    convIds.length > 0
      ? db
          .select()
          .from(waMessages)
          .where(inArray(waMessages.conversationId, convIds))
          .orderBy(desc(waMessages.createdAt), desc(waMessages.id))
      : Promise.resolve([]),
  ]);
  const branchMap = new Map(branchRows.map((b) => [b.id, b]));
  const lastMessageByConv = new Map<number, (typeof allConvMessages)[number]>();
  for (const msg of allConvMessages) {
    if (!lastMessageByConv.has(msg.conversationId)) {
      lastMessageByConv.set(msg.conversationId, msg);
    }
  }

  return hydrated.map((row) => ({
    id: row.id,
    waJid: row.waJid,
    isGroup: isWaGroupJid(row.waJid),
    phone: row.phone,
    displayName: row.displayName,
    avatarUrl: row.avatarUrl ?? null,
    customerId: row.customerId,
    customerName: row.customer?.fullNameKtp ?? null,
    branchId: row.branchId ?? null,
    branchName: row.branchId
      ? (branchMap.get(row.branchId)?.name ?? null)
      : null,
    mode: row.mode,
    humanTakeoverUntil: row.humanTakeoverUntil
      ? row.humanTakeoverUntil.toISOString()
      : null,
    isPinned: row.isPinned,
    isMarkedUnread: row.isMarkedUnread,
    adminNotes: row.adminNotes ?? null,
    aiMemoryNotes: row.aiMemoryNotes ?? null,
    aiMemoryUpdatedAt: row.aiMemoryUpdatedAt
      ? row.aiMemoryUpdatedAt.toISOString()
      : null,
    labels: row.labels.map((item) => ({
      id: item.label.id,
      name: item.label.name,
      slug: item.label.slug,
      colorTone: item.label.colorTone,
    })),
    lastMessageAt: row.lastMessageAt.toISOString(),
    unreadCount: row.unreadCount,
    lastMessagePreview: formatMessagePreview(lastMessageByConv.get(row.id)),
  }));
}

export async function getWaConversationDetail(
  conversationId: number,
  markAsRead = true
): Promise<WaConversationDetailView> {
  const id = assertPositiveInt(conversationId, "ID percakapan");
  await expireStaleHumanTakeovers();

  const [baseConv] = await db
    .select()
    .from(waConversations)
    .where(eq(waConversations.id, id))
    .limit(1)
    .then(hydrateConversations);

  if (!baseConv) {
    throw new Error("Percakapan WhatsApp tidak ditemukan.");
  }

  const [branchRow, msgRows] = await Promise.all([
    baseConv.branchId
      ? db
          .select()
          .from(branches)
          .where(eq(branches.id, baseConv.branchId))
          .limit(1)
          .then((r) => r[0] ?? null)
      : Promise.resolve(null),
    db
      .select()
      .from(waMessages)
      .where(eq(waMessages.conversationId, id))
      .orderBy(asc(waMessages.createdAt), asc(waMessages.id)),
  ]);

  const row = {
    ...baseConv,
    branch: branchRow,
    messages: msgRows,
  };

  if (markAsRead && (row.unreadCount > 0 || row.isMarkedUnread)) {
    await db
      .update(waConversations)
      .set({ unreadCount: 0, isMarkedUnread: false, updatedAt: new Date() })
      .where(eq(waConversations.id, id));
  }

  const customerOrders = row.customerId
    ? await db
        .select()
        .from(orders)
        .where(eq(orders.customerId, row.customerId))
        .orderBy(desc(orders.id))
        .limit(10)
        .then(hydrateOrders)
    : [];

  const messageMap = new Map(row.messages.map((msg) => [msg.id, msg]));

  return {
    conversation: {
      id: row.id,
      waJid: row.waJid,
      isGroup: isWaGroupJid(row.waJid),
      phone: row.phone,
      displayName: row.displayName,
      avatarUrl: row.avatarUrl ?? null,
      customerId: row.customerId,
      customerName: row.customer?.fullNameKtp ?? null,
      branchId: row.branchId ?? null,
      branchName: row.branch?.name ?? null,
      mode: row.mode,
      humanTakeoverUntil: row.humanTakeoverUntil
        ? row.humanTakeoverUntil.toISOString()
        : null,
      isPinned: row.isPinned,
      isMarkedUnread: markAsRead ? false : row.isMarkedUnread,
      adminNotes: row.adminNotes ?? null,
      aiMemoryNotes: row.aiMemoryNotes ?? null,
      aiMemoryUpdatedAt: row.aiMemoryUpdatedAt
        ? row.aiMemoryUpdatedAt.toISOString()
        : null,
      labels: row.labels.map((item) => ({
        id: item.label.id,
        name: item.label.name,
        slug: item.label.slug,
        colorTone: item.label.colorTone,
      })),
      lastMessageAt: row.lastMessageAt.toISOString(),
      unreadCount: markAsRead ? 0 : row.unreadCount,
      lastMessagePreview: formatMessagePreview(
        row.messages[row.messages.length - 1]
      ),
    },
    messages: row.messages.map((msg) => {
      const parent = msg.replyToMessageId
        ? messageMap.get(msg.replyToMessageId)
        : undefined;
      return {
        id: msg.id,
        conversationId: msg.conversationId,
        externalId: msg.externalId ?? null,
        replyToMessageId: msg.replyToMessageId ?? null,
        replyTo: parent
          ? {
              id: parent.id,
              senderType: parent.senderType,
              body: formatMessagePreview(parent) ?? "",
            }
          : null,
        direction: msg.direction,
        senderType: msg.senderType,
        messageType: msg.messageType,
        body: msg.body,
        mediaUrl: msg.mediaUrl,
        mediaMimeType: msg.mediaMimeType ?? null,
        mediaFileName: msg.mediaFileName ?? null,
        isStarred: msg.isStarred,
        deliveryStatus: msg.deliveryStatus,
        errorMessage: msg.errorMessage,
        createdAt: msg.createdAt.toISOString(),
      };
    }),
    customerProfile: row.customer
      ? {
          id: row.customer.id,
          fullNameKtp: row.customer.fullNameKtp,
          phone: row.customer.phone,
          email: row.customer.email,
          address: row.customer.address,
          status: row.customer.status,
        }
      : null,
    customerOrders: customerOrders.map((order) => ({
      id: order.id,
      bookingCode: order.bookingCode,
      statusLabel: order.status.label,
      totalAmount: order.totalAmount,
      paidAmount: order.paidAmount,
    })),
  };
}

export async function updateConversationMeta(input: {
  conversationId: number;
  mode?: "ai_auto" | "human_takeover";
  isPinned?: boolean;
  isMarkedUnread?: boolean;
  adminNotes?: string | null;
  aiMemoryNotes?: string | null;
  branchId?: number | null;
  labelIds?: number[];
}): Promise<void> {
  const id = assertPositiveInt(input.conversationId, "ID percakapan");
  const [existing] = await db
    .select({ id: waConversations.id })
    .from(waConversations)
    .where(eq(waConversations.id, id))
    .limit(1);

  if (!existing) {
    throw new Error("Percakapan WhatsApp tidak ditemukan.");
  }

  const now = new Date();
  const patch: Partial<typeof waConversations.$inferInsert> = {
    updatedAt: now,
  };

  if (input.mode !== undefined) {
    patch.mode = input.mode;
    patch.humanTakeoverUntil =
      input.mode === "human_takeover"
        ? await getTakeoverDeadlineFromSettings(now)
        : null;
  }
  if (input.isPinned !== undefined) {
    patch.isPinned = input.isPinned;
  }
  if (input.isMarkedUnread !== undefined) {
    patch.isMarkedUnread = input.isMarkedUnread;
    if (!input.isMarkedUnread) {
      patch.unreadCount = 0;
    }
  }
  if (input.adminNotes !== undefined) {
    const trimmed = input.adminNotes?.trim() ?? "";
    patch.adminNotes = trimmed.length > 0 ? trimmed : null;
  }
  if (input.branchId !== undefined) {
    patch.branchId =
      input.branchId === null
        ? null
        : assertPositiveInt(input.branchId, "Cabang percakapan");
  }

  await db
    .update(waConversations)
    .set(patch)
    .where(eq(waConversations.id, id));

  if (input.aiMemoryNotes !== undefined) {
    await updateConversationMemoryManual(id, input.aiMemoryNotes);
  }

  if (input.labelIds !== undefined) {
    const uniqueIds = Array.from(
      new Set(
        input.labelIds.map((lblId) => assertPositiveInt(lblId, "ID label"))
      )
    );

    if (uniqueIds.length > 0) {
      const validRows = await db
        .select({ id: waLabels.id })
        .from(waLabels)
        .where(inArray(waLabels.id, uniqueIds));

      if (validRows.length !== uniqueIds.length) {
        throw new Error("Salah satu label yang dipilih tidak ditemukan.");
      }
    }

    await db
      .delete(waConversationLabels)
      .where(eq(waConversationLabels.conversationId, id));

    if (uniqueIds.length > 0) {
      await db.insert(waConversationLabels).values(
        uniqueIds.map((labelId) => ({
          conversationId: id,
          labelId,
          createdAt: now,
        }))
      );
    }
  }
}

export async function syncConversationAvatar(
  conversationId: number,
  force = false
): Promise<string | null> {
  const id = assertPositiveInt(conversationId, "ID percakapan");
  const [conv] = await db
    .select({
      id: waConversations.id,
      waJid: waConversations.waJid,
      avatarUrl: waConversations.avatarUrl,
    })
    .from(waConversations)
    .where(eq(waConversations.id, id))
    .limit(1);

  if (!conv) {
    throw new Error("Percakapan WhatsApp tidak ditemukan.");
  }

  if (!force && conv.avatarUrl) {
    return conv.avatarUrl;
  }

  const fetched = await fetchWaProfilePicture(conv.waJid, force);
  if (!fetched) {
    return conv.avatarUrl ?? null;
  }

  const stored = await saveChatMediaBuffer({
    buffer: fetched.buffer,
    mimeType: fetched.mimeType,
    originalName: `avatar-${conv.id}.jpg`,
  });

  await db
    .update(waConversations)
    .set({
      avatarUrl: stored.mediaUrl,
      updatedAt: new Date(),
    })
    .where(eq(waConversations.id, conv.id));

  return stored.mediaUrl;
}
