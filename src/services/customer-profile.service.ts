import "server-only";
import { and, desc, eq, inArray, or } from "drizzle-orm";
import { db } from "@/db";
import { customers, orders, waConversations, waMessages } from "@/db/schema";
import {
  getChatContactSlug,
  getChatProfileHref,
  getChatThreadHref,
  getCustomerProfileHref,
  isLegacyNumericId,
} from "@/lib/route-slugs";
import { assertPositiveInt } from "@/lib/validation";
import { normalizePhoneTo08 } from "@/lib/whatsapp-format";
import {
  resolveCustomerLevel,
  type CrmStatusItem,
  type CrmStatusTone,
  type CustomerLevelProgress,
} from "@/lib/crm-level";
import type {
  CommunicationStyle,
  RentalPurposeItem,
} from "@/lib/rental-purpose";
import {
  listCrmLevels,
  listCrmStatuses,
  listRentalPurposes,
} from "./crm-config.service";
import type { CustomerPersonalizationView } from "./personalization.service";
import { listWaLabels, type WaLabelView } from "./whatsapp.service";

export interface CustomerProfileMediaItem {
  id: number;
  messageType: "image" | "video" | "audio" | "document";
  mediaUrl: string;
  mediaMimeType: string | null;
  mediaFileName: string | null;
  body: string;
  direction: "inbound" | "outbound";
  senderType: "customer" | "ai" | "admin" | "system";
  createdAt: string;
}

export interface CustomerProfileLinkItem {
  messageId: number;
  url: string;
  context: string;
  createdAt: string;
}

export interface CustomerProfileStarredItem {
  id: number;
  senderType: "customer" | "ai" | "admin" | "system";
  direction: "inbound" | "outbound";
  messageType: "text" | "image" | "video" | "audio" | "document";
  body: string;
  mediaUrl: string | null;
  mediaFileName: string | null;
  createdAt: string;
}

export interface CustomerProfileOrderItem {
  id: number;
  bookingCode: string;
  statusCode: string;
  statusLabel: string;
  branchName: string;
  unitSummary: string;
  startAt: string;
  endAt: string;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  source: "admin" | "whatsapp";
  rentalPurposeCode: string | null;
  rentalPurposeLabel: string | null;
  rentalPurposeDetail: string | null;
}

export interface CustomerFullProfileView {
  customer: {
    id: number;
    fullNameKtp: string;
    phone: string;
    email: string;
    address: string;
    notes: string | null;
    status: string;
    statusMeta: {
      code: string;
      label: string;
      colorTone: CrmStatusTone;
      blocksBooking: boolean;
    };
    createdAt: string;
  } | null;
  personalization: CustomerPersonalizationView | null;
  availablePurposes: RentalPurposeItem[];
  level: CustomerLevelProgress;
  availableStatuses: CrmStatusItem[];
  stats: {
    totalOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    activeOrders: number;
    totalSpent: number;
    unpaidTotal: number;
  };
  conversation: {
    id: number;
    waJid: string;
    phone: string;
    displayName: string | null;
    avatarUrl: string | null;
    mode: "ai_auto" | "human_takeover";
    isPinned: boolean;
    isMarkedUnread: boolean;
    adminNotes: string | null;
    lastMessageAt: string;
    labels: WaLabelView[];
  } | null;
  availableLabels: WaLabelView[];
  orders: CustomerProfileOrderItem[];
  mediaItems: CustomerProfileMediaItem[];
  links: CustomerProfileLinkItem[];
  starredMessages: CustomerProfileStarredItem[];
}

const URL_EXTRACT_REGEX = /https?:\/\/[^\s<>]+/gi;

