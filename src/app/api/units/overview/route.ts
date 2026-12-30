import { NextRequest, NextResponse } from "next/server";
import { getApiErrorStatus, requireApiPermission } from "@/lib/api-auth";
import { resolveScopedBranchFilter } from "@/lib/branch-scope";
import { getUnitsOverviewData } from "@/services/inventory.service";

export async function GET(request: NextRequest) {
  const { session, errorResponse } = await requireApiPermission("units.view");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const branchIdParam = request.nextUrl.searchParams.get("branchId");
    const parsedBranchId = branchIdParam ? Number(branchIdParam) : null;
    const scoped = resolveScopedBranchFilter(session, parsedBranchId);
    const effectiveBranchIds =
      scoped.selectedBranchId !== null
        ? [scoped.selectedBranchId]
        : scoped.allowedBranchIds;
    const data = await getUnitsOverviewData(effectiveBranchIds);
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Gagal memuat data unit.",
      },
      { status: getApiErrorStatus(error) }
    );
  }
}
