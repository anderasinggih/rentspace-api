import { NextRequest, NextResponse } from "next/server";
import { getApiErrorStatus, requireApiPermission } from "@/lib/api-auth";
import { resolveScopedBranchFilter } from "@/lib/branch-scope";
import { buildFinanceCsv } from "@/services/finance.service";

export async function GET(request: NextRequest) {
  const { session, errorResponse } = await requireApiPermission("finance.view");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const searchParams = request.nextUrl.searchParams;
    const branchParam = searchParams.get("branchId");
    const startDate = searchParams.get("startDate")?.trim() || undefined;
    const endDate = searchParams.get("endDate")?.trim() || undefined;
    let branchId: number | undefined;

    if (branchParam && branchParam !== "all") {
      const parsed = Number.parseInt(branchParam, 10);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        return NextResponse.json(
          { error: "Filter cabang tidak valid." },
          { status: 400 }
        );
      }
      branchId = parsed;
    }

    const scoped = resolveScopedBranchFilter(session, branchId ?? null);
    const csv = await buildFinanceCsv({
      branchId: scoped.selectedBranchId ?? undefined,
      allowedBranchIds: scoped.allowedBranchIds,
      startDate,
      endDate,
    });
    const fileDate = new Date().toISOString().slice(0, 10);

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="rentalplus-finance-${fileDate}.csv"`,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal mengekspor CSV.";
    return NextResponse.json(
      { error: message },
      { status: getApiErrorStatus(error) }
    );
  }
}
