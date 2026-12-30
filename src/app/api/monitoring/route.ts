import { NextRequest, NextResponse } from "next/server";
import { getApiErrorStatus, requireApiPermission } from "@/lib/api-auth";
import { resolveScopedBranchFilter } from "@/lib/branch-scope";
import { getMonitoringWorkspaceData } from "@/services/monitoring.service";

export async function GET(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("monitoring.view");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const branchParam = request.nextUrl.searchParams.get("branchId");
    const parsedBranch =
      branchParam && branchParam !== "all"
        ? Number.parseInt(branchParam, 10)
        : null;
    const requestedBranchId =
      parsedBranch && Number.isInteger(parsedBranch) && parsedBranch > 0
        ? parsedBranch
        : null;

    const daysRaw = request.nextUrl.searchParams.get("days");
    const parsedDays = daysRaw ? Number.parseInt(daysRaw, 10) : null;
    const daysCount =
      parsedDays === 7 || parsedDays === 14 || parsedDays === 30
        ? parsedDays
        : 14;

    const scoped = resolveScopedBranchFilter(session, requestedBranchId);
    const data = await getMonitoringWorkspaceData({
      branchId: scoped.selectedBranchId,
      allowedBranchIds: scoped.allowedBranchIds,
      monthKey: request.nextUrl.searchParams.get("month"),
      anchorDate: request.nextUrl.searchParams.get("date"),
      daysCount,
    });

    return NextResponse.json(data);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal memuat monitoring.";
    return NextResponse.json(
      { error: message },
      { status: getApiErrorStatus(error) }
    );
  }
}
