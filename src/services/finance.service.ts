import "server-only";
import { and, asc, desc, eq, inArray, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
  branches,
  financialCategories,
  financialTransactions,
} from "@/db/schema";
import {
  formatFinanceLedgerCsv,
  type FinanceLedgerExportRow,
} from "@/lib/finance-csv";
import { assertNonEmpty, assertPositiveInt } from "@/lib/validation";

export interface FinanceFilterInput {
  branchId?: number;
  allowedBranchIds?: number[] | null;
  startDate?: string;
  endDate?: string;
}

export interface FinanceOverviewData {
  totals: {
    income: number;
    expense: number;
    net: number;
  };
  branchSummary: Array<{
    branchId: number;
    branchCode: string;
    branchName: string;
    income: number;
    expense: number;
    net: number;
  }>;
  entries: Array<
    FinanceLedgerExportRow & {
      branchId: number;
      branchCode: string;
      categoryId: number;
      categoryCode: string;
      orderId: number | null;
      paymentId: number | null;
    }
  >;
  branches: Array<{ id: number; name: string; code: string }>;
  categories: Array<{
    id: number;
    code: string;
    name: string;
    direction: "income" | "expense";
    isSystem: boolean;
  }>;
}

function parseDateBoundary(value: string, boundary: "start" | "end"): Date {
  const suffix =
    boundary === "start" ? "T00:00:00.000" : "T23:59:59.999";
  const parsed = new Date(`${value}${suffix}`);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("Format tanggal filter keuangan tidak valid.");
  }
  return parsed;
}

export async function getFinanceOverviewData(
  filter: FinanceFilterInput = {}
): Promise<FinanceOverviewData> {
  const allowedSet = Array.isArray(filter.allowedBranchIds)
    ? new Set(filter.allowedBranchIds)
    : null;
  const effectiveBranchIds = filter.branchId
    ? [filter.branchId]
    : filter.allowedBranchIds ?? null;

  const conditions: SQL[] = [];
  if (effectiveBranchIds && effectiveBranchIds.length > 0) {
    conditions.push(
      inArray(financialTransactions.branchId, effectiveBranchIds)
    );
  }
  const startBoundary = filter.startDate
    ? parseDateBoundary(filter.startDate, "start")
    : null;
  const endBoundary = filter.endDate
    ? parseDateBoundary(filter.endDate, "end")
    : null;

  const [ledgerRows, branchRows, categoryRows] = await Promise.all([
    effectiveBranchIds && effectiveBranchIds.length === 0
      ? Promise.resolve([])
      : db.query.financialTransactions.findMany({
          where: conditions.length > 0 ? and(...conditions) : undefined,
          with: {
            branch: true,
            financialCategory: true,
            order: true,
            payment: true,
          },
          orderBy: [
            desc(financialTransactions.transactionDate),
            desc(financialTransactions.id),
          ],
        }),
    db
      .select({ id: branches.id, name: branches.name, code: branches.code })
      .from(branches)
      .where(eq(branches.isActive, true))
      .orderBy(asc(branches.id)),
    db
      .select({
        id: financialCategories.id,
        code: financialCategories.code,
        name: financialCategories.name,
        direction: financialCategories.direction,
        isSystem: financialCategories.isSystem,
      })
      .from(financialCategories)
      .where(eq(financialCategories.isActive, true))
      .orderBy(asc(financialCategories.id)),
  ]);

  const scopedBranches = allowedSet
    ? branchRows.filter((b) => allowedSet.has(b.id))
    : branchRows;

  let totalIncome = 0;
  let totalExpense = 0;
  const branchSummaryMap = new Map<
    number,
    {
      branchId: number;
      branchCode: string;
      branchName: string;
      income: number;
      expense: number;
    }
  >();

  for (const branch of scopedBranches) {
    branchSummaryMap.set(branch.id, {
      branchId: branch.id,
      branchCode: branch.code,
      branchName: branch.name,
      income: 0,
      expense: 0,
    });
  }

  const effectiveLedgerRows = ledgerRows
    .map((row) => ({
      row,
      effectiveDate: row.payment?.paidAt ?? row.transactionDate,
    }))
    .filter(({ effectiveDate }) => {
      if (startBoundary && effectiveDate.getTime() < startBoundary.getTime()) {
        return false;
      }
      if (endBoundary && effectiveDate.getTime() > endBoundary.getTime()) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const diff = b.effectiveDate.getTime() - a.effectiveDate.getTime();
      return diff !== 0 ? diff : b.row.id - a.row.id;
    });

  const entries = effectiveLedgerRows.map(({ row, effectiveDate }) => {
    if (row.direction === "income") {
      totalIncome += row.amount;
    } else {
      totalExpense += row.amount;
    }

    const summary = branchSummaryMap.get(row.branchId) ?? {
      branchId: row.branchId,
      branchCode: row.branch.code,
      branchName: row.branch.name,
      income: 0,
      expense: 0,
    };
    if (row.direction === "income") {
      summary.income += row.amount;
    } else {
      summary.expense += row.amount;
    }
    branchSummaryMap.set(row.branchId, summary);

    return {
      id: row.id,
      branchId: row.branchId,
      branchCode: row.branch.code,
      branchName: row.branch.name,
      categoryId: row.categoryId,
      categoryCode: row.financialCategory.code,
      categoryName: row.financialCategory.name,
      direction: row.direction,
      amount: row.amount,
      description: row.description,
      transactionDate: effectiveDate.toISOString(),
      orderId: row.orderId,
      paymentId: row.paymentId,
      bookingCode: row.order?.bookingCode ?? null,
      isSystemGenerated: row.paymentId !== null,
    };
  });

  const branchSummary = Array.from(branchSummaryMap.values())
    .filter((item) => !filter.branchId || item.branchId === filter.branchId)
    .map((item) => ({
      ...item,
      net: item.income - item.expense,
    }));

  return {
    totals: {
      income: totalIncome,
      expense: totalExpense,
      net: totalIncome - totalExpense,
    },
    branchSummary,
    entries,
    branches: scopedBranches,
    categories: categoryRows,
  };
}

