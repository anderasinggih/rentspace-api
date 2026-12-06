import { asc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { paymentMethods } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { assertNonEmpty, assertPositiveInt } from "@/lib/validation";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json(
      { error: "Sesi admin tidak valid." },
      { status: 401 }
    );
  }

  const methods = await db
    .select()
    .from(paymentMethods)
    .orderBy(asc(paymentMethods.sortOrder));

  return NextResponse.json({ methods });
}

export async function PATCH(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json(
      { error: "Sesi admin tidak valid." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const id = assertPositiveInt(body.id, "ID metode pembayaran");
    const name = assertNonEmpty(body.name, "Nama metode");
    const accountInfo = assertNonEmpty(body.accountInfo, "Informasi rekening/instruksi");
    const isActive = Boolean(body.isActive);

    await db
      .update(paymentMethods)
      .set({
        name,
        accountInfo,
        isActive,
      })
      .where(eq(paymentMethods.id, id));

    const methods = await db
      .select()
      .from(paymentMethods)
      .orderBy(asc(paymentMethods.sortOrder));

    return NextResponse.json({ ok: true, methods });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal memperbarui metode pembayaran.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
