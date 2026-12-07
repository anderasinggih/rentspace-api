import "server-only";
import { and, count, desc, eq, gte, like, lte, or } from "drizzle-orm";
import { db } from "@/db";
import { activityLogs, orderHistories, orders } from "@/db/schema";
import {
  type ActivityActorType,
  type ActivityChangeItem,
  type ActivityFeedItem,
  type ActivityModule,
  parseActivityChangesJson,
} from "@/lib/activity";
import { getOrderInvoiceHref } from "@/lib/route-slugs";
import { getRequiredSetting } from "@/lib/settings";

export interface RecordActivityInput {
  actorType: ActivityActorType;
  actorUserId?: number | null;
  actorName: string;
  module: ActivityModule;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  entityLabel?: string | null;
  entityHref?: string | null;
  summary: string;
  changes?: ActivityChangeItem[];
  createdAt?: Date;
}

export interface ActivityFeedFilters {
  module?: string | null;
  actorType?: string | null;
  search?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  page?: number;
  limit?: number;
}

export interface ActivityFeedResponse {
  items: ActivityFeedItem[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
  timeZone: string;
  summary: {
    totalFiltered: number;
    todayCount: number;
    adminCount: number;
    aiSystemCount: number;
  };
}

export async function recordActivity(
  input: RecordActivityInput
): Promise<void> {
  const now = input.createdAt ?? new Date();
  const cleanSummary = input.summary.trim().slice(0, 255);
  if (!cleanSummary) {
    return;
  }

  const changesJson =
    input.changes && input.changes.length > 0
      ? JSON.stringify(input.changes)
      : null;

  await db.insert(activityLogs).values({
    actorType: input.actorType,
    actorUserId: input.actorUserId ?? null,
    actorName: input.actorName.trim().slice(0, 120) || "Sistem",
    module: input.module,
    action: input.action.trim().slice(0, 80),
    entityType: input.entityType ? input.entityType.slice(0, 60) : null,
    entityId: input.entityId ? input.entityId.slice(0, 80) : null,
    entityLabel: input.entityLabel ? input.entityLabel.slice(0, 180) : null,
    entityHref: input.entityHref ? input.entityHref.slice(0, 240) : null,
    summary: cleanSummary,
    changesJson,
    createdAt: now,
  });
}

function parseDateBoundary(
  raw: string | null | undefined,
  endOfDay: boolean
): Date | null {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    return null;
  }
  const suffix = endOfDay ? "T23:59:59.999Z" : "T00:00:00.000Z";
  const parsed = new Date(`${raw.trim()}${suffix}`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export async function listActivityFeed(
  filters?: ActivityFeedFilters
): Promise<ActivityFeedResponse> {
  const timeZone =
    (await getRequiredSetting("business_timezone").catch(
      () => "Asia/Jakarta"
    )) || "Asia/Jakarta";

  const page = Math.max(1, Math.floor(filters?.page ?? 1));
  const limit = Math.min(100, Math.max(10, Math.floor(filters?.limit ?? 40)));
  const offset = (page - 1) * limit;

  const conditions = [];
  const moduleFilter = filters?.module?.trim();
  if (moduleFilter && moduleFilter !== "all") {
    conditions.push(eq(activityLogs.module, moduleFilter));
  }

  const actorFilter = filters?.actorType?.trim();
  if (
    actorFilter === "admin" ||
    actorFilter === "ai" ||
    actorFilter === "system"
  ) {
    conditions.push(eq(activityLogs.actorType, actorFilter));
  }

  const startDt = parseDateBoundary(filters?.startDate, false);
  if (startDt) {
    conditions.push(gte(activityLogs.createdAt, startDt));
  }

  const endDt = parseDateBoundary(filters?.endDate, true);
  if (endDt) {
    conditions.push(lte(activityLogs.createdAt, endDt));
  }

  const q = filters?.search?.trim();
  if (q) {
    const pattern = `%${q}%`;
    conditions.push(
      or(
        like(activityLogs.summary, pattern),
        like(activityLogs.actorName, pattern),
        like(activityLogs.entityLabel, pattern),
        like(activityLogs.entityId, pattern),
        like(activityLogs.action, pattern)
      )
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const [rows, [totalRow], [todayRow], [adminRow]] = await Promise.all([
    db
      .select()
      .from(activityLogs)
      .where(whereClause)
      .orderBy(desc(activityLogs.createdAt), desc(activityLogs.id))
      .limit(limit)
      .offset(offset),
    db.select({ total: count() }).from(activityLogs).where(whereClause),
    db
      .select({ total: count() })
      .from(activityLogs)
      .where(gte(activityLogs.createdAt, startOfToday)),
    db
      .select({ total: count() })
      .from(activityLogs)
      .where(
        whereClause
          ? and(whereClause, eq(activityLogs.actorType, "admin"))
          : eq(activityLogs.actorType, "admin")
      ),
  ]);

  const total = Number(totalRow?.total ?? 0);
  const adminCount = Number(adminRow?.total ?? 0);

  return {
    items: rows.map((row) => ({
      id: row.id,
      actorType: row.actorType,
      actorUserId: row.actorUserId ?? null,
      actorName: row.actorName,
      module: row.module as ActivityModule,
      action: row.action,
      entityType: row.entityType ?? null,
      entityId: row.entityId ?? null,
      entityLabel: row.entityLabel ?? null,
      entityHref: row.entityHref ?? null,
      summary: row.summary,
      changes: parseActivityChangesJson(row.changesJson),
      createdAt: row.createdAt.toISOString(),
    })),
    total,
    page,
    limit,
    hasMore: offset + rows.length < total,
    timeZone,
    summary: {
      totalFiltered: total,
      todayCount: Number(todayRow?.total ?? 0),
      adminCount,
      aiSystemCount: Math.max(0, total - adminCount),
    },
  };
}

export async function backfillOrderHistoriesToActivity(): Promise<number> {
  const [existing] = await db.select({ total: count() }).from(activityLogs);
  if (Number(existing?.total ?? 0) > 0) {
    return 0;
  }

  const historyRows = await db
    .select({
      id: orderHistories.id,
      orderId: orderHistories.orderId,
      bookingCode: orders.bookingCode,
      actorType: orderHistories.actorType,
      actorName: orderHistories.actorName,
      action: orderHistories.action,
      diffJson: orderHistories.diffJson,
      createdAt: orderHistories.createdAt,
    })
    .from(orderHistories)
    .innerJoin(orders, eq(orderHistories.orderId, orders.id))
    .orderBy(desc(orderHistories.createdAt))
    .limit(200);

  if (historyRows.length === 0) {
    return 0;
  }

  await db.insert(activityLogs).values(
    historyRows.map((row) => ({
      actorType: row.actorType,
      actorUserId: null,
      actorName: row.actorName,
      module: "orders",
      action: `order.${row.action}`,
      entityType: "order",
      entityId: row.bookingCode,
      entityLabel: row.bookingCode,
      entityHref: getOrderInvoiceHref(row.bookingCode),
      summary: `Riwayat transaksi ${row.bookingCode}: ${row.action.replace(/_/g, " ")}`,
      changesJson: null,
      createdAt: row.createdAt,
    }))
  );

  return historyRows.length;
}
