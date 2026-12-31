import "server-only";
import { asc, desc, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  adminUserBranches,
  adminUsers,
  branches,
  branchLocations,
  customers,
  financialCategories,
  financialTransactions,
  orderAgreements,
  orderHistories,
  orderItems,
  orders,
  orderStatuses,
  paymentMethods,
  payments,
  promos,
  promoUsages,
  rentalPurposes,
  rolePermissions,
  roles,
  unitCategories,
  unitMaintenances,
  unitModels,
  unitPricingTiers,
  units,
  waConversationLabels,
  waConversations,
  waLabels,
} from "@/db/schema";

type AdminUserRow = typeof adminUsers.$inferSelect;
type BranchRow = typeof branches.$inferSelect;
type UnitModelRow = typeof unitModels.$inferSelect;
type UnitRow = typeof units.$inferSelect;
type OrderRow = typeof orders.$inferSelect;
type MaintenanceRow = typeof unitMaintenances.$inferSelect;
type FinancialTransactionRow = typeof financialTransactions.$inferSelect;
type WaConversationRow = typeof waConversations.$inferSelect;

function groupByKey<T, K>(items: T[], getKey: (item: T) => K): Map<K, T[]> {
  const map = new Map<K, T[]>();
  for (const item of items) {
    const key = getKey(item);
    const list = map.get(key);
    if (list) {
      list.push(item);
    } else {
      map.set(key, [item]);
    }
  }
  return map;
}

function indexByKey<T, K>(items: T[], getKey: (item: T) => K): Map<K, T> {
  const map = new Map<K, T>();
  for (const item of items) {
    map.set(getKey(item), item);
  }
  return map;
}

export async function hydrateAdminUsers(userRows: AdminUserRow[]) {
  if (userRows.length === 0) {
    return [];
  }
  const userIds = userRows.map((u) => u.id);
  const roleIds = Array.from(new Set(userRows.map((u) => u.roleId)));

  const [roleRows, permRows, assignedRows] = await Promise.all([
    db.select().from(roles).where(inArray(roles.id, roleIds)),
    db
      .select()
      .from(rolePermissions)
      .where(inArray(rolePermissions.roleId, roleIds)),
    db
      .select()
      .from(adminUserBranches)
      .where(inArray(adminUserBranches.userId, userIds)),
  ]);

  const branchIds = Array.from(new Set(assignedRows.map((a) => a.branchId)));
  const branchRows =
    branchIds.length > 0
      ? await db.select().from(branches).where(inArray(branches.id, branchIds))
      : [];

  const roleMap = indexByKey(roleRows, (r) => r.id);
  const permsByRole = groupByKey(permRows, (p) => p.roleId);
  const branchMap = indexByKey(branchRows, (b) => b.id);
  const assignedByUser = groupByKey(assignedRows, (a) => a.userId);

  return userRows.map((user) => {
    const role = roleMap.get(user.roleId)!;
    const permissions = permsByRole.get(user.roleId) ?? [];
    const assignedBranches = (assignedByUser.get(user.id) ?? [])
      .filter((ab) => branchMap.has(ab.branchId))
      .map((ab) => ({
        ...ab,
        branch: branchMap.get(ab.branchId)!,
      }));
    return {
      ...user,
      role: {
        ...role,
        permissions,
      },
      assignedBranches,
    };
  });
}

export async function hydrateBranches(branchRows: BranchRow[]) {
  if (branchRows.length === 0) {
    return [];
  }
  const branchIds = branchRows.map((b) => b.id);
  const locRows = await db
    .select()
    .from(branchLocations)
    .where(inArray(branchLocations.branchId, branchIds));
  const locMap = indexByKey(locRows, (l) => l.branchId);

  return branchRows.map((b) => ({
    ...b,
    location: locMap.get(b.id) ?? null,
  }));
}

export async function hydrateUnitModels(modelRows: UnitModelRow[]) {
  if (modelRows.length === 0) {
    return [];
  }
  const modelIds = modelRows.map((m) => m.id);
  const categoryIds = Array.from(new Set(modelRows.map((m) => m.categoryId)));

  const [catRows, tierRows] = await Promise.all([
    db
      .select()
      .from(unitCategories)
      .where(inArray(unitCategories.id, categoryIds)),
    db
      .select()
      .from(unitPricingTiers)
      .where(inArray(unitPricingTiers.unitModelId, modelIds))
      .orderBy(asc(unitPricingTiers.durationHours)),
  ]);

  const catMap = indexByKey(catRows, (c) => c.id);
  const tiersByModel = groupByKey(tierRows, (t) => t.unitModelId);

  return modelRows.map((m) => ({
    ...m,
    category: catMap.get(m.categoryId)!,
    pricingTiers: tiersByModel.get(m.id) ?? [],
  }));
}

