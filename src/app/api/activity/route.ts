import { NextRequest, NextResponse } from "next/server";
import { getApiErrorStatus, requireApiPermission } from "@/lib/api-auth";
import { resolveScopedBranchFilter } from "@/lib/branch-scope";
import { listActivityFeed } from "@/services/activity.service";

export async function GET(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("activity.view");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const params = request.nextUrl.searchParams;
    const pageRaw = params.get("page");
    const limitRaw = params.get("limit");
    const branchIdRaw = params.get("branchId");
    const parsedBranchId = branchIdRaw ? Number(branchIdRaw) : null;
    const scoped = resolveScopedBranchFilter(session, parsedBranchId);
    const effectiveBranchIds =
      scoped.selectedBranchId !== null
        ? [scoped.selectedBranchId]
        : scoped.allowedBranchIds;

    const data = await listActivityFeed({
      module: params.get("module"),
      actorType: params.get("actorType"),
      search: params.get("search"),
      startDate: params.get("startDate"),
      endDate: params.get("endDate"),
      allowedBranchIds: effectiveBranchIds,
      actorUserId: session.userId,
      page: pageRaw ? Number(pageRaw) : 1,
      limit: limitRaw ? Number(limitRaw) : 40,
    });

    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal memuat riwayat aktivitas.",
      },
      { status: getApiErrorStatus(error) }
    );
  }
}
