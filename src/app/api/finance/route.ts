import { NextRequest, NextResponse } from "next/server";
import { getMysqlErrorMessage, requireApiPermission } from "@/lib/api-auth";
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
  const { errorResponse } = await requireApiPermission("finance.write");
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

    const id = await createManualFinanceEntry({
      branchId: Number(body.branchId),
      categoryId: Number(body.categoryId),
      amount: Number(body.amount),
      description: String(body.description ?? ""),
      transactionDate: String(body.transactionDate ?? ""),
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
  const { errorResponse } = await requireApiPermission("finance.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as { id?: unknown };
    await deleteManualFinanceEntry(Number(body.id));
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
