import "server-only";
import { asc, count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  crmLevels,
  crmStatuses,
  customers,
  orders,
  rentalPurposes,
  waConversations,
} from "@/db/schema";
import { computeFieldChanges } from "@/lib/activity";
import { resolveCustomerLevel, type CrmStatusTone } from "@/lib/crm-level";
import { getCustomerProfileHref } from "@/lib/route-slugs";
import {
  assertNonEmpty,
  assertPhone08,
  assertPositiveInt,
  assertValidEmail,
} from "@/lib/validation";
import { recordActivity } from "@/services/activity.service";
import {
  assertValidCrmStatusCode,
  getDefaultCrmStatusCode,
} from "@/services/crm-config.service";
import { hydrateConversations, hydrateOrders } from "./db-hydrate.service";

export interface CustomersSummaryDto {
  totalCount: number;
  leveledCount: number;
  totalRevenue: number;
  totalUnpaid: number;
}

export interface CustomerActor {
  userId: number;
  displayName: string;
}

function parseOptionalText(value: unknown): string | null {
  if (typeof value !== "string" || value.trim().length === 0) {
    return null;
  }
  return value.trim();
}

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
    db
      .select()
      .from(orders)
      .orderBy(desc(orders.id))
      .then((rows) =>
        hydrateOrders(rows, {
          includeAgreements: false,
          includeBranchLocations: false,
          includeHistories: false,
          includePromos: false,
          includePayments: false,
          includeUnitTiers: false,
        })
      ),
    db
      .select()
      .from(waConversations)
      .orderBy(desc(waConversations.lastMessageAt))
      .then(hydrateConversations),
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

export async function getCustomerIdentityById(customerId: number) {
  const [cust] = await db
    .select({
      id: customers.id,
      fullNameKtp: customers.fullNameKtp,
      phone: customers.phone,
    })
    .from(customers)
    .where(eq(customers.id, customerId))
    .limit(1);
  return cust ?? null;
}

export async function createCustomer(
  body: Record<string, unknown>,
  actor: CustomerActor
): Promise<number> {
  const fullNameKtp = assertNonEmpty(
    body.fullNameKtp,
    "Nama lengkap sesuai KTP"
  );
  const address = assertNonEmpty(body.address, "Alamat lengkap");
  const email = assertValidEmail(body.email, "Email");
  const phone = assertPhone08(body.phone, "Nomor telepon");
  const status =
    typeof body.status === "string" && body.status.trim().length > 0
      ? await assertValidCrmStatusCode(body.status)
      : await getDefaultCrmStatusCode();

  const now = new Date();
  const [inserted] = await db
    .insert(customers)
    .values({
      fullNameKtp,
      address,
      email,
      phone,
      notes: parseOptionalText(body.notes),
      status,
      createdAt: now,
      updatedAt: now,
    })
    .$returningId();

  if (body.conversationId) {
    const convId = assertPositiveInt(body.conversationId, "ID percakapan");
    await db
      .update(waConversations)
      .set({ customerId: inserted.id, updatedAt: now })
      .where(eq(waConversations.id, convId));
  }

  await recordActivity({
    actorType: "admin",
    actorUserId: actor.userId,
    actorName: actor.displayName,
    module: "customers",
    action: "customer.created",
    entityType: "customer",
    entityId: phone,
    entityLabel: fullNameKtp,
    entityHref: getCustomerProfileHref(phone),
    summary: `Menambahkan penyewa baru ${fullNameKtp} (${phone})`,
  });

  return inserted.id;
}

export async function updateCustomer(
  body: Record<string, unknown>,
  actor: CustomerActor
): Promise<void> {
  const id = assertPositiveInt(body.id, "ID penyewa");
  const [previous] = await db
    .select()
    .from(customers)
    .where(eq(customers.id, id))
    .limit(1);
  const fullNameKtp = assertNonEmpty(
    body.fullNameKtp,
    "Nama lengkap sesuai KTP"
  );
  const address = assertNonEmpty(body.address, "Alamat lengkap");
  const email = assertValidEmail(body.email, "Email");
  const phone = assertPhone08(body.phone, "Nomor telepon");
  const status = await assertValidCrmStatusCode(body.status);
  const notes = parseOptionalText(body.notes);

  await db
    .update(customers)
    .set({
      fullNameKtp,
      address,
      email,
      phone,
      notes,
      status,
      updatedAt: new Date(),
    })
    .where(eq(customers.id, id));

  const changes = previous
    ? computeFieldChanges(
        {
          fullNameKtp: previous.fullNameKtp,
          phone: previous.phone,
          email: previous.email,
          address: previous.address,
          status: previous.status,
          notes: previous.notes,
        },
        { fullNameKtp, phone, email, address, status, notes },
        {
          fullNameKtp: "Nama KTP",
          phone: "Nomor HP",
          email: "Email",
          address: "Alamat",
          status: "Status CRM",
          notes: "Catatan",
        }
      )
    : [];

  await recordActivity({
    actorType: "admin",
    actorUserId: actor.userId,
    actorName: actor.displayName,
    module: "customers",
    action: "customer.updated",
    entityType: "customer",
    entityId: phone,
    entityLabel: fullNameKtp,
    entityHref: getCustomerProfileHref(phone),
    summary: `Memperbarui data penyewa ${fullNameKtp} (${phone})`,
    changes,
  });
}

export async function deleteCustomer(
  rawId: unknown,
  actor: CustomerActor
): Promise<void> {
  const id = assertPositiveInt(rawId, "ID penyewa");
  const [[previous], [orderRef]] = await Promise.all([
    db
      .select({
        fullNameKtp: customers.fullNameKtp,
        phone: customers.phone,
      })
      .from(customers)
      .where(eq(customers.id, id))
      .limit(1),
    db
      .select({ total: count() })
      .from(orders)
      .where(eq(orders.customerId, id)),
  ]);

  if (!previous) {
    throw new Error("Data penyewa tidak ditemukan.");
  }

  const orderCount = Number(orderRef?.total ?? 0);
  if (orderCount > 0) {
    throw new Error(
      `Penyewa "${previous.fullNameKtp}" tidak dapat dihapus karena masih memiliki ${orderCount} riwayat transaksi.`
    );
  }

  await db.delete(customers).where(eq(customers.id, id));

  await recordActivity({
    actorType: "admin",
    actorUserId: actor.userId,
    actorName: actor.displayName,
    module: "customers",
    action: "customer.deleted",
    entityType: "customer",
    entityId: previous.phone,
    entityLabel: previous.fullNameKtp,
    summary: `Menghapus data penyewa ${previous.fullNameKtp}`,
  });
}
