import { NextRequest, NextResponse } from "next/server";
import { getApiErrorStatus, requireApiPermission } from "@/lib/api-auth";
import { resolveScopedBranchFilter } from "@/lib/branch-scope";
import { getDashboardOverviewData } from "@/services/dashboard.service";

export async function GET(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("dashboard.view");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const searchParams = request.nextUrl.searchParams;
    const timeframe = searchParams.get("timeframe");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const rawBranchId = searchParams.get("branchId");
    const rawHeatmapYear = searchParams.get("heatmapYear");
    const branchId =
      rawBranchId && rawBranchId.trim().length > 0 ? Number(rawBranchId) : null;
    const heatmapYear =
      rawHeatmapYear && rawHeatmapYear.trim().length > 0
        ? Number(rawHeatmapYear)
        : null;

    if (branchId !== null && (!Number.isInteger(branchId) || branchId <= 0)) {
      return NextResponse.json(
        { error: "Parameter branchId tidak valid." },
        { status: 400 }
      );
    }

    const scoped = resolveScopedBranchFilter(session, branchId);
    const data = await getDashboardOverviewData({
      timeframe,
      startDate,
      endDate,
      branchId: scoped.selectedBranchId,
      heatmapYear,
      allowedBranchIds: scoped.allowedBranchIds,
    });
    return NextResponse.json(data);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal memuat analitik dashboard.";
    return NextResponse.json(
      { error: message },
      { status: getApiErrorStatus(error) }
    );
  }
}
