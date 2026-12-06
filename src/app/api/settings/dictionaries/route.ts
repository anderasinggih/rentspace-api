import { asc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  financialCategories,
  orderStatuses,
  paymentMethods,
} from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { assertNonEmpty } from "@/lib/validation";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json(
      { error: "Sesi admin tidak valid." },
      { status: 401 }
    );
  }

  const [statuses, methods, categories] = await Promise.all([
    db.select().from(orderStatuses).orderBy(asc(orderStatuses.sortOrder)),
    db.select().from(paymentMethods).orderBy(asc(paymentMethods.sortOrder)),
    db.select().from(financialCategories).orderBy(asc(financialCategories.id)),
  ]);

  return NextResponse.json({ statuses, methods, categories });
}

export async function POST(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json(
      { error: "Sesi admin tidak valid." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const kind = assertNonEmpty(body.kind, "Jenis master");
    const code = assertNonEmpty(body.code, "Kode").toLowerCase();

    if (!/^[a-z0-9_-]{2,40}$/.test(code)) {
      return NextResponse.json(
        { error: "Kode hanya boleh huruf kecil, angka, garis bawah, atau strip." },
        { status: 400 }
      );
    }

    if (kind === "order_status") {
      const label = assertNonEmpty(body.label, "Label status");
      const sortOrder = Number(body.sortOrder);
      if (!Number.isInteger(sortOrder) || sortOrder < 0) {
        return NextResponse.json(
          { error: "Urutan status harus berupa bilangan bulat >= 0." },
          { status: 400 }
        );
      }
      await db.insert(orderStatuses).values({
        code,
        label,
        sortOrder,
        isFinal: Boolean(body.isFinal),
        blocksSchedule: body.blocksSchedule !== false,
        createdAt: new Date(),
      });
    } else if (kind === "payment_method") {
      const name = assertNonEmpty(body.name, "Nama metode pembayaran");
      const accountInfo = assertNonEmpty(body.accountInfo, "Detail rekening/instruksi");
      const sortOrder = Number(body.sortOrder);
      if (!Number.isInteger(sortOrder) || sortOrder < 0) {
        return NextResponse.json(
          { error: "Urutan metode harus berupa bilangan bulat >= 0." },
          { status: 400 }
        );
      }
      await db.insert(paymentMethods).values({
        code,
        name,
        accountInfo,
        isActive: body.isActive !== false,
        sortOrder,
      });
    } else if (kind === "financial_category") {
      const name = assertNonEmpty(body.name, "Nama kategori keuangan");
      const direction = assertNonEmpty(body.direction, "Arah arus kas");
      if (direction !== "income" && direction !== "expense") {
        return NextResponse.json(
          { error: "Arah arus kas harus 'income' atau 'expense'." },
          { status: 400 }
        );
      }
      await db.insert(financialCategories).values({
        code,
        name,
        direction,
        isSystem: false,
        isActive: body.isActive !== false,
      });
    } else {
      return NextResponse.json(
        { error: "Jenis master tidak dikenali." },
        { status: 400 }
      );
    }

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal menambah master data.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json(
      { error: "Sesi admin tidak valid." },
      { status: 401 }
    );
  }

  try {
    const kind = request.nextUrl.searchParams.get("kind");
    const idRaw = request.nextUrl.searchParams.get("id");
    const id = Number.parseInt(String(idRaw), 10);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "ID tidak valid." }, { status: 400 });
    }

    if (kind === "order_status") {
      await db.delete(orderStatuses).where(eq(orderStatuses.id, id));
    } else if (kind === "payment_method") {
      await db.delete(paymentMethods).where(eq(paymentMethods.id, id));
    } else if (kind === "financial_category") {
      await db.delete(financialCategories).where(eq(financialCategories.id, id));
    } else {
      return NextResponse.json(
        { error: "Jenis master tidak dikenali." },
        { status: 400 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal menghapus data master.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
