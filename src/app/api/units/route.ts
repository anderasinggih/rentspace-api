import { NextRequest, NextResponse } from "next/server";
import {
  getApiErrorStatus,
  getMysqlErrorMessage,
  requireApiPermission,
} from "@/lib/api-auth";
import { assertBranchAccess } from "@/lib/branch-scope";
import { assertPositiveInt } from "@/lib/validation";
import { assertUnitBranchAccess } from "@/services/branch-guard.service";
import {
  createUnit,
  deleteUnit,
  updateUnit,
} from "@/services/inventory.service";

export async function POST(request: NextRequest) {
  const { session, errorResponse } = await requireApiPermission("units.write");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const branchId = assertPositiveInt(body.branchId, "Cabang");
    assertBranchAccess(session, branchId, "Tambah unit");
    const id = await createUnit(body, session);
    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menambah unit.") },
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
    await assertUnitBranchAccess(session, body.id);
    if (body.branchId !== undefined) {
      const targetBranchId = assertPositiveInt(body.branchId, "Cabang");
      assertBranchAccess(session, targetBranchId, "Pindah cabang unit");
    }
    await updateUnit(body, session);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal memperbarui unit.") },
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
    await assertUnitBranchAccess(session, rawId);
    await deleteUnit(rawId, session);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menghapus unit.") },
      { status: getApiErrorStatus(error) }
    );
  }
}