export async function getCustomerFullProfile(input: {
  customerId?: number | null;
  conversationId?: number | null;
  allowedBranchIds?: number[] | null;
}): Promise<CustomerFullProfileView> {
  const [availableLabels, availableStatuses, levelRules, availablePurposes] =
    await Promise.all([
      listWaLabels(),
      listCrmStatuses(false),
      listCrmLevels(),
      listRentalPurposes(false),
    ]);
  const purposeByCode = new Map(availablePurposes.map((p) => [p.code, p]));

  let customerRow: typeof customers.$inferSelect | null = null;
  let conversationRow:
    | (typeof waConversations.$inferSelect & {
        labels: Array<{ label: typeof import("@/db/schema").waLabels.$inferSelect }>;
      })
    | null = null;

  if (input.conversationId) {
    const convId = assertPositiveInt(input.conversationId, "ID percakapan");
    const foundConv = await db.query.waConversations.findFirst({
      where: eq(waConversations.id, convId),
      with: {
        customer: true,
        labels: { with: { label: true } },
      },
    });
    if (!foundConv) {
      throw new Error("Percakapan WhatsApp tidak ditemukan.");
    }
    conversationRow = foundConv;
    if (foundConv.customer) {
      customerRow = foundConv.customer;
    } else if (foundConv.phone) {
      const [matchedByPhone] = await db
        .select()
        .from(customers)
        .where(eq(customers.phone, foundConv.phone))
        .limit(1);
      if (matchedByPhone) {
        customerRow = matchedByPhone;
      }
    }
  } else if (input.customerId) {
    const custId = assertPositiveInt(input.customerId, "ID penyewa");
    const [foundCust] = await db
      .select()
      .from(customers)
      .where(eq(customers.id, custId))
      .limit(1);
    if (!foundCust) {
      throw new Error("Data penyewa tidak ditemukan.");
    }
    customerRow = foundCust;

    const linkedConv = await db.query.waConversations.findFirst({
      where: eq(waConversations.customerId, custId),
      with: {
        labels: { with: { label: true } },
      },
      orderBy: [desc(waConversations.lastMessageAt)],
    });

    if (linkedConv) {
      conversationRow = linkedConv;
    } else {
      const phoneConv = await db.query.waConversations.findFirst({
        where: eq(waConversations.phone, foundCust.phone),
        with: {
          labels: { with: { label: true } },
        },
        orderBy: [desc(waConversations.lastMessageAt)],
      });
      conversationRow = phoneConv ?? null;
    }
  } else {
    throw new Error("Parameter customerId atau conversationId wajib diisi.");
  }

  const scopedBranchIds = Array.isArray(input.allowedBranchIds)
    ? input.allowedBranchIds
    : null;

  if (
    scopedBranchIds !== null &&
    conversationRow &&
    conversationRow.branchId !== null &&
    !scopedBranchIds.includes(conversationRow.branchId)
  ) {
    conversationRow = null;
  }

  const orderRows =
    customerRow && (scopedBranchIds === null || scopedBranchIds.length > 0)
      ? await db.query.orders.findMany({
          where: scopedBranchIds
            ? and(
                eq(orders.customerId, customerRow.id),
                inArray(orders.branchId, scopedBranchIds)
              )
            : eq(orders.customerId, customerRow.id),
          with: {
            status: true,
            branch: true,
            items: {
              with: {
                unit: { with: { unitModel: true } },
              },
            },
          },
          orderBy: [desc(orders.id)],
          limit: 50,
        })
      : [];

  let completedOrders = 0;
  let cancelledOrders = 0;
  let activeOrders = 0;
  let totalSpent = 0;
  let unpaidTotal = 0;

  const formattedOrders: CustomerProfileOrderItem[] = orderRows.map((ord) => {
    const remainingAmount =
      ord.status.code === "cancel"
        ? 0
        : Math.max(0, ord.totalAmount - ord.paidAmount);

    if (ord.status.code === "completed") {
      completedOrders += 1;
    } else if (ord.status.code === "cancel") {
      cancelledOrders += 1;
    } else {
      activeOrders += 1;
      unpaidTotal += remainingAmount;
    }

    if (ord.status.code !== "cancel") {
      totalSpent += ord.paidAmount;
    }

    const unitSummary = ord.items
      .map((item) => `${item.unit.unitModel.name} (${item.unit.unitCode})`)
      .join(", ");

    return {
      id: ord.id,
      bookingCode: ord.bookingCode,
      statusCode: ord.status.code,
      statusLabel: ord.status.label,
      branchName: ord.branch.name,
      unitSummary: unitSummary || "-",
      startAt: ord.startAt.toISOString(),
      endAt: ord.endAt.toISOString(),
      totalAmount: ord.totalAmount,
      paidAmount: ord.paidAmount,
      remainingAmount,
      source: ord.source,
      rentalPurposeCode: ord.rentalPurposeCode ?? null,
      rentalPurposeLabel: ord.rentalPurposeCode
        ? purposeByCode.get(ord.rentalPurposeCode)?.label ??
          ord.rentalPurposeCode
        : null,
      rentalPurposeDetail: ord.rentalPurposeDetail ?? null,
    };
  });

  const messageRows = conversationRow
    ? await db
        .select()
        .from(waMessages)
        .where(eq(waMessages.conversationId, conversationRow.id))
        .orderBy(desc(waMessages.id))
        .limit(300)
    : [];

  const mediaItems: CustomerProfileMediaItem[] = [];
  const links: CustomerProfileLinkItem[] = [];
  const starredMessages: CustomerProfileStarredItem[] = [];

  for (const msg of messageRows) {
    if (
      msg.messageType !== "text" &&
      msg.mediaUrl &&
      msg.mediaUrl.startsWith("/api/whatsapp/media/")
    ) {
      mediaItems.push({
        id: msg.id,
        messageType: msg.messageType,
        mediaUrl: msg.mediaUrl,
        mediaMimeType: msg.mediaMimeType ?? null,
        mediaFileName: msg.mediaFileName ?? null,
        body: msg.body,
        direction: msg.direction,
        senderType: msg.senderType,
        createdAt: msg.createdAt.toISOString(),
      });
    }

    if (msg.isStarred) {
      starredMessages.push({
        id: msg.id,
        senderType: msg.senderType,
        direction: msg.direction,
        messageType: msg.messageType,
        body: msg.body,
        mediaUrl: msg.mediaUrl,
        mediaFileName: msg.mediaFileName ?? null,
        createdAt: msg.createdAt.toISOString(),
      });
    }

    if (msg.body) {
      const matches = msg.body.match(URL_EXTRACT_REGEX);
      if (matches) {
        for (const rawUrl of matches) {
          const cleanUrl = rawUrl.replace(/[.,);!?]+$/, "");
          links.push({
            messageId: msg.id,
            url: cleanUrl,
            context: msg.body.replace(/\s+/g, " ").trim().slice(0, 140),
            createdAt: msg.createdAt.toISOString(),
          });
        }
      }
    }
  }

  const matchedStatus = customerRow
    ? availableStatuses.find((st) => st.code === customerRow.status)
    : null;
  const matchedPurpose = customerRow?.primaryPurposeCode
    ? purposeByCode.get(customerRow.primaryPurposeCode) ?? null
    : null;
  const level = resolveCustomerLevel(totalSpent, levelRules);

  return {
    customer: customerRow
      ? {
          id: customerRow.id,
          fullNameKtp: customerRow.fullNameKtp,
          phone: customerRow.phone,
          email: customerRow.email,
          address: customerRow.address,
          notes: customerRow.notes,
          status: customerRow.status,
          statusMeta: {
            code: customerRow.status,
            label: matchedStatus?.label ?? customerRow.status,
            colorTone: (matchedStatus?.colorTone ?? "zinc") as CrmStatusTone,
            blocksBooking: matchedStatus?.blocksBooking ?? false,
          },
          createdAt: customerRow.createdAt.toISOString(),
        }
      : null,
    personalization: customerRow
      ? {
          primaryPurposeCode: customerRow.primaryPurposeCode ?? null,
          primaryPurposeLabel: matchedPurpose?.label ?? null,
          primaryPurposeTone: matchedPurpose?.colorTone ?? null,
          preferredCommunicationStyle:
            (customerRow.preferredCommunicationStyle as CommunicationStyle | null) ??
            null,
          preferredModelHint: customerRow.preferredModelHint ?? null,
          personalizationSummary: customerRow.personalizationSummary ?? null,
          marketingAngle: customerRow.marketingAngle ?? null,
          lastPersonalizedAt: customerRow.lastPersonalizedAt
            ? customerRow.lastPersonalizedAt.toISOString()
            : null,
        }
      : null,
    availablePurposes,
    level,
    availableStatuses,
    stats: {
      totalOrders: orderRows.length,
      completedOrders,
      cancelledOrders,
      activeOrders,
      totalSpent,
      unpaidTotal,
    },
    conversation: conversationRow
      ? {
          id: conversationRow.id,
          waJid: conversationRow.waJid,
          phone: conversationRow.phone,
          displayName: conversationRow.displayName,
          avatarUrl: conversationRow.avatarUrl ?? null,
          mode: conversationRow.mode,
          isPinned: conversationRow.isPinned,
          isMarkedUnread: conversationRow.isMarkedUnread,
          adminNotes: conversationRow.adminNotes ?? null,
          lastMessageAt: conversationRow.lastMessageAt.toISOString(),
          labels: conversationRow.labels.map((item) => ({
            id: item.label.id,
            name: item.label.name,
            slug: item.label.slug,
            colorTone: item.label.colorTone,
          })),
        }
      : null,
    availableLabels,
    orders: formattedOrders,
    mediaItems,
    links: links.slice(0, 80),
    starredMessages,
  };
}

