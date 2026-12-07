import { NextRequest, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { getDashboardOverviewData } from "@/services/dashboard.service";

export async function GET(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("dashboard.view");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const searchParams = request.nextUrl.searchParams;
    const timeframe = searchParams.get("timeframe");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const rawBranchId = searchParams.get("branchId");
    const branchId =
      rawBranchId && rawBranchId.trim().length > 0 ? Number(rawBranchId) : null;

    if (branchId !== null && (!Number.isInteger(branchId) || branchId <= 0)) {
      return NextResponse.json(
        { error: "Parameter branchId tidak valid." },
        { status: 400 }
      );
    }

    const data = await getDashboardOverviewData({
      timeframe,
      startDate,
      endDate,
      branchId,
    });
    return NextResponse.json(data);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal memuat analitik dashboard.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