export async function hydrateUnits(unitRows: UnitRow[]) {
  if (unitRows.length === 0) {
    return [];
  }
  const branchIds = Array.from(new Set(unitRows.map((u) => u.branchId)));
  const modelIds = Array.from(new Set(unitRows.map((u) => u.unitModelId)));

  const [branchRows, rawModelRows] = await Promise.all([
    db.select().from(branches).where(inArray(branches.id, branchIds)),
    db.select().from(unitModels).where(inArray(unitModels.id, modelIds)),
  ]);

  const hydratedModels = await hydrateUnitModels(rawModelRows);
  const branchMap = indexByKey(branchRows, (b) => b.id);
  const modelMap = indexByKey(hydratedModels, (m) => m.id);

  return unitRows.map((u) => ({
    ...u,
    branch: branchMap.get(u.branchId)!,
    unitModel: modelMap.get(u.unitModelId)!,
  }));
}

export async function hydrateOrders(orderRows: OrderRow[]) {
  if (orderRows.length === 0) {
    return [];
  }
  const orderIds = orderRows.map((o) => o.id);
  const customerIds = Array.from(new Set(orderRows.map((o) => o.customerId)));
  const branchIds = Array.from(new Set(orderRows.map((o) => o.branchId)));
  const statusIds = Array.from(new Set(orderRows.map((o) => o.statusId)));
  const promoIds = Array.from(
    new Set(
      orderRows
        .map((o) => o.promoId)
        .filter((id): id is number => id !== null)
    )
  );
  const purposeCodes = Array.from(
    new Set(
      orderRows
        .map((o) => o.rentalPurposeCode)
        .filter((code): code is string => Boolean(code))
    )
  );

  const [
    custRows,
    branchRows,
    branchLocRows,
    statusRows,
    promoRows,
    purposeRows,
    agreementRows,
    promoUsageRows,
    itemRows,
    paymentRows,
    historyRows,
  ] = await Promise.all([
    db.select().from(customers).where(inArray(customers.id, customerIds)),
    db.select().from(branches).where(inArray(branches.id, branchIds)),
    db
      .select()
      .from(branchLocations)
      .where(inArray(branchLocations.branchId, branchIds)),
    db.select().from(orderStatuses).where(inArray(orderStatuses.id, statusIds)),
    promoIds.length > 0
      ? db.select().from(promos).where(inArray(promos.id, promoIds))
      : Promise.resolve([]),
    purposeCodes.length > 0
      ? db
          .select()
          .from(rentalPurposes)
          .where(inArray(rentalPurposes.code, purposeCodes))
      : Promise.resolve([]),
    db
      .select()
      .from(orderAgreements)
      .where(inArray(orderAgreements.orderId, orderIds)),
    db
      .select()
      .from(promoUsages)
      .where(inArray(promoUsages.orderId, orderIds)),
    db
      .select()
      .from(orderItems)
      .where(inArray(orderItems.orderId, orderIds))
      .orderBy(asc(orderItems.id)),
    db
      .select()
      .from(payments)
      .where(inArray(payments.orderId, orderIds))
      .orderBy(asc(payments.paidAt), asc(payments.id)),
    db
      .select()
      .from(orderHistories)
      .where(inArray(orderHistories.orderId, orderIds))
      .orderBy(desc(orderHistories.createdAt)),
  ]);

  const unitIds = Array.from(new Set(itemRows.map((i) => i.unitId)));
  const pmIds = Array.from(new Set(paymentRows.map((p) => p.paymentMethodId)));

  const [rawUnitRows, pmRows] = await Promise.all([
    unitIds.length > 0
      ? db.select().from(units).where(inArray(units.id, unitIds))
      : Promise.resolve([]),
    pmIds.length > 0
      ? db
          .select()
          .from(paymentMethods)
          .where(inArray(paymentMethods.id, pmIds))
      : Promise.resolve([]),
  ]);

  const hydratedUnits = await hydrateUnits(rawUnitRows);

  const custMap = indexByKey(custRows, (c) => c.id);
  const branchLocMap = indexByKey(branchLocRows, (l) => l.branchId);
  const branchMap = indexByKey(
    branchRows.map((b) => ({
      ...b,
      location: branchLocMap.get(b.id) ?? null,
    })),
    (b) => b.id
  );
  const statusMap = indexByKey(statusRows, (s) => s.id);
  const promoMap = indexByKey(promoRows, (p) => p.id);
  const purposeMap = indexByKey(purposeRows, (p) => p.code);
  const agreementMap = indexByKey(agreementRows, (a) => a.orderId);
  const usagesByOrder = groupByKey(promoUsageRows, (u) => u.orderId);
  const unitMap = indexByKey(hydratedUnits, (u) => u.id);
  const pmMap = indexByKey(pmRows, (pm) => pm.id);
  const historiesByOrder = groupByKey(historyRows, (h) => h.orderId);

  const itemsByOrder = groupByKey(
    itemRows.map((item) => ({
      ...item,
      unit: unitMap.get(item.unitId)!,
    })),
    (i) => i.orderId
  );

  const paymentsByOrder = groupByKey(
    paymentRows.map((pay) => ({
      ...pay,
      paymentMethod: pmMap.get(pay.paymentMethodId)!,
    })),
    (p) => p.orderId
  );

  return orderRows.map((order) => ({
    ...order,
    customer: custMap.get(order.customerId)!,
    branch: branchMap.get(order.branchId)!,
    status: statusMap.get(order.statusId)!,
    promo: order.promoId ? (promoMap.get(order.promoId) ?? null) : null,
    rentalPurpose: order.rentalPurposeCode
      ? (purposeMap.get(order.rentalPurposeCode) ?? null)
      : null,
    agreement: agreementMap.get(order.id) ?? null,
    promoUsages: usagesByOrder.get(order.id) ?? [],
    items: itemsByOrder.get(order.id) ?? [],
    payments: paymentsByOrder.get(order.id) ?? [],
    histories: historiesByOrder.get(order.id) ?? [],
  }));
}

