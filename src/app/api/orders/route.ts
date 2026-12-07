import { NextRequest, NextResponse } from "next/server";
import { getMysqlErrorMessage, requireApiPermission } from "@/lib/api-auth";
import { getOrderInvoiceHref } from "@/lib/route-slugs";
import { assertNonEmpty, assertPositiveInt } from "@/lib/validation";
import { recordActivity } from "@/services/activity.service";
import {
  createOrder,
  listOrdersWithRelations,
  updateOrder,
} from "@/services/order.service";

function parseDate(value: unknown, label: string): Date {
  const raw = assertNonEmpty(value, label);
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`${label} tidak valid.`);
  }
  return date;
}

function parseUnitIds(value: unknown): number[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error("Minimal 1 unit wajib dipilih.");
  }
  return value.map((id) => assertPositiveInt(id, "Unit"));
}

function parseNonNegativeInt(value: unknown, label: string): number {
  if (value === undefined || value === null || String(value).trim() === "") {
    return 0;
  }
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`${label} harus berupa bilangan bulat >= 0.`);
  }
  return parsed;
}

export async function GET() {
  const { errorResponse } = await requireApiPermission("orders.view");
  if (errorResponse) {
    return errorResponse;
  }

  const data = await listOrdersWithRelations();
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const { session, errorResponse } = await requireApiPermission("orders.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const customerId = assertPositiveInt(body.customerId, "Penyewa");
    const branchId = assertPositiveInt(body.branchId, "Cabang");
    const unitIds = parseUnitIds(body.unitIds);
    const startAt = parseDate(body.startAt, "Waktu mulai");
    const endAt = parseDate(body.endAt, "Waktu selesai");
    const extraFeeAmount = parseNonNegativeInt(
      body.extraFeeAmount,
      "Biaya tambahan"
    );
    const promoCode =
      typeof body.promoCode === "string" && body.promoCode.trim().length > 0
        ? body.promoCode.trim()
        : null;
    const notes =
      typeof body.notes === "string" && body.notes.trim().length > 0
        ? body.notes.trim()
        : null;
    const rentalPurposeCode =
      typeof body.rentalPurposeCode === "string" &&
      body.rentalPurposeCode.trim().length > 0
        ? body.rentalPurposeCode.trim()
        : null;
    const rentalPurposeDetail =
      typeof body.rentalPurposeDetail === "string" &&
      body.rentalPurposeDetail.trim().length > 0
        ? body.rentalPurposeDetail.trim()
        : null;

    const created = await createOrder({
      customerId,
      branchId,
      unitIds,
      startAt,
      endAt,
      source: "admin",
      promoCode,
      rentalPurposeCode,
      rentalPurposeDetail,
      extraFeeAmount,
      notes,
      actorType: "admin",
      actorName: session.displayName,
    });

    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "orders",
      action: "order.created",
      entityType: "order",
      entityId: created.bookingCode,
      entityLabel: created.bookingCode,
      entityHref: getOrderInvoiceHref(created.bookingCode),
      summary: `Membuat transaksi baru ${created.bookingCode} (${unitIds.length} unit)`,
      changes: rentalPurposeCode
        ? [
            {
              field: "rentalPurposeCode",
              label: "Tujuan Sewa",
              before: "-",
              after: rentalPurposeCode,
            },
          ]
        : [],
    });

    return NextResponse.json({ ok: true, ...created }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal membuat transaksi.") },
      { status: 400 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const { session, errorResponse } = await requireApiPermission("orders.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const orderId = assertPositiveInt(body.id, "ID transaksi");
    const customerId = assertPositiveInt(body.customerId, "Penyewa");
    const branchId = assertPositiveInt(body.branchId, "Cabang");
    const unitIds = parseUnitIds(body.unitIds);
    const startAt = parseDate(body.startAt, "Waktu mulai");
    const endAt = parseDate(body.endAt, "Waktu selesai");
    const extraFeeAmount = parseNonNegativeInt(
      body.extraFeeAmount,
      "Biaya tambahan"
    );
    const penaltyAmount = parseNonNegativeInt(body.penaltyAmount, "Denda");
    const promoAction = (body.promoAction ?? "keep") as
      | "keep"
      | "apply"
      | "remove";

    if (!["keep", "apply", "remove"].includes(promoAction)) {
      return NextResponse.json(
        { error: "Aksi promo tidak valid." },
        { status: 400 }
      );
    }

    const promoCode =
      typeof body.promoCode === "string" && body.promoCode.trim().length > 0
        ? body.promoCode.trim()
        : null;
    const notes =
      typeof body.notes === "string" && body.notes.trim().length > 0
        ? body.notes.trim()
        : null;
    const rentalPurposeCode =
      body.rentalPurposeCode !== undefined
        ? typeof body.rentalPurposeCode === "string" &&
          body.rentalPurposeCode.trim().length > 0
          ? body.rentalPurposeCode.trim()
          : null
        : undefined;
    const rentalPurposeDetail =
      body.rentalPurposeDetail !== undefined
        ? typeof body.rentalPurposeDetail === "string" &&
          body.rentalPurposeDetail.trim().length > 0
          ? body.rentalPurposeDetail.trim()
          : null
        : undefined;

    await updateOrder({
      orderId,
      customerId,
      branchId,
      unitIds,
      startAt,
      endAt,
      promoAction,
      promoCode,
      rentalPurposeCode,
      rentalPurposeDetail,
      extraFeeAmount,
      penaltyAmount,
      notes,
      actorName: session.displayName,
    });

    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "orders",
      action: "order.updated",
      entityType: "order",
      entityId: String(orderId),
      entityLabel: `Order #${orderId}`,
      entityHref: `/orders/${orderId}/invoice`,
      summary: `Mengubah detail transaksi #${orderId}`,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal mengedit transaksi.") },
      { status: 400 }
    );
  }
}
