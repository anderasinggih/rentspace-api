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
  createUnitPricingTier,
  deleteUnitPricingTier,
  updateUnitPricingTier,
} from "@/services/inventory.service";

export async function POST(request: NextRequest) {
  const { session, errorResponse } = await requireApiPermission("units.write");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    if (body.branchId === undefined || body.branchId === null || String(body.branchId).trim() === "") {
      assertAllBranchesAccess(session, "menambah tarif global");
    } else {
      assertBranchAccess(
        session,
        assertPositiveInt(body.branchId, "Cabang"),
        "Tambah tarif cabang"
      );
    }
    const id = await createUnitPricingTier(body);
    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menambah paket harga.") },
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
    if (body.branchId === undefined || body.branchId === null || String(body.branchId).trim() === "") {
      assertAllBranchesAccess(session, "mengubah tarif global");
    } else {
      assertBranchAccess(
        session,
        assertPositiveInt(body.branchId, "Cabang"),
        "Ubah tarif cabang"
      );
    }
    await updateUnitPricingTier(body);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal memperbarui paket harga.") },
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
    assertAllBranchesAccess(session, "menghapus paket harga");
    await deleteUnitPricingTier(request.nextUrl.searchParams.get("id"));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menghapus paket harga.") },
      { status: getApiErrorStatus(error) }
    );
  }
}
