import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { unitMaintenances } from "@/db/schema";
import { getMysqlErrorMessage, requireApiPermission } from "@/lib/api-auth";
import { assertNonEmpty, assertPositiveInt } from "@/lib/validation";

function parseDateTime(value: unknown, label: string): Date {
  const raw = assertNonEmpty(value, label);
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`${label} tidak valid.`);
  }
  return date;
}

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("units.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const unitId = assertPositiveInt(body.unitId, "Unit");
    const title = assertNonEmpty(body.title, "Judul maintenance");
    const startAt = parseDateTime(body.startAt, "Waktu mulai");
    const endAt = parseDateTime(body.endAt, "Waktu selesai");

    if (endAt <= startAt) {
      return NextResponse.json(
        { error: "Waktu selesai harus setelah waktu mulai." },
        { status: 400 }
      );
    }

    const notes =
      typeof body.notes === "string" && body.notes.trim().length > 0
        ? body.notes.trim()
        : null;

    const [inserted] = await db
      .insert(unitMaintenances)
      .values({
        unitId,
        title,
        notes,
        startAt,
        endAt,
        isResolved: false,
        createdAt: new Date(),
      })
      .$returningId();

    return NextResponse.json({ ok: true, id: inserted.id }, { status: 201 });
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
    const id = assertPositiveInt(body.id, "ID maintenance");
    await db
      .update(unitMaintenances)
      .set({ isResolved: Boolean(body.isResolved) })
      .where(eq(unitMaintenances.id, id));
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
    const id = assertPositiveInt(
      request.nextUrl.searchParams.get("id"),
      "ID maintenance"
    );
    await db.delete(unitMaintenances).where(eq(unitMaintenances.id, id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menghapus maintenance.") },
      { status: 400 }
    );
  }
}
