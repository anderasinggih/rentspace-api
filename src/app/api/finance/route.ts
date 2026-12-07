import { NextRequest, NextResponse } from "next/server";
import { getMysqlErrorMessage, requireApiPermission } from "@/lib/api-auth";
import { formatRupiah } from "@/lib/format";
import { recordActivity } from "@/services/activity.service";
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
  const { errorResponse } = await requireApiPermission("finance.view");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const filter = parseFilter(request.nextUrl.searchParams);
    const data = await getFinanceOverviewData(filter);
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json(
      {
        error: getMysqlErrorMessage(error, "Gagal memuat laporan keuangan."),
      },
      { status: 400 }
    );
  }
}

export async function POST(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("finance.write");
  if (errorResponse) {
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

    const amount = Number(body.amount);
    const description = String(body.description ?? "");
    const id = await createManualFinanceEntry({
      branchId: Number(body.branchId),
      categoryId: Number(body.categoryId),
      amount,
      description,
      transactionDate: String(body.transactionDate ?? ""),
    });

    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "finance",
      action: "finance.entry_created",
      entityType: "finance",
      entityId: String(id),
      entityLabel: description.slice(0, 80) || `Kas #${id}`,
      entityHref: "/finance",
      summary: `Mencatat mutasi kas ${formatRupiah(amount)}: ${description.slice(0, 120)}`,
    });

    const filter = parseFilter(request.nextUrl.searchParams);
    const data = await getFinanceOverviewData(filter);
    return NextResponse.json({ id, ...data }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        error: getMysqlErrorMessage(
          error,
          "Gagal mencatat transaksi keuangan."
        ),
      },
      { status: 400 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("finance.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as { id?: unknown };
    const id = Number(body.id);
    await deleteManualFinanceEntry(id);
    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "finance",
      action: "finance.entry_deleted",
      entityType: "finance",
      entityId: String(id),
      entityLabel: `Kas #${id}`,
      entityHref: "/finance",
      summary: `Menghapus catatan kas manual #${id}`,
    });
    const filter = parseFilter(request.nextUrl.searchParams);
    const data = await getFinanceOverviewData(filter);
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json(
      {
        error: getMysqlErrorMessage(
          error,
          "Gagal menghapus catatan keuangan."
        ),
      },
      { status: 400 }
    );
  }
}
