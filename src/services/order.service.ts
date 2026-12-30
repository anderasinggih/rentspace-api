import "server-only";
import crypto from "node:crypto";
import { asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  appSettings,
  branches,
  crmStatuses,
  customers,
  orderHistories,
  orderItems,
  orders,
  orderStatuses,
  promoScopes,
  promoUsages,
  promos,
  unitPricingTiers,
  units,
} from "@/db/schema";
import { evaluatePromoDiscount, type PromoSnapshot } from "@/lib/promo-engine";
import { assertUnitsAvailable, type DbExecutor } from "./availability.service";
import {
  assertValidRentalPurposeCode,
  listRentalPurposes,
} from "./crm-config.service";
import { syncCustomerPrimaryPurpose } from "./personalization.service";
import { notifyOrderLifecycleEvent } from "./wa-notification.service";

export function calculateTierPriceForHours(
  tiers: Array<{
    id: number;
    branchId: number | null;
    durationHours: number;
    price: number;
    isActive: boolean;
  }>,
  branchId: number,
  durationHours: number
): { pricingTierId: number | null; unitPrice: number } {
  const activeTiers = tiers.filter((t) => t.isActive);
  const branchTiers = activeTiers.filter((t) => t.branchId === branchId);
  const globalTiers = activeTiers.filter((t) => t.branchId === null);
  const pool = branchTiers.length > 0 ? branchTiers : globalTiers;

  if (pool.length === 0) {
    throw new Error(
      "Model unit belum memiliki paket harga aktif untuk cabang ini."
    );
  }

  const exact = pool.find((t) => t.durationHours === durationHours);
  if (exact) {
    return { pricingTierId: exact.id, unitPrice: exact.price };
  }

  const sorted = [...pool].sort((a, b) => a.durationHours - b.durationHours);
  const eligible = sorted.filter((t) => t.durationHours <= durationHours);
  const baseTier = eligible.length > 0 ? eligible[eligible.length - 1] : sorted[0];
  const hourlyRate = baseTier.price / baseTier.durationHours;
  return {
    pricingTierId: baseTier.id,
    unitPrice: Math.round(hourlyRate * durationHours),
  };
}

