import { asc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { paymentMethods } from "@/db/schema";
import { getMysqlErrorMessage, requireApiPermission } from "@/lib/api-auth";
import { assertNonEmpty, assertPositiveInt } from "@/lib/validation";

export async function GET() {
  const { errorResponse } = await requireApiPermission("settings.view");
  if (errorResponse) {
    return errorResponse;
  }

  const methods = await db
    .select()
    .from(paymentMethods)
    .orderBy(asc(paymentMethods.sortOrder));

  return NextResponse.json({ methods });
}

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("settings.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const name = assertNonEmpty(body.name, "Nama metode pembayaran");
    const accountInfo = assertNonEmpty(body.accountInfo, "Informasi rekening/instruksi");
    const code = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    if (!code) {
      return NextResponse.json(
        { error: "Nama metode tidak valid." },
        { status: 400 }
      );
    }

    const existing = await db.select().from(paymentMethods);
    await db.insert(paymentMethods).values({
      code,
      name,
      accountInfo,
      isActive: body.isActive !== false,
      sortOrder: existing.length + 1,
    });

    const methods = await db
      .select()
      .from(paymentMethods)
      .orderBy(asc(paymentMethods.sortOrder));

    return NextResponse.json({ ok: true, methods }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menambah metode pembayaran.") },
      { status: 400 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const { errorResponse } = await requireApiPermission("settings.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const id = assertPositiveInt(body.id, "ID metode pembayaran");
    const name = assertNonEmpty(body.name, "Nama metode");
    const accountInfo = assertNonEmpty(
      body.accountInfo,
      "Informasi rekening/instruksi"
    );

    await db
      .update(paymentMethods)
      .set({
        name,
        accountInfo,
        isActive: Boolean(body.isActive),
      })
      .where(eq(paymentMethods.id, id));

    const methods = await db
      .select()
      .from(paymentMethods)
      .orderBy(asc(paymentMethods.sortOrder));

    return NextResponse.json({ ok: true, methods });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal memperbarui metode pembayaran.") },
      { status: 400 }
    );
  }
}
