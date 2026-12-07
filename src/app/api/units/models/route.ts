import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { unitModels } from "@/db/schema";
import { getMysqlErrorMessage, requireApiPermission } from "@/lib/api-auth";
import { assertNonEmpty, assertPositiveInt } from "@/lib/validation";

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("units.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const categoryId = assertPositiveInt(body.categoryId, "Kategori");
    const brand = assertNonEmpty(body.brand, "Merek");
    const name = assertNonEmpty(body.name, "Nama model");
    const storageSpec = assertNonEmpty(body.storageSpec, "Kapasitas penyimpanan");
    const colorDefault = assertNonEmpty(body.colorDefault, "Warna bawaan");
    const photoUrl =
      typeof body.photoUrl === "string" && body.photoUrl.trim().length > 0
        ? body.photoUrl.trim()
        : null;
    const now = new Date();

    const [inserted] = await db
      .insert(unitModels)
      .values({
        categoryId,
        brand,
        name,
        storageSpec,
        colorDefault,
        photoUrl,
        isActive: body.isActive !== false,
        createdAt: now,
        updatedAt: now,
      })
      .$returningId();

    return NextResponse.json({ ok: true, id: inserted.id }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menambah model unit.") },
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
    const id = assertPositiveInt(body.id, "ID model");
    const categoryId = assertPositiveInt(body.categoryId, "Kategori");
    const brand = assertNonEmpty(body.brand, "Merek");
    const name = assertNonEmpty(body.name, "Nama model");
    const storageSpec = assertNonEmpty(body.storageSpec, "Kapasitas penyimpanan");
    const colorDefault = assertNonEmpty(body.colorDefault, "Warna bawaan");
    const photoUrl =
      typeof body.photoUrl === "string" && body.photoUrl.trim().length > 0
        ? body.photoUrl.trim()
        : null;

    await db
      .update(unitModels)
      .set({
        categoryId,
        brand,
        name,
        storageSpec,
        colorDefault,
        photoUrl,
        isActive: Boolean(body.isActive),
        updatedAt: new Date(),
      })
      .where(eq(unitModels.id, id));

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal memperbarui model unit.") },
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
    const id = assertPositiveInt(request.nextUrl.searchParams.get("id"), "ID model");
    await db.delete(unitModels).where(eq(unitModels.id, id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menghapus model unit.") },
      { status: 400 }
    );
  }
}
