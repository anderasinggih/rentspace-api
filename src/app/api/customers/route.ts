import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { customers, waConversations } from "@/db/schema";
import { getMysqlErrorMessage, requireApiAdmin } from "@/lib/api-auth";
import { getCustomersOverviewData } from "@/lib/crm";
import {
  assertNonEmpty,
  assertPhone08,
  assertPositiveInt,
  assertValidEmail,
} from "@/lib/validation";

const VALID_STATUSES = new Set(["active", "vip", "blacklisted"]);

function parseOptionalText(value: unknown): string | null {
  if (typeof value !== "string" || value.trim().length === 0) {
    return null;
  }
  return value.trim();
}

export async function GET() {
  const { errorResponse } = await requireApiAdmin();
  if (errorResponse) {
    return errorResponse;
  }
  const items = await getCustomersOverviewData();
  return NextResponse.json({ items });
}

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireApiAdmin();
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const fullNameKtp = assertNonEmpty(body.fullNameKtp, "Nama lengkap sesuai KTP");
    const address = assertNonEmpty(body.address, "Alamat lengkap");
    const email = assertValidEmail(body.email, "Email");
    const phone = assertPhone08(body.phone, "Nomor telepon");
    const status = assertNonEmpty(body.status ?? "active", "Status penyewa") as
      | "active"
      | "vip"
      | "blacklisted";

    if (!VALID_STATUSES.has(status)) {
      return NextResponse.json(
        { error: "Status penyewa tidak valid." },
        { status: 400 }
      );
    }

    const now = new Date();
    const [inserted] = await db
      .insert(customers)
      .values({
        fullNameKtp,
        address,
        email,
        phone,
        nik: parseOptionalText(body.nik),
        notes: parseOptionalText(body.notes),
        status,
        createdAt: now,
        updatedAt: now,
      })
      .$returningId();

    if (body.conversationId) {
      const convId = assertPositiveInt(body.conversationId, "ID percakapan");
      await db
        .update(waConversations)
        .set({ customerId: inserted.id, updatedAt: now })
        .where(eq(waConversations.id, convId));
    }

    return NextResponse.json({ ok: true, id: inserted.id }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menambah data penyewa.") },
      { status: 400 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const { errorResponse } = await requireApiAdmin();
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const id = assertPositiveInt(body.id, "ID penyewa");
    const fullNameKtp = assertNonEmpty(body.fullNameKtp, "Nama lengkap sesuai KTP");
    const address = assertNonEmpty(body.address, "Alamat lengkap");
    const email = assertValidEmail(body.email, "Email");
    const phone = assertPhone08(body.phone, "Nomor telepon");
    const status = assertNonEmpty(body.status, "Status penyewa") as
      | "active"
      | "vip"
      | "blacklisted";

    if (!VALID_STATUSES.has(status)) {
      return NextResponse.json(
        { error: "Status penyewa tidak valid." },
        { status: 400 }
      );
    }

    await db
      .update(customers)
      .set({
        fullNameKtp,
        address,
        email,
        phone,
        nik: parseOptionalText(body.nik),
        notes: parseOptionalText(body.notes),
        status,
        updatedAt: new Date(),
      })
      .where(eq(customers.id, id));

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal memperbarui data penyewa.") },
      { status: 400 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { errorResponse } = await requireApiAdmin();
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const id = assertPositiveInt(request.nextUrl.searchParams.get("id"), "ID penyewa");
    await db.delete(customers).where(eq(customers.id, id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menghapus data penyewa.") },
      { status: 400 }
    );
  }
}
