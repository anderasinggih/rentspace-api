import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { unitPricingTiers } from "@/db/schema";
import { getMysqlErrorMessage, requireApiPermission } from "@/lib/api-auth";
import { assertNonEmpty, assertPositiveInt } from "@/lib/validation";

function parseOptionalBranchId(value: unknown): number | null {
  if (value === undefined || value === null || String(value).trim() === "") {
    return null;
  }
  return assertPositiveInt(value, "Cabang tier harga");
}

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("units.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const unitModelId = assertPositiveInt(body.unitModelId, "Model unit");
    const branchId = parseOptionalBranchId(body.branchId);
    const label = assertNonEmpty(body.label, "Label durasi");
    const durationHours = assertPositiveInt(body.durationHours, "Durasi (jam)");
    const price = assertPositiveInt(body.price, "Harga sewa");

    const [inserted] = await db
      .insert(unitPricingTiers)
      .values({
        unitModelId,
        branchId,
        label,
        durationHours,
        price,
        isActive: body.isActive !== false,
        createdAt: new Date(),
      })
      .$returningId();

    return NextResponse.json({ ok: true, id: inserted.id }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menambah paket harga.") },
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
    const id = assertPositiveInt(body.id, "ID paket harga");
    const branchId = parseOptionalBranchId(body.branchId);
    const label = assertNonEmpty(body.label, "Label durasi");
    const durationHours = assertPositiveInt(body.durationHours, "Durasi (jam)");
    const price = assertPositiveInt(body.price, "Harga sewa");

    await db
      .update(unitPricingTiers)
      .set({
        branchId,
        label,
        durationHours,
        price,
        isActive: Boolean(body.isActive),
      })
      .where(eq(unitPricingTiers.id, id));

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal memperbarui paket harga.") },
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
    const id = assertPositiveInt(request.nextUrl.searchParams.get("id"), "ID paket harga");
    await db.delete(unitPricingTiers).where(eq(unitPricingTiers.id, id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menghapus paket harga.") },
      { status: 400 }
    );
  }
}
