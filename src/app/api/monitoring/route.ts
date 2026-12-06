import { NextRequest, NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/api-auth";
import { getMonitoringWorkspaceData } from "@/services/monitoring.service";

export async function GET(request: NextRequest) {
  const { errorResponse } = await requireApiAdmin();
  if (errorResponse) {
    return errorResponse;
  }

  const branchParam = request.nextUrl.searchParams.get("branchId");
  const branchId =
    branchParam && branchParam !== "all"
      ? Number.parseInt(branchParam, 10)
      : null;

  const data = await getMonitoringWorkspaceData({
    branchId: branchId && Number.isInteger(branchId) ? branchId : null,
    monthKey: request.nextUrl.searchParams.get("month"),
    anchorDate: request.nextUrl.searchParams.get("date"),
  });

  return NextResponse.json(data);
}