export async function createManualFinanceEntry(input: {
  branchId: number;
  categoryId: number;
  amount: number;
  description: string;
  transactionDate: string;
}): Promise<number> {
  const branchId = assertPositiveInt(input.branchId, "Cabang");
  const categoryId = assertPositiveInt(input.categoryId, "Kategori keuangan");
  const amount = assertPositiveInt(input.amount, "Nominal");
  const description = assertNonEmpty(input.description, "Keterangan transaksi");
  const parsedDate = new Date(assertNonEmpty(input.transactionDate, "Tanggal"));

  if (Number.isNaN(parsedDate.getTime())) {
    throw new Error("Tanggal transaksi tidak valid.");
  }

  const [branch] = await db
    .select({ id: branches.id })
    .from(branches)
    .where(eq(branches.id, branchId))
    .limit(1);
  if (!branch) {
    throw new Error("Cabang tidak ditemukan.");
  }

  const [category] = await db
    .select()
    .from(financialCategories)
    .where(eq(financialCategories.id, categoryId))
    .limit(1);
  if (!category || !category.isActive) {
    throw new Error("Kategori keuangan tidak ditemukan atau nonaktif.");
  }

  const now = new Date();
  const [inserted] = await db
    .insert(financialTransactions)
    .values({
      branchId,
      categoryId,
      orderId: null,
      paymentId: null,
      direction: category.direction,
      amount,
      description,
      transactionDate: parsedDate,
      createdAt: now,
    })
    .$returningId();

  return inserted.id;
}

export async function deleteManualFinanceEntry(entryId: number): Promise<void> {
  const id = assertPositiveInt(entryId, "ID transaksi keuangan");
  const [existing] = await db
    .select({
      id: financialTransactions.id,
      paymentId: financialTransactions.paymentId,
    })
    .from(financialTransactions)
    .where(eq(financialTransactions.id, id))
    .limit(1);

  if (!existing) {
    throw new Error("Catatan keuangan tidak ditemukan.");
  }
  if (existing.paymentId !== null) {
    throw new Error(
      "Catatan keuangan otomatis dari pembayaran order tidak dapat dihapus langsung."
    );
  }

  await db
    .delete(financialTransactions)
    .where(eq(financialTransactions.id, id));
}

export async function buildFinanceCsv(
  filter: FinanceFilterInput = {}
): Promise<string> {
  const data = await getFinanceOverviewData(filter);
  return formatFinanceLedgerCsv(data.entries);
}