export async function hydrateMaintenances(maintRows: MaintenanceRow[]) {
  if (maintRows.length === 0) {
    return [];
  }
  const unitIds = Array.from(new Set(maintRows.map((m) => m.unitId)));
  const rawUnits = await db
    .select()
    .from(units)
    .where(inArray(units.id, unitIds));
  const hydratedUnits = await hydrateUnits(rawUnits);
  const unitMap = indexByKey(hydratedUnits, (u) => u.id);

  return maintRows.map((m) => ({
    ...m,
    unit: unitMap.get(m.unitId)!,
  }));
}

export async function hydrateFinancialTransactions(
  txRows: FinancialTransactionRow[]
) {
  if (txRows.length === 0) {
    return [];
  }
  const branchIds = Array.from(new Set(txRows.map((t) => t.branchId)));
  const catIds = Array.from(new Set(txRows.map((t) => t.categoryId)));
  const orderIds = Array.from(
    new Set(
      txRows.map((t) => t.orderId).filter((id): id is number => id !== null)
    )
  );
  const paymentIds = Array.from(
    new Set(
      txRows.map((t) => t.paymentId).filter((id): id is number => id !== null)
    )
  );

  const [branchRows, catRows, orderRows, paymentRows] = await Promise.all([
    db.select().from(branches).where(inArray(branches.id, branchIds)),
    db
      .select()
      .from(financialCategories)
      .where(inArray(financialCategories.id, catIds)),
    orderIds.length > 0
      ? db.select().from(orders).where(inArray(orders.id, orderIds))
      : Promise.resolve([]),
    paymentIds.length > 0
      ? db.select().from(payments).where(inArray(payments.id, paymentIds))
      : Promise.resolve([]),
  ]);

  const pmIds = Array.from(new Set(paymentRows.map((p) => p.paymentMethodId)));
  const pmRows =
    pmIds.length > 0
      ? await db
          .select()
          .from(paymentMethods)
          .where(inArray(paymentMethods.id, pmIds))
      : [];

  const branchMap = indexByKey(branchRows, (b) => b.id);
  const catMap = indexByKey(catRows, (c) => c.id);
  const orderMap = indexByKey(orderRows, (o) => o.id);
  const pmMap = indexByKey(pmRows, (pm) => pm.id);
  const paymentMap = indexByKey(
    paymentRows.map((p) => ({
      ...p,
      paymentMethod: pmMap.get(p.paymentMethodId)!,
    })),
    (p) => p.id
  );

  return txRows.map((t) => ({
    ...t,
    branch: branchMap.get(t.branchId)!,
    financialCategory: catMap.get(t.categoryId)!,
    order: t.orderId ? (orderMap.get(t.orderId) ?? null) : null,
    payment: t.paymentId ? (paymentMap.get(t.paymentId) ?? null) : null,
  }));
}

export async function hydrateConversations(convRows: WaConversationRow[]) {
  if (convRows.length === 0) {
    return [];
  }
  const convIds = convRows.map((c) => c.id);
  const customerIds = Array.from(
    new Set(
      convRows
        .map((c) => c.customerId)
        .filter((id): id is number => id !== null)
    )
  );

  const [custRows, convLabelRows] = await Promise.all([
    customerIds.length > 0
      ? db.select().from(customers).where(inArray(customers.id, customerIds))
      : Promise.resolve([]),
    db
      .select()
      .from(waConversationLabels)
      .where(inArray(waConversationLabels.conversationId, convIds)),
  ]);

  const labelIds = Array.from(new Set(convLabelRows.map((cl) => cl.labelId)));
  const labelRows =
    labelIds.length > 0
      ? await db.select().from(waLabels).where(inArray(waLabels.id, labelIds))
      : [];

  const custMap = indexByKey(custRows, (c) => c.id);
  const labelMap = indexByKey(labelRows, (l) => l.id);
  const labelsByConv = groupByKey(
    convLabelRows
      .filter((cl) => labelMap.has(cl.labelId))
      .map((cl) => ({
        ...cl,
        label: labelMap.get(cl.labelId)!,
      })),
    (cl) => cl.conversationId
  );

  return convRows.map((conv) => ({
    ...conv,
    customer: conv.customerId ? (custMap.get(conv.customerId) ?? null) : null,
    labels: labelsByConv.get(conv.id) ?? [],
  }));
}
