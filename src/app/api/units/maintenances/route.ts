import { NextRequest, NextResponse } from "next/server";
import {
  getApiErrorStatus,
  getMysqlErrorMessage,
  requireApiPermission,
} from "@/lib/api-auth";
import {
  assertMaintenanceBranchAccess,
  assertUnitBranchAccess,
} from "@/services/branch-guard.service";
import {
  createUnitMaintenance,
  deleteUnitMaintenance,
  updateUnitMaintenance,
} from "@/services/inventory.service";

export async function POST(request: NextRequest) {
  const { session, errorResponse } = await requireApiPermission("units.write");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    await assertUnitBranchAccess(session, body.unitId);
    const id = await createUnitMaintenance(body);
    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menjadwalkan maintenance.") },
      { status: getApiErrorStatus(error) }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const { session, errorResponse } = await requireApiPermission("units.write");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    await assertMaintenanceBranchAccess(session, body.id);
    if (body.unitId !== undefined) {
      await assertUnitBranchAccess(session, body.unitId);
    }
    await updateUnitMaintenance(body);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal memperbarui maintenance.") },
      { status: getApiErrorStatus(error) }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { session, errorResponse } = await requireApiPermission("units.write");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const rawId = request.nextUrl.searchParams.get("id");
    await assertMaintenanceBranchAccess(session, rawId);
    await deleteUnitMaintenance(rawId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menghapus maintenance.") },
      { status: getApiErrorStatus(error) }
    );
  }
}
