import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { customers, waConversations } from "@/db/schema";
import { computeFieldChanges } from "@/lib/activity";
import { getMysqlErrorMessage, requireApiPermission } from "@/lib/api-auth";
import {
  getCustomersOverviewData,
  summarizeCustomersOverview,
} from "@/lib/crm";
import { getCustomerProfileHref } from "@/lib/route-slugs";
import {
  assertNonEmpty,
  assertPhone08,
  assertPositiveInt,
  assertValidEmail,
} from "@/lib/validation";
import { recordActivity } from "@/services/activity.service";
import {
  assertValidCrmStatusCode,
  getDefaultCrmStatusCode,
} from "@/services/crm-config.service";

function parseOptionalText(value: unknown): string | null {
  if (typeof value !== "string" || value.trim().length === 0) {
    return null;
  }
  return value.trim();
}

export async function GET() {
  const { errorResponse } = await requireApiPermission("customers.view");
  if (errorResponse) {
    return errorResponse;
  }
  const items = await getCustomersOverviewData();
  const summary = summarizeCustomersOverview(items);
  return NextResponse.json({ items, summary });
}

export async function POST(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("customers.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const fullNameKtp = assertNonEmpty(
      body.fullNameKtp,
      "Nama lengkap sesuai KTP"
    );
    const address = assertNonEmpty(body.address, "Alamat lengkap");
    const email = assertValidEmail(body.email, "Email");
    const phone = assertPhone08(body.phone, "Nomor telepon");
    const status =
      typeof body.status === "string" && body.status.trim().length > 0
        ? await assertValidCrmStatusCode(body.status)
        : await getDefaultCrmStatusCode();

    const now = new Date();
    const [inserted] = await db
      .insert(customers)
      .values({
        fullNameKtp,
        address,
        email,
        phone,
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

    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "customers",
      action: "customer.created",
      entityType: "customer",
      entityId: phone,
      entityLabel: fullNameKtp,
      entityHref: getCustomerProfileHref(phone),
      summary: `Menambahkan penyewa baru ${fullNameKtp} (${phone})`,
    });

    return NextResponse.json({ ok: true, id: inserted.id }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menambah data penyewa.") },
      { status: 400 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("customers.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const id = assertPositiveInt(body.id, "ID penyewa");
    const [previous] = await db
      .select()
      .from(customers)
      .where(eq(customers.id, id))
      .limit(1);
    const fullNameKtp = assertNonEmpty(
      body.fullNameKtp,
      "Nama lengkap sesuai KTP"
    );
    const address = assertNonEmpty(body.address, "Alamat lengkap");
    const email = assertValidEmail(body.email, "Email");
    const phone = assertPhone08(body.phone, "Nomor telepon");
    const status = await assertValidCrmStatusCode(body.status);
    const notes = parseOptionalText(body.notes);

    await db
      .update(customers)
      .set({
        fullNameKtp,
        address,
        email,
        phone,
        notes,
        status,
        updatedAt: new Date(),
      })
      .where(eq(customers.id, id));

    const changes = previous
      ? computeFieldChanges(
          {
            fullNameKtp: previous.fullNameKtp,
            phone: previous.phone,
            email: previous.email,
            address: previous.address,
            status: previous.status,
            notes: previous.notes,
          },
          { fullNameKtp, phone, email, address, status, notes },
          {
            fullNameKtp: "Nama KTP",
            phone: "Nomor HP",
            email: "Email",
            address: "Alamat",
            status: "Status CRM",
            notes: "Catatan",
          }
        )
      : [];

    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "customers",
      action: "customer.updated",
      entityType: "customer",
      entityId: phone,
      entityLabel: fullNameKtp,
      entityHref: getCustomerProfileHref(phone),
      summary: `Memperbarui data penyewa ${fullNameKtp} (${phone})`,
      changes,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal memperbarui data penyewa.") },
      { status: 400 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { session, errorResponse } =
    await requireApiPermission("customers.write");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const id = assertPositiveInt(
      request.nextUrl.searchParams.get("id"),
      "ID penyewa"
    );
    const [previous] = await db
      .select({
        fullNameKtp: customers.fullNameKtp,
        phone: customers.phone,
      })
      .from(customers)
      .where(eq(customers.id, id))
      .limit(1);
    await db.delete(customers).where(eq(customers.id, id));
    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      module: "customers",
      action: "customer.deleted",
      entityType: "customer",
      entityId: previous?.phone ?? String(id),
      entityLabel: previous?.fullNameKtp ?? `Penyewa #${id}`,
      summary: `Menghapus data penyewa ${previous?.fullNameKtp ?? `#${id}`}`,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menghapus data penyewa.") },
      { status: 400 }
    );
  }
}
