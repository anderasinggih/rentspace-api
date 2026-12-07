import { NextRequest, NextResponse } from "next/server";
import { getMysqlErrorMessage, requireApiPermission } from "@/lib/api-auth";
import {
  createUnitMaintenance,
  deleteUnitMaintenance,
  updateUnitMaintenance,
} from "@/services/inventory.service";

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("units.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const id = await createUnitMaintenance(body);
    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menjadwalkan maintenance.") },
      { status: 400 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("units.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    await updateUnitMaintenance(body);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal memperbarui maintenance.") },
      { status: 400 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("units.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    await deleteUnitMaintenance(request.nextUrl.searchParams.get("id"));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menghapus maintenance.") },
      { status: 400 }
    );
  }
}
