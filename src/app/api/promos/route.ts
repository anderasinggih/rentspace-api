import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { promoScopes, promoUsages, promos } from "@/db/schema";
import { getMysqlErrorMessage, requireApiPermission } from "@/lib/api-auth";
import { getPromosOverviewData } from "@/lib/crm";
import { assertNonEmpty, assertPositiveInt } from "@/lib/validation";
import { recordActivity } from "@/services/activity.service";

function parseNonNegativeInt(value: unknown, label: string): number {
  const parsed = Number.parseInt(String(value ?? "0"), 10);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`${label} harus berupa bilangan bulat >= 0.`);
  }
  return parsed;
}

function parseOptionalPositiveInt(value: unknown, label: string): number | null {
  if (value === undefined || value === null || String(value).trim() === "") {
    return null;
  }
  return assertPositiveInt(value, label);
}

function parseDateTime(value: unknown, label: string): Date {
  const raw = assertNonEmpty(value, label);
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`${label} tidak valid.`);
  }
  return date;
}

function parseScopes(raw: unknown): Array<{
  branchId: number | null;
  unitModelId: number | null;
}> {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw
    .map((item) => {
      const record = item as Record<string, unknown>;
      return {
        branchId: parseOptionalPositiveInt(record.branchId, "Cabang promo"),
        unitModelId: parseOptionalPositiveInt(record.unitModelId, "Model promo"),
      };
    })
    .filter((scope) => scope.branchId !== null || scope.unitModelId !== null);
}