export async function resolveCustomerByRouteSegment(rawSegment: string): Promise<{
  customerId: number;
  phone: string;
  redirectTo: string | null;
} | null> {
  const segment = decodeURIComponent(rawSegment).trim();
  if (!segment) {
    return null;
  }

  if (isLegacyNumericId(segment)) {
    const id = Number.parseInt(segment, 10);
    const [matched] = await db
      .select({ id: customers.id, phone: customers.phone })
      .from(customers)
      .where(eq(customers.id, id))
      .limit(1);
    if (!matched) {
      return null;
    }
    return {
      customerId: matched.id,
      phone: matched.phone,
      redirectTo: getCustomerProfileHref(matched.phone),
    };
  }

  const normalized = normalizePhoneTo08(segment);
  const candidates = Array.from(
    new Set([segment, ...(normalized ? [normalized] : [])])
  );
  const [matched] = await db
    .select({ id: customers.id, phone: customers.phone })
    .from(customers)
    .where(
      candidates.length > 1
        ? or(
            eq(customers.phone, candidates[0]),
            eq(customers.phone, candidates[1])
          )
        : eq(customers.phone, candidates[0])
    )
    .limit(1);

  if (!matched) {
    return null;
  }

  return {
    customerId: matched.id,
    phone: matched.phone,
    redirectTo:
      segment !== matched.phone ? getCustomerProfileHref(matched.phone) : null,
  };
}