async function generateBookingCode(executor: DbExecutor): Promise<string> {
  const [prefixSetting] = await executor
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.settingKey, "booking_code_prefix"))
    .limit(1);

  const prefix = prefixSetting?.value.trim().toUpperCase();
  if (!prefix) {
    throw new Error(
      "Prefix Kode Booking & Invoice belum dikonfigurasi di Pengaturan."
    );
  }

  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const randomSuffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}-${y}${m}${d}-${randomSuffix}`;
}

async function getStatusIdByCode(
  executor: DbExecutor,
  code: string
): Promise<number> {
  const [status] = await executor
    .select({ id: orderStatuses.id })
    .from(orderStatuses)
    .where(eq(orderStatuses.code, code))
    .limit(1);

  if (!status) {
    throw new Error(`Status sewa "${code}" tidak ditemukan di database.`);
  }
  return status.id;
}

async function computeItemsAndPromo(
  executor: DbExecutor,
  input: {
    branchId: number;
    unitIds: number[];
    startAt: Date;
    endAt: Date;
    promoCode?: string | null;
  }
): Promise<{
  durationHours: number;
  subtotalAmount: number;
  items: Array<{
    unitId: number;
    unitModelId: number;
    pricingTierId: number | null;
    unitPrice: number;
  }>;
  promoSnapshot: PromoSnapshot | null;
}> {
  const durationHours = Math.max(
    1,
    Math.ceil((input.endAt.getTime() - input.startAt.getTime()) / 3600000)
  );

  const unitRows = await executor
    .select()
    .from(units)
    .where(inArray(units.id, input.unitIds));

  const modelIds = Array.from(new Set(unitRows.map((u) => u.unitModelId)));
  const tiers = await executor
    .select()
    .from(unitPricingTiers)
    .where(inArray(unitPricingTiers.unitModelId, modelIds));

  const tiersByModel = new Map<number, typeof tiers>();
  for (const tier of tiers) {
    const list = tiersByModel.get(tier.unitModelId) ?? [];
    list.push(tier);
    tiersByModel.set(tier.unitModelId, list);
  }

  const computedItems = unitRows.map((unit) => {
    const modelTiers = tiersByModel.get(unit.unitModelId) ?? [];
    const { pricingTierId, unitPrice } = calculateTierPriceForHours(
      modelTiers,
      input.branchId,
      durationHours
    );
    return {
      unitId: unit.id,
      unitModelId: unit.unitModelId,
      pricingTierId,
      unitPrice,
    };
  });

  const subtotalAmount = computedItems.reduce(
    (sum, item) => sum + item.unitPrice,
    0
  );

  let promoSnapshot: PromoSnapshot | null = null;
  if (input.promoCode && input.promoCode.trim().length > 0) {
    const normalizedCode = input.promoCode.trim().toUpperCase();
    const [promo] = await executor
      .select()
      .from(promos)
      .where(eq(promos.code, normalizedCode))
      .limit(1);

    if (!promo) {
      throw new Error(`Voucher promo "${normalizedCode}" tidak ditemukan.`);
    }

    const scopes = await executor
      .select({
        branchId: promoScopes.branchId,
        unitModelId: promoScopes.unitModelId,
      })
      .from(promoScopes)
      .where(eq(promoScopes.promoId, promo.id));

    promoSnapshot = evaluatePromoDiscount(promo, scopes, {
      subtotalAmount,
      durationHours,
      branchId: input.branchId,
      unitModelIds: modelIds,
    });
  }

  return {
    durationHours,
    subtotalAmount,
    items: computedItems,
    promoSnapshot,
  };
}

export async function createOrder(input: {
  customerId: number;
  branchId: number;
  unitIds: number[];
  startAt: Date;
  endAt: Date;
  source: "whatsapp" | "admin";
  promoCode?: string | null;
  rentalPurposeCode?: string | null;
  rentalPurposeDetail?: string | null;
  extraFeeAmount?: number;
  notes?: string | null;
  actorType: "admin" | "ai" | "system";
  actorName: string;
}): Promise<{ id: number; bookingCode: string }> {
  const uniqueUnitIds = Array.from(new Set(input.unitIds));
  const extraFeeAmount = input.extraFeeAmount ?? 0;
  const validatedPurposeCode = await assertValidRentalPurposeCode(
    input.rentalPurposeCode
  );
  const cleanPurposeDetail =
    typeof input.rentalPurposeDetail === "string" &&
    input.rentalPurposeDetail.trim().length > 0
      ? input.rentalPurposeDetail.trim().slice(0, 200)
      : null;

  const created = await db.transaction(async (tx) => {
    const [customerRow] = await tx
      .select({
        id: customers.id,
        fullNameKtp: customers.fullNameKtp,
        status: customers.status,
        statusLabel: crmStatuses.label,
        blocksBooking: crmStatuses.blocksBooking,
      })
      .from(customers)
      .leftJoin(crmStatuses, eq(customers.status, crmStatuses.code))
      .where(eq(customers.id, input.customerId))
      .limit(1);

    if (!customerRow) {
      throw new Error("Data penyewa tidak ditemukan.");
    }
    if (customerRow.blocksBooking) {
      throw new Error(
        `Penyewa "${customerRow.fullNameKtp}" berstatus CRM "${customerRow.statusLabel ?? customerRow.status}" sehingga tidak dapat membuat pesanan baru.`
      );
    }

    await assertUnitsAvailable(tx, {
      unitIds: uniqueUnitIds,
      branchId: input.branchId,
      startAt: input.startAt,
      endAt: input.endAt,
    });

    const { durationHours, subtotalAmount, items, promoSnapshot } =
      await computeItemsAndPromo(tx, {
        branchId: input.branchId,
        unitIds: uniqueUnitIds,
        startAt: input.startAt,
        endAt: input.endAt,
        promoCode: input.promoCode,
      });

    const discountAmount = promoSnapshot?.discountAmount ?? 0;
    const totalAmount = Math.max(
      0,
      subtotalAmount - discountAmount + extraFeeAmount
    );
    const statusId = await getStatusIdByCode(tx, "pending");
    const bookingCode = await generateBookingCode(tx);
    const now = new Date();

    const [inserted] = await tx
      .insert(orders)
      .values({
        bookingCode,
        customerId: input.customerId,
        branchId: input.branchId,
        statusId,
        promoId: promoSnapshot?.promoId ?? null,
        rentalPurposeCode: validatedPurposeCode,
        rentalPurposeDetail: cleanPurposeDetail,
        source: input.source,
        startAt: input.startAt,
        endAt: input.endAt,
        subtotalAmount,
        discountAmount,
        penaltyAmount: 0,
        extraFeeAmount,
        totalAmount,
        paidAmount: 0,
        notes: input.notes ?? null,
        createdAt: now,
        updatedAt: now,
      })
      .$returningId();

    await tx.insert(orderItems).values(
      items.map((item) => ({
        orderId: inserted.id,
        unitId: item.unitId,
        pricingTierId: item.pricingTierId,
        unitPrice: item.unitPrice,
        quantityHours: durationHours,
        subtotal: item.unitPrice,
        createdAt: now,
      }))
    );

    if (promoSnapshot) {
      await tx.insert(promoUsages).values({
        promoId: promoSnapshot.promoId,
        customerId: input.customerId,
        orderId: inserted.id,
        promoCodeSnapshot: promoSnapshot.promoCodeSnapshot,
        promoNameSnapshot: promoSnapshot.promoNameSnapshot,
        discountTypeSnapshot: promoSnapshot.discountTypeSnapshot,
        discountValueSnapshot: promoSnapshot.discountValueSnapshot,
        discountAmount: promoSnapshot.discountAmount,
        usedAt: now,
      });

      await tx
        .update(promos)
        .set({ usageCount: sql`${promos.usageCount} + 1` })
        .where(eq(promos.id, promoSnapshot.promoId));
    }

    await tx.insert(orderHistories).values({
      orderId: inserted.id,
      actorType: input.actorType,
      actorName: input.actorName,
      action: "create_order",
      diffJson: JSON.stringify({
        bookingCode,
        unitIds: uniqueUnitIds,
        subtotalAmount,
        discountAmount,
        totalAmount,
      }),
      createdAt: now,
    });

    return { id: inserted.id, bookingCode };
  });

  if (validatedPurposeCode) {
    await syncCustomerPrimaryPurpose(input.customerId);
  }

  void notifyOrderLifecycleEvent({
    orderId: created.id,
    event: "order_created",
    actorName: input.actorName,
  });

  return created;
}

export async function updateOrder(input: {
  orderId: number;
  customerId: number;
  branchId: number;
  unitIds: number[];
  startAt: Date;
  endAt: Date;
  promoAction: "keep" | "apply" | "remove";
  promoCode?: string | null;
  rentalPurposeCode?: string | null;
  rentalPurposeDetail?: string | null;
  extraFeeAmount: number;
  penaltyAmount: number;
  notes?: string | null;
  actorName: string;
}): Promise<void> {
  const uniqueUnitIds = Array.from(new Set(input.unitIds));
  const validatedPurposeCode =
    input.rentalPurposeCode !== undefined
      ? await assertValidRentalPurposeCode(input.rentalPurposeCode)
      : undefined;
  const cleanPurposeDetail =
    input.rentalPurposeDetail !== undefined
      ? typeof input.rentalPurposeDetail === "string" &&
        input.rentalPurposeDetail.trim().length > 0
        ? input.rentalPurposeDetail.trim().slice(0, 200)
        : null
      : undefined;

  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, input.orderId))
      .limit(1);

    if (!existing) {
      throw new Error("Transaksi tidak ditemukan.");
    }

    await assertUnitsAvailable(tx, {
      unitIds: uniqueUnitIds,
      branchId: input.branchId,
      startAt: input.startAt,
      endAt: input.endAt,
      excludeOrderId: input.orderId,
    });

    const { durationHours, subtotalAmount, items, promoSnapshot } =
      await computeItemsAndPromo(tx, {
        branchId: input.branchId,
        unitIds: uniqueUnitIds,
        startAt: input.startAt,
        endAt: input.endAt,
        promoCode:
          input.promoAction === "apply" ? input.promoCode : undefined,
      });

    let nextPromoId = existing.promoId;
    let nextDiscountAmount = existing.discountAmount;
    const now = new Date();

    const [existingUsage] = await tx
      .select()
      .from(promoUsages)
      .where(eq(promoUsages.orderId, existing.id))
      .limit(1);

    if (input.promoAction === "remove") {
      if (existingUsage) {
        await tx
          .delete(promoUsages)
          .where(eq(promoUsages.id, existingUsage.id));
        await tx
          .update(promos)
          .set({ usageCount: sql`greatest(${promos.usageCount} - 1, 0)` })
          .where(eq(promos.id, existingUsage.promoId));
      }
      nextPromoId = null;
      nextDiscountAmount = 0;
    } else if (input.promoAction === "apply") {
      if (!promoSnapshot) {
        throw new Error("Kode promo wajib diisi untuk menerapkan voucher.");
      }
      if (existingUsage) {
        await tx
          .delete(promoUsages)
          .where(eq(promoUsages.id, existingUsage.id));
        await tx
          .update(promos)
          .set({ usageCount: sql`greatest(${promos.usageCount} - 1, 0)` })
          .where(eq(promos.id, existingUsage.promoId));
      }
      await tx.insert(promoUsages).values({
        promoId: promoSnapshot.promoId,
        customerId: input.customerId,
        orderId: existing.id,
        promoCodeSnapshot: promoSnapshot.promoCodeSnapshot,
        promoNameSnapshot: promoSnapshot.promoNameSnapshot,
        discountTypeSnapshot: promoSnapshot.discountTypeSnapshot,
        discountValueSnapshot: promoSnapshot.discountValueSnapshot,
        discountAmount: promoSnapshot.discountAmount,
        usedAt: now,
      });
      await tx
        .update(promos)
        .set({ usageCount: sql`${promos.usageCount} + 1` })
        .where(eq(promos.id, promoSnapshot.promoId));

      nextPromoId = promoSnapshot.promoId;
      nextDiscountAmount = promoSnapshot.discountAmount;
    }

    const totalAmount = Math.max(
      0,
      subtotalAmount -
        nextDiscountAmount +
        input.penaltyAmount +
        input.extraFeeAmount
    );

    await tx
      .update(orders)
      .set({
        customerId: input.customerId,
        branchId: input.branchId,
        promoId: nextPromoId,
        ...(validatedPurposeCode !== undefined
          ? { rentalPurposeCode: validatedPurposeCode }
          : {}),
        ...(cleanPurposeDetail !== undefined
          ? { rentalPurposeDetail: cleanPurposeDetail }
          : {}),
        startAt: input.startAt,
        endAt: input.endAt,
        subtotalAmount,
        discountAmount: nextDiscountAmount,
        penaltyAmount: input.penaltyAmount,
        extraFeeAmount: input.extraFeeAmount,
        totalAmount,
        notes: input.notes ?? null,
        updatedAt: now,
      })
      .where(eq(orders.id, existing.id));

    await tx.delete(orderItems).where(eq(orderItems.orderId, existing.id));
    await tx.insert(orderItems).values(
      items.map((item) => ({
        orderId: existing.id,
        unitId: item.unitId,
        pricingTierId: item.pricingTierId,
        unitPrice: item.unitPrice,
        quantityHours: durationHours,
        subtotal: item.unitPrice,
        createdAt: now,
      }))
    );

    await tx.insert(orderHistories).values({
      orderId: existing.id,
      actorType: "admin",
      actorName: input.actorName,
      action: "update_order",
      diffJson: JSON.stringify({
        previousTotal: existing.totalAmount,
        nextTotal: totalAmount,
        previousSchedule: {
          startAt: existing.startAt.toISOString(),
          endAt: existing.endAt.toISOString(),
        },
        nextSchedule: {
          startAt: input.startAt.toISOString(),
          endAt: input.endAt.toISOString(),
        },
        promoAction: input.promoAction,
      }),
      createdAt: now,
    });
  });

  if (validatedPurposeCode !== undefined) {
    await syncCustomerPrimaryPurpose(input.customerId);
  }
}

export async function listOrdersWithRelations(
  allowedBranchIds?: number[] | null
) {
  const scopedIds = Array.isArray(allowedBranchIds) ? allowedBranchIds : null;

  const [orderRows, statusRows, paymentMethodRows, purposeRows] =
    await Promise.all([
      scopedIds && scopedIds.length === 0
        ? Promise.resolve([])
        : db.query.orders.findMany({
            where: scopedIds ? inArray(orders.branchId, scopedIds) : undefined,
            with: {
              customer: true,
              branch: true,
              status: true,
              promo: true,
              rentalPurpose: true,
              agreement: true,
              promoUsages: true,
              items: {
                with: {
                  unit: { with: { unitModel: true } },
                },
              },
              payments: {
                with: { paymentMethod: true },
              },
              histories: {
                orderBy: [desc(orderHistories.createdAt)],
              },
            },
            orderBy: [desc(orders.id)],
          }),
      db.select().from(orderStatuses).orderBy(asc(orderStatuses.sortOrder)),
      db.query.paymentMethods.findMany({
        where: (pm, { eq: eqOp }) => eqOp(pm.isActive, true),
        orderBy: (pm, { asc: ascOp }) => [ascOp(pm.sortOrder)],
      }),
      listRentalPurposes(false),
    ]);

  return {
    orders: orderRows,
    statuses: statusRows,
    paymentMethods: paymentMethodRows,
    rentalPurposes: purposeRows,
  };
}

export async function getOrdersWorkspaceData(
  allowedBranchIds?: number[] | null
) {
  const scopedIds = Array.isArray(allowedBranchIds) ? allowedBranchIds : null;
  const emptyScope = scopedIds !== null && scopedIds.length === 0;

  const [orderData, customerList, branchList, unitList, promoList] =
    await Promise.all([
      listOrdersWithRelations(scopedIds),
      db.select().from(customers).orderBy(asc(customers.fullNameKtp)),
      emptyScope
        ? Promise.resolve([])
        : db
            .select()
            .from(branches)
            .where(scopedIds ? inArray(branches.id, scopedIds) : undefined)
            .orderBy(asc(branches.id)),
      emptyScope
        ? Promise.resolve([])
        : db.query.units.findMany({
            where: scopedIds ? inArray(units.branchId, scopedIds) : undefined,
            with: { unitModel: true },
            orderBy: [asc(units.unitCode)],
          }),
      db.select().from(promos).where(eq(promos.isActive, true)),
    ]);

  return {
    ...orderData,
    customers: customerList,
    branches: branchList,
    units: unitList,
    promos: promoList,
  };
}