export async function GET() {
  const { errorResponse } = await requireApiPermission("promos.view");
  if (errorResponse) {
    return errorResponse;
  }
  const data = await getPromosOverviewData();
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const { session, errorResponse } = await requireApiPermission("promos.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const code = assertNonEmpty(body.code, "Kode promo")
      .toUpperCase()
      .replace(/\s+/g, "");
    const name = assertNonEmpty(body.name, "Nama promo");
    const discountType = assertNonEmpty(body.discountType, "Tipe diskon") as
      | "percent"
      | "fixed";
    if (discountType !== "percent" && discountType !== "fixed") {
      return NextResponse.json(
        { error: "Tipe diskon harus 'percent' atau 'fixed'." },
        { status: 400 }
      );
    }
    const discountValue = assertPositiveInt(body.discountValue, "Nilai diskon");
    if (discountType === "percent" && discountValue > 100) {
      return NextResponse.json(
        { error: "Diskon persentase maksimal 100%." },
        { status: 400 }
      );
    }

    const minOrderAmount = parseNonNegativeInt(
      body.minOrderAmount,
      "Minimal transaksi"
    );
    const minDurationHours = parseNonNegativeInt(
      body.minDurationHours,
      "Minimal durasi"
    );
    const maxDiscountAmount = parseOptionalPositiveInt(
      body.maxDiscountAmount,
      "Maksimal potongan"
    );
    const usageLimit = parseOptionalPositiveInt(body.usageLimit, "Batas kuota");
    const startsAt = parseDateTime(body.startsAt, "Tanggal mulai");
    const endsAt = parseDateTime(body.endsAt, "Tanggal berakhir");

    if (endsAt <= startsAt) {
      return NextResponse.json(
        { error: "Tanggal berakhir promo harus setelah tanggal mulai." },
        { status: 400 }
      );
    }

    const scopes = parseScopes(body.scopes);
    const now = new Date();

    const promoId = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(promos)
        .values({
          code,
          name,
          discountType,
          discountValue,
          minOrderAmount,
          minDurationHours,
          maxDiscountAmount,
          usageLimit,
          usageCount: 0,
          startsAt,
          endsAt,
          isActive: body.isActive !== false,
          createdAt: now,
          updatedAt: now,
        })
        .$returningId();

      if (scopes.length > 0) {
        await tx.insert(promoScopes).values(
          scopes.map((scope) => ({
            promoId: inserted.id,
            branchId: scope.branchId,
            unitModelId: scope.unitModelId,
          }))
        );
      }

      return inserted.id;
    });

    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "promos",
      action: "promo.created",
      entityType: "promo",
      entityId: code,
      entityLabel: `${code} — ${name}`,
      entityHref: "/promos",
      summary: `Membuat promo baru ${code} (${name})`,
    });

    return NextResponse.json({ ok: true, id: promoId }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menambah promo.") },
      { status: 400 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const { session, errorResponse } = await requireApiPermission("promos.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const id = assertPositiveInt(body.id, "ID promo");
    const code = assertNonEmpty(body.code, "Kode promo")
      .toUpperCase()
      .replace(/\s+/g, "");
    const name = assertNonEmpty(body.name, "Nama promo");
    const discountType = assertNonEmpty(body.discountType, "Tipe diskon") as
      | "percent"
      | "fixed";
    if (discountType !== "percent" && discountType !== "fixed") {
      return NextResponse.json(
        { error: "Tipe diskon harus 'percent' atau 'fixed'." },
        { status: 400 }
      );
    }
    const discountValue = assertPositiveInt(body.discountValue, "Nilai diskon");
    if (discountType === "percent" && discountValue > 100) {
      return NextResponse.json(
        { error: "Diskon persentase maksimal 100%." },
        { status: 400 }
      );
    }

    const minOrderAmount = parseNonNegativeInt(
      body.minOrderAmount,
      "Minimal transaksi"
    );
    const minDurationHours = parseNonNegativeInt(
      body.minDurationHours,
      "Minimal durasi"
    );
    const maxDiscountAmount = parseOptionalPositiveInt(
      body.maxDiscountAmount,
      "Maksimal potongan"
    );
    const usageLimit = parseOptionalPositiveInt(body.usageLimit, "Batas kuota");
    const startsAt = parseDateTime(body.startsAt, "Tanggal mulai");
    const endsAt = parseDateTime(body.endsAt, "Tanggal berakhir");

    if (endsAt <= startsAt) {
      return NextResponse.json(
        { error: "Tanggal berakhir promo harus setelah tanggal mulai." },
        { status: 400 }
      );
    }

    const scopes = parseScopes(body.scopes);

    await db.transaction(async (tx) => {
      await tx
        .update(promos)
        .set({
          code,
          name,
          discountType,
          discountValue,
          minOrderAmount,
          minDurationHours,
          maxDiscountAmount,
          usageLimit,
          startsAt,
          endsAt,
          isActive: Boolean(body.isActive),
          updatedAt: new Date(),
        })
        .where(eq(promos.id, id));

      await tx.delete(promoScopes).where(eq(promoScopes.promoId, id));
      if (scopes.length > 0) {
        await tx.insert(promoScopes).values(
          scopes.map((scope) => ({
            promoId: id,
            branchId: scope.branchId,
            unitModelId: scope.unitModelId,
          }))
        );
      }
    });

    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "promos",
      action: "promo.updated",
      entityType: "promo",
      entityId: code,
      entityLabel: `${code} — ${name}`,
      entityHref: "/promos",
      summary: `Memperbarui promo ${code} (${name})`,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal memperbarui promo.") },
      { status: 400 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { session, errorResponse } = await requireApiPermission("promos.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const id = assertPositiveInt(request.nextUrl.searchParams.get("id"), "ID promo");
    const [used] = await db
      .select({ id: promoUsages.id })
      .from(promoUsages)
      .where(eq(promoUsages.promoId, id))
      .limit(1);

    if (used) {
      return NextResponse.json(
        {
          error:
            "Voucher sudah dipakai pada transaksi dan tidak boleh dihapus. Silakan nonaktifkan saja.",
        },
        { status: 400 }
      );
    }

    await db.delete(promos).where(eq(promos.id, id));
    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "promos",
      action: "promo.deleted",
      entityType: "promo",
      entityId: String(id),
      entityLabel: `Promo #${id}`,
      entityHref: "/promos",
      summary: `Menghapus promo #${id}`,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menghapus promo.") },
      { status: 400 }
    );
  }
}
