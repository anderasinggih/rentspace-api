import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { units } from "@/db/schema";
import { getMysqlErrorMessage, requireApiPermission } from "@/lib/api-auth";
import { assertNonEmpty, assertPositiveInt } from "@/lib/validation";

const VALID_STATUSES = new Set(["available", "maintenance", "retired"]);

function parseOptionalText(value: unknown): string | null {
  if (typeof value !== "string" || value.trim().length === 0) {
    return null;
  }
  return value.trim();
}

function parseOptionalBatteryHealth(value: unknown): number | null {
  if (value === undefined || value === null || String(value).trim() === "") {
    return null;
  }
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) {
    throw new Error("Battery health harus antara 1 sampai 100.");
  }
  return parsed;
}

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("units.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const branchId = assertPositiveInt(body.branchId, "Cabang");
    const unitModelId = assertPositiveInt(body.unitModelId, "Model unit");
    const unitCode = assertNonEmpty(body.unitCode, "Kode unit").toUpperCase();
    const color = assertNonEmpty(body.color, "Warna unit");
    const operationalStatus = assertNonEmpty(
      body.operationalStatus,
      "Status operasional"
    ) as "available" | "maintenance" | "retired";

    if (!VALID_STATUSES.has(operationalStatus)) {
      return NextResponse.json(
        { error: "Status operasional tidak valid." },
        { status: 400 }
      );
    }

    const now = new Date();
    const [inserted] = await db
      .insert(units)
      .values({
        branchId,
        unitModelId,
        unitCode,
        imei: parseOptionalText(body.imei),
        serialNumber: parseOptionalText(body.serialNumber),
        color,
        batteryHealth: parseOptionalBatteryHealth(body.batteryHealth),
        conditionNotes: parseOptionalText(body.conditionNotes),
        operationalStatus,
        createdAt: now,
        updatedAt: now,
      })
      .$returningId();

    return NextResponse.json({ ok: true, id: inserted.id }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menambah unit.") },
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
    const id = assertPositiveInt(body.id, "ID unit");
    const branchId = assertPositiveInt(body.branchId, "Cabang");
    const unitModelId = assertPositiveInt(body.unitModelId, "Model unit");
    const unitCode = assertNonEmpty(body.unitCode, "Kode unit").toUpperCase();
    const color = assertNonEmpty(body.color, "Warna unit");
    const operationalStatus = assertNonEmpty(
      body.operationalStatus,
      "Status operasional"
    ) as "available" | "maintenance" | "retired";

    if (!VALID_STATUSES.has(operationalStatus)) {
      return NextResponse.json(
        { error: "Status operasional tidak valid." },
        { status: 400 }
      );
    }

    await db
      .update(units)
      .set({
        branchId,
        unitModelId,
        unitCode,
        imei: parseOptionalText(body.imei),
        serialNumber: parseOptionalText(body.serialNumber),
        color,
        batteryHealth: parseOptionalBatteryHealth(body.batteryHealth),
        conditionNotes: parseOptionalText(body.conditionNotes),
        operationalStatus,
        updatedAt: new Date(),
      })
      .where(eq(units.id, id));

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal memperbarui unit.") },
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
    const id = assertPositiveInt(request.nextUrl.searchParams.get("id"), "ID unit");
    await db.delete(units).where(eq(units.id, id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menghapus unit.") },
      { status: 400 }
    );
  }
}
