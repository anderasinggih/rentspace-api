import { NextRequest, NextResponse } from "next/server";
import {
  getApiErrorStatus,
  getMysqlErrorMessage,
  requireApiPermission,
} from "@/lib/api-auth";
import { resolveScopedBranchFilter } from "@/lib/branch-scope";
import {
  getAttendanceWorkspaceData,
  saveEmployeeWeeklySchedule,
} from "@/services/attendance.service";

export async function PUT(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("attendance.manage");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as {
      targetUserId?: unknown;
      days?: unknown;
      monthKey?: string;
      branchId?: number | null;
    };

    await saveEmployeeWeeklySchedule({
      actor: {
        userId: session.userId,
        displayName: session.displayName,
        roleCode: session.roleCode,
        branchScope: session.branchScope,
        allowedBranchIds: session.allowedBranchIds,
      },
      targetUserId: body.targetUserId,
      days: body.days,
    });

    const requestedBranchId =
      typeof body.branchId === "number" && body.branchId > 0
        ? body.branchId
        : null;
    const scoped = resolveScopedBranchFilter(session, requestedBranchId);
    const data = await getAttendanceWorkspaceData({
      userId: session.userId,
      roleCode: session.roleCode,
      branchScope: session.branchScope,
      allowedBranchIds: scoped.allowedBranchIds,
      selectedBranchId: scoped.selectedBranchId,
      monthKey: body.monthKey,
      canManage: true,
    });

    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json(
      {
        error: getMysqlErrorMessage(
          error,
          "Gagal menyimpan jadwal shift karyawan."
        ),
      },
      { status: getApiErrorStatus(error) }
    );
  }
}
