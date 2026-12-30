import { NextRequest, NextResponse } from "next/server";
import {
  getApiErrorStatus,
  getMysqlErrorMessage,
  requireApiPermission,
} from "@/lib/api-auth";
import {
  assertAllBranchesAccess,
  assertBranchAccess,
} from "@/lib/branch-scope";
import { assertPositiveInt } from "@/lib/validation";
import {
  createBranch,
  deleteBranch,
  updateBranch,
} from "@/services/inventory.service";

export async function POST(request: NextRequest) {
  const { session, errorResponse } = await requireApiPermission("units.write");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    assertAllBranchesAccess(session, "menambah cabang baru");
    const body = (await request.json()) as Record<string, unknown>;
    const id = await createBranch(body, session);
    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menambah cabang.") },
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
    const branchId = assertPositiveInt(body.id, "ID cabang");
    assertBranchAccess(session, branchId, "Edit cabang");
    await updateBranch(body, session);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal memperbarui cabang.") },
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
    assertAllBranchesAccess(session, "menghapus cabang");
    await deleteBranch(request.nextUrl.searchParams.get("id"), session);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menghapus cabang.") },
      { status: getApiErrorStatus(error) }
    );
  }
}
