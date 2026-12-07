import "server-only";
import { asc, desc, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  branches,
  crmLevels,
  crmStatuses,
  customers,
  orders,
  promoUsages,
  promos,
  rentalPurposes,
  unitModels,
  waConversations,
} from "@/db/schema";
import {
  resolveCustomerLevel,
  type CrmStatusTone,
} from "./crm-level";

export async function getCustomersOverviewData() {
  const [
    customerRows,
    orderRows,
    conversationRows,
    statusRows,
    levelRows,
    purposeRows,
  ] = await Promise.all([
    db.select().from(customers).orderBy(desc(customers.id)),
    db.query.orders.findMany({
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
    }),
    db.query.waConversations.findMany({
      with: {
        labels: { with: { label: true } },
      },
      orderBy: [desc(waConversations.lastMessageAt)],
    }),
    db
      .select()
      .from(crmStatuses)
      .orderBy(asc(crmStatuses.sortOrder), asc(crmStatuses.id)),
    db.select().from(crmLevels).orderBy(asc(crmLevels.levelNumber)),
    db
      .select()
      .from(rentalPurposes)
      .orderBy(asc(rentalPurposes.sortOrder), asc(rentalPurposes.id)),
  ]);

  const statusByCode = new Map(statusRows.map((row) => [row.code, row]));
  const purposeByCode = new Map(purposeRows.map((row) => [row.code, row]));
  const convByCustomerId = new Map<number, (typeof conversationRows)[number]>();
  const convByPhone = new Map<string, (typeof conversationRows)[number]>();
  for (const conv of conversationRows) {
    if (conv.customerId && !convByCustomerId.has(conv.customerId)) {
      convByCustomerId.set(conv.customerId, conv);
    }
    if (conv.phone && !convByPhone.has(conv.phone)) {
      convByPhone.set(conv.phone, conv);
    }
  }

  const ordersByCustomer = new Map<number, typeof orderRows>();
  for (const ord of orderRows) {
    const existing = ordersByCustomer.get(ord.customerId);
    if (existing) {
      existing.push(ord);
    } else {
      ordersByCustomer.set(ord.customerId, [ord]);
    }
  }

  return customerRows.map((customer) => {
    const custOrders = ordersByCustomer.get(customer.id) ?? [];
    let completedCount = 0;
    let activeCount = 0;
    let cancelledCount = 0;
    let totalSpent = 0;
    let unpaidAmount = 0;

    for (const ord of custOrders) {
      if (ord.status.code === "completed") {
        completedCount += 1;
      } else if (ord.status.code === "cancel") {
        cancelledCount += 1;
      } else {
        activeCount += 1;
        unpaidAmount += Math.max(0, ord.totalAmount - ord.paidAmount);
      }

      if (ord.status.code !== "cancel") {
        totalSpent += ord.paidAmount;
      }
    }

    const latest = custOrders[0] ?? null;
    const conv =
      convByCustomerId.get(customer.id) ??
      convByPhone.get(customer.phone) ??
      null;
    const matchedStatus = statusByCode.get(customer.status);
    const matchedPurpose = customer.primaryPurposeCode
      ? purposeByCode.get(customer.primaryPurposeCode) ?? null
      : null;
    const level = resolveCustomerLevel(totalSpent, levelRows);

    return {
      id: customer.id,
      fullNameKtp: customer.fullNameKtp,
      address: customer.address,
      email: customer.email,
      phone: customer.phone,
      notes: customer.notes,
      status: customer.status,
      statusMeta: {
        code: customer.status,
        label: matchedStatus?.label ?? customer.status,
        colorTone: (matchedStatus?.colorTone ?? "zinc") as CrmStatusTone,
        blocksBooking: matchedStatus?.blocksBooking ?? false,
      },
      primaryPurpose: matchedPurpose
        ? {
            code: matchedPurpose.code,
            label: matchedPurpose.label,
            colorTone: matchedPurpose.colorTone as CrmStatusTone,
          }
        : null,
      preferredCommunicationStyle: customer.preferredCommunicationStyle ?? null,
      personalizationSummary: customer.personalizationSummary ?? null,
      level,
      createdAt: customer.createdAt.toISOString(),
      orderCount: custOrders.length,
      completedCount,
      activeCount,
      cancelledCount,
      totalSpent,
      unpaidAmount,
      conversationId: conv?.id ?? null,
      conversationWaJid: conv?.waJid ?? null,
      conversationPhone: conv?.phone ?? null,
      avatarUrl: conv?.avatarUrl ?? null,
      isPinned: conv?.isPinned ?? false,
      chatNotes: conv?.adminNotes ?? null,
      labels: (conv?.labels ?? []).map((item) => ({
        id: item.label.id,
        name: item.label.name,
        slug: item.label.slug,
        colorTone: item.label.colorTone,
      })),
      lastOrder: latest
        ? {
            id: latest.id,
            bookingCode: latest.bookingCode,
            statusCode: latest.status.code,
            statusLabel: latest.status.label,
            branchName: latest.branch.name,
            unitSummary:
              latest.items
                .map((item) => item.unit.unitModel.name)
                .join(", ") || "-",
            startAt: latest.startAt.toISOString(),
            totalAmount: latest.totalAmount,
          }
        : null,
    };
  });
}

export interface CustomersSummaryDto {
  totalCount: number;
  leveledCount: number;
  totalRevenue: number;
  totalUnpaid: number;
}

export function summarizeCustomersOverview(
  items: ReadonlyArray<{
    totalSpent: number;
    unpaidAmount: number;
    level: { levelNumber: number | null };
  }>
): CustomersSummaryDto {
  let leveledCount = 0;
  let totalRevenue = 0;
  let totalUnpaid = 0;
  for (const item of items) {
    if (item.level.levelNumber !== null) {
      leveledCount += 1;
    }
    totalRevenue += item.totalSpent;
    totalUnpaid += item.unpaidAmount;
  }
  return {
    totalCount: items.length,
    leveledCount,
    totalRevenue,
    totalUnpaid,
  };
}

export async function getPromosOverviewData() {
  const [promoRows, usageStats, branchRows, modelRows] = await Promise.all([
    db.query.promos.findMany({
      with: {
        scopes: {
          with: {
            branch: true,
            unitModel: true,
          },
        },
      },
      orderBy: [desc(promos.id)],
    }),
    db
      .select({
        promoId: promoUsages.promoId,
        totalDiscountGiven: sql<number>`coalesce(sum(${promoUsages.discountAmount}), 0)`,
        usageRowsCount: sql<number>`count(*)`,
      })
      .from(promoUsages)
      .groupBy(promoUsages.promoId),
    db.select().from(branches).orderBy(asc(branches.id)),
    db
      .select()
      .from(unitModels)
      .orderBy(asc(unitModels.brand), asc(unitModels.name)),
  ]);

  const usageMap = new Map(
    usageStats.map((row) => [
      row.promoId,
      {
        totalDiscountGiven: Number(row.totalDiscountGiven),
        usageRowsCount: Number(row.usageRowsCount),
      },
    ])
  );

  return {
    promos: promoRows.map((promo) => ({
      ...promo,
      totalDiscountGiven: usageMap.get(promo.id)?.totalDiscountGiven ?? 0,
      hasHistoricalUsage:
        promo.usageCount > 0 ||
        (usageMap.get(promo.id)?.usageRowsCount ?? 0) > 0,
    })),
    branches: branchRows,
    models: modelRows,
  };
}
