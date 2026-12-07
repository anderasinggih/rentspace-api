import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { paymentMethods } from "@/db/schema";
import { assertNonEmpty, assertPositiveInt } from "@/lib/validation";

export async function listPaymentMethods() {
  return db
    .select()
    .from(paymentMethods)
    .orderBy(asc(paymentMethods.sortOrder));
}

export async function createPaymentMethod(body: Record<string, unknown>) {
  const name = assertNonEmpty(body.name, "Nama metode pembayaran");
  const accountInfo = assertNonEmpty(
    body.accountInfo,
    "Informasi rekening/instruksi"
  );
  const code = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  if (!code) {
    throw new Error("Nama metode tidak valid.");
  }

  const existing = await db.select({ id: paymentMethods.id }).from(paymentMethods);
  await db.insert(paymentMethods).values({
    code,
    name,
    accountInfo,
    isActive: body.isActive !== false,
    sortOrder: existing.length + 1,
  });

  return listPaymentMethods();
}

export async function updatePaymentMethod(body: Record<string, unknown>) {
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

  return listPaymentMethods();
}
