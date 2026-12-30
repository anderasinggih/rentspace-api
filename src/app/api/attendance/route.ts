import { NextRequest, NextResponse } from "next/server";
import {
  getApiErrorStatus,
  getMysqlErrorMessage,
  requireApiPermission,
} from "@/lib/api-auth";
import { resolveScopedBranchFilter } from "@/lib/branch-scope";
import { hasPermission } from "@/lib/rbac";
import {
  clockInEmployee,
  clockOutEmployee,
  getAttendanceWorkspaceData,
} from "@/services/attendance.service";

function parseQuery(searchParams: URLSearchParams) {
  const monthKey = searchParams.get("month")?.trim() || undefined;
  const branchParam = searchParams.get("branchId");
  let branchId: number | null = null;

  if (branchParam && branchParam !== "all") {
    const parsed = Number.parseInt(branchParam, 10);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      throw new Error("Filter cabang tidak valid.");
    }
    branchId = parsed;
  }

  return { monthKey, branchId };
}

export async function GET(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("attendance.view");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const query = parseQuery(request.nextUrl.searchParams);
    const scoped = resolveScopedBranchFilter(session, query.branchId);
    const data = await getAttendanceWorkspaceData({
      userId: session.userId,
      roleCode: session.roleCode,
      branchScope: session.branchScope,
      allowedBranchIds: scoped.allowedBranchIds,
      selectedBranchId: scoped.selectedBranchId,
      monthKey: query.monthKey,
      canManage: hasPermission(session.permissions, "attendance.manage"),
    });
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json(
      {
        error: getMysqlErrorMessage(error, "Gagal memuat data absensi."),
      },
      { status: getApiErrorStatus(error) }
    );
  }
}

export async function POST(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("attendance.view");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as {
      action?: unknown;
      branchId?: unknown;
      notes?: unknown;
    };

    const action = typeof body.action === "string" ? body.action.trim() : "";
    const actor = {
      userId: session.userId,
      displayName: session.displayName,
      roleCode: session.roleCode,
      branchScope: session.branchScope,
      allowedBranchIds: session.allowedBranchIds,
    };

    let attendanceId: number;
    if (action === "clock_in") {
      attendanceId = await clockInEmployee({
        actor,
        branchId: body.branchId,
        notes: body.notes,
      });
    } else if (action === "clock_out") {
      attendanceId = await clockOutEmployee({
        actor,
        notes: body.notes,
      });
    } else {
      throw new Error("Aksi absensi harus 'clock_in' atau 'clock_out'.");
    }

    const query = parseQuery(request.nextUrl.searchParams);
    const scoped = resolveScopedBranchFilter(session, query.branchId);
    const data = await getAttendanceWorkspaceData({
      userId: session.userId,
      roleCode: session.roleCode,
      branchScope: session.branchScope,
      allowedBranchIds: scoped.allowedBranchIds,
      selectedBranchId: scoped.selectedBranchId,
      monthKey: query.monthKey,
      canManage: hasPermission(session.permissions, "attendance.manage"),
    });

    return NextResponse.json({ id: attendanceId, ...data });
  } catch (error) {
    return NextResponse.json(
      {
        error: getMysqlErrorMessage(error, "Gagal menyimpan absensi."),
      },
      { status: getApiErrorStatus(error) }
    );
  }
}
