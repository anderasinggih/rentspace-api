import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { branchLocations, branches } from "@/db/schema";
import { getMysqlErrorMessage, requireApiPermission } from "@/lib/api-auth";
import { assertNonEmpty, assertPhone08, assertPositiveInt } from "@/lib/validation";

function parseCoordinate(value: unknown, label: string): string | null {
  if (value === undefined || value === null || String(value).trim() === "") {
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num)) {
    throw new Error(`${label} harus berupa angka desimal yang valid.`);
  }
  return num.toFixed(7);
}

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("units.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const code = assertNonEmpty(body.code, "Kode cabang").toUpperCase();
    const name = assertNonEmpty(body.name, "Nama cabang");
    const phone = assertPhone08(body.phone, "Nomor telepon cabang");
    const address = assertNonEmpty(body.address, "Alamat cabang");
    const city = assertNonEmpty(body.city, "Kota");
    const mapsUrl = assertNonEmpty(body.mapsUrl, "Link Google Maps");
    const operatingHours = assertNonEmpty(body.operatingHours, "Jam operasional");
    const pickupNotes = assertNonEmpty(body.pickupNotes, "Catatan pengambilan");
    const latitude = parseCoordinate(body.latitude, "Latitude");
    const longitude = parseCoordinate(body.longitude, "Longitude");
    const now = new Date();

    const branchId = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(branches)
        .values({
          code,
          name,
          phone,
          isActive: body.isActive !== false,
          createdAt: now,
          updatedAt: now,
        })
        .$returningId();

      await tx.insert(branchLocations).values({
        branchId: inserted.id,
        address,
        city,
        mapsUrl,
        latitude,
        longitude,
        operatingHoursJson: JSON.stringify({ jadwal: operatingHours }),
        pickupNotes,
        updatedAt: now,
      });

      return inserted.id;
    });

    return NextResponse.json({ ok: true, id: branchId }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menambah cabang.") },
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
    const id = assertPositiveInt(body.id, "ID cabang");
    const code = assertNonEmpty(body.code, "Kode cabang").toUpperCase();
    const name = assertNonEmpty(body.name, "Nama cabang");
    const phone = assertPhone08(body.phone, "Nomor telepon cabang");
    const address = assertNonEmpty(body.address, "Alamat cabang");
    const city = assertNonEmpty(body.city, "Kota");
    const mapsUrl = assertNonEmpty(body.mapsUrl, "Link Google Maps");
    const operatingHours = assertNonEmpty(body.operatingHours, "Jam operasional");
    const pickupNotes = assertNonEmpty(body.pickupNotes, "Catatan pengambilan");
    const latitude = parseCoordinate(body.latitude, "Latitude");
    const longitude = parseCoordinate(body.longitude, "Longitude");
    const now = new Date();

    await db.transaction(async (tx) => {
      await tx
        .update(branches)
        .set({
          code,
          name,
          phone,
          isActive: Boolean(body.isActive),
          updatedAt: now,
        })
        .where(eq(branches.id, id));

      const [existingLoc] = await tx
        .select({ id: branchLocations.id })
        .from(branchLocations)
        .where(eq(branchLocations.branchId, id))
        .limit(1);

      if (existingLoc) {
        await tx
          .update(branchLocations)
          .set({
            address,
            city,
            mapsUrl,
            latitude,
            longitude,
            operatingHoursJson: JSON.stringify({ jadwal: operatingHours }),
            pickupNotes,
            updatedAt: now,
          })
          .where(eq(branchLocations.id, existingLoc.id));
      } else {
        await tx.insert(branchLocations).values({
          branchId: id,
          address,
          city,
          mapsUrl,
          latitude,
          longitude,
          operatingHoursJson: JSON.stringify({ jadwal: operatingHours }),
          pickupNotes,
          updatedAt: now,
        });
      }
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal memperbarui cabang.") },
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
    const id = assertPositiveInt(request.nextUrl.searchParams.get("id"), "ID cabang");
    await db.delete(branches).where(eq(branches.id, id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menghapus cabang.") },
      { status: 400 }
    );
  }
}
