import { NextRequest, NextResponse } from "next/server";
import {
  getApiErrorStatus,
  getMysqlErrorMessage,
  requireApiPermission,
} from "@/lib/api-auth";
import {
  assertBranchAccess,
  resolveScopedBranchFilter,
} from "@/lib/branch-scope";
import { formatRupiah } from "@/lib/format";
import { recordActivity } from "@/services/activity.service";
import { assertFinanceEntryBranchAccess } from "@/services/branch-guard.service";
import {
  createManualFinanceEntry,
  deleteManualFinanceEntry,
  getFinanceOverviewData,
} from "@/services/finance.service";

function parseFilter(searchParams: URLSearchParams) {
  const branchParam = searchParams.get("branchId");
  const startDate = searchParams.get("startDate")?.trim() || undefined;
  const endDate = searchParams.get("endDate")?.trim() || undefined;
  let branchId: number | undefined;

  if (branchParam && branchParam !== "all") {
    const parsed = Number.parseInt(branchParam, 10);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      throw new Error("Filter cabang tidak valid.");
    }
    branchId = parsed;
  }

  return { branchId, startDate, endDate };
}

export async function GET(request: NextRequest) {
  const { session, errorResponse } = await requireApiPermission("finance.view");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const filter = parseFilter(request.nextUrl.searchParams);
    const scoped = resolveScopedBranchFilter(session, filter.branchId ?? null);
    const data = await getFinanceOverviewData({
      ...filter,
      branchId: scoped.selectedBranchId ?? undefined,
      allowedBranchIds: scoped.allowedBranchIds,
    });
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json(
      {
        error: getMysqlErrorMessage(error, "Gagal memuat laporan keuangan."),
      },
      { status: getApiErrorStatus(error) }
    );
  }
}

export async function POST(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("finance.write");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as {
      branchId?: unknown;
      categoryId?: unknown;
      amount?: unknown;
      description?: unknown;
      transactionDate?: unknown;
    };

    const branchId = Number(body.branchId);
    assertBranchAccess(session, branchId, "Catat mutasi kas");

    const amount = Number(body.amount);
    const description = String(body.description ?? "");
    const id = await createManualFinanceEntry({
      branchId,
      categoryId: Number(body.categoryId),
      amount,
      description,
      transactionDate: String(body.transactionDate ?? ""),
    });

    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      branchId,
      module: "finance",
      action: "finance.entry_created",
      entityType: "finance",
      entityId: String(id),
      entityLabel: description.slice(0, 80) || `Kas #${id}`,
      entityHref: "/finance",
      summary: `Mencatat mutasi kas ${formatRupiah(amount)}: ${description.slice(0, 120)}`,
    });

    const filter = parseFilter(request.nextUrl.searchParams);
    const scoped = resolveScopedBranchFilter(session, filter.branchId ?? null);
    const data = await getFinanceOverviewData({
      ...filter,
      branchId: scoped.selectedBranchId ?? undefined,
      allowedBranchIds: scoped.allowedBranchIds,
    });
    return NextResponse.json({ id, ...data }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        error: getMysqlErrorMessage(
          error,
          "Gagal mencatat transaksi keuangan."
        ),
      },
      { status: getApiErrorStatus(error) }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("finance.write");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as { id?: unknown };
    const id = Number(body.id);
    const entryBranchId = await assertFinanceEntryBranchAccess(session, id);
    await deleteManualFinanceEntry(id);
    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      branchId: entryBranchId,
      module: "finance",
      action: "finance.entry_deleted",
      entityType: "finance",
      entityId: String(id),
      entityLabel: `Kas #${id}`,
      entityHref: "/finance",
      summary: `Menghapus catatan kas manual #${id}`,
    });
    const filter = parseFilter(request.nextUrl.searchParams);
    const scoped = resolveScopedBranchFilter(session, filter.branchId ?? null);
    const data = await getFinanceOverviewData({
      ...filter,
      branchId: scoped.selectedBranchId ?? undefined,
      allowedBranchIds: scoped.allowedBranchIds,
    });
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json(
      {
        error: getMysqlErrorMessage(
          error,
          "Gagal menghapus catatan keuangan."
        ),
      },
      { status: getApiErrorStatus(error) }
    );
  }
}