export async function resolveConversationByRouteSegment(
  rawSegment: string,
  target: "thread" | "profile"
): Promise<{
  conversationId: number;
  phone: string;
  waJid: string;
  redirectTo: string | null;
} | null> {
  const segment = decodeURIComponent(rawSegment).trim();
  if (!segment) {
    return null;
  }

  const buildCanonicalHref = (conv: { phone: string; waJid: string }) =>
    target === "profile"
      ? getChatProfileHref(conv)
      : getChatThreadHref(conv);

  if (isLegacyNumericId(segment)) {
    const id = Number.parseInt(segment, 10);
    const [matched] = await db
      .select({
        id: waConversations.id,
        phone: waConversations.phone,
        waJid: waConversations.waJid,
      })
      .from(waConversations)
      .where(eq(waConversations.id, id))
      .limit(1);
    if (!matched) {
      return null;
    }
    return {
      conversationId: matched.id,
      phone: matched.phone,
      waJid: matched.waJid,
      redirectTo: buildCanonicalHref(matched),
    };
  }

  let matched:
    | { id: number; phone: string; waJid: string }
    | undefined;

  if (segment.startsWith("group-")) {
    const groupJid = `${segment.slice("group-".length)}@g.us`;
    const [row] = await db
      .select({
        id: waConversations.id,
        phone: waConversations.phone,
        waJid: waConversations.waJid,
      })
      .from(waConversations)
      .where(eq(waConversations.waJid, groupJid))
      .limit(1);
    matched = row;
  } else if (segment.startsWith("lid-")) {
    const lidJid = `${segment.slice("lid-".length)}@lid`;
    const [row] = await db
      .select({
        id: waConversations.id,
        phone: waConversations.phone,
        waJid: waConversations.waJid,
      })
      .from(waConversations)
      .where(eq(waConversations.waJid, lidJid))
      .limit(1);
    matched = row;
  } else {
    const normalized = normalizePhoneTo08(segment);
    const conditions = [
      eq(waConversations.phone, segment),
      eq(waConversations.waJid, `${segment}@s.whatsapp.net`),
      eq(waConversations.waJid, `${segment}@lid`),
    ];
    if (normalized && normalized !== segment) {
      conditions.push(eq(waConversations.phone, normalized));
    }
    const [row] = await db
      .select({
        id: waConversations.id,
        phone: waConversations.phone,
        waJid: waConversations.waJid,
      })
      .from(waConversations)
      .where(or(...conditions))
      .limit(1);
    matched = row;
  }

  if (!matched) {
    return null;
  }

  const canonicalSlug = getChatContactSlug(matched);
  return {
    conversationId: matched.id,
    phone: matched.phone,
    waJid: matched.waJid,
    redirectTo:
      segment !== canonicalSlug ? buildCanonicalHref(matched) : null,
  };
}
