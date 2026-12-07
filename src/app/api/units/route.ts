import { NextRequest, NextResponse } from "next/server";
import { getMysqlErrorMessage, requireApiPermission } from "@/lib/api-auth";
import {
  createUnit,
  deleteUnit,
  updateUnit,
} from "@/services/inventory.service";

export async function POST(request: NextRequest) {
  const { session, errorResponse } = await requireApiPermission("units.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const id = await createUnit(body, session);
    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menambah unit.") },
      { status: 400 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const { session, errorResponse } = await requireApiPermission("units.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    await updateUnit(body, session);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal memperbarui unit.") },
      { status: 400 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { session, errorResponse } = await requireApiPermission("units.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    await deleteUnit(request.nextUrl.searchParams.get("id"), session);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menghapus unit.") },
      { status: 400 }
    );
  }
}
