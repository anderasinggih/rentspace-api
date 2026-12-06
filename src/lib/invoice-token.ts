import crypto from "node:crypto";

function resolveSigningSecret(explicitSecret?: string): string {
  const secret = (explicitSecret ?? process.env.SESSION_SECRET ?? "").trim();
  if (!secret) {
    throw new Error("SESSION_SECRET wajib dikonfigurasi untuk token invoice.");
  }
  return secret;
}

export function createInvoiceShareToken(
  bookingCode: string,
  explicitSecret?: string
): string {
  const normalizedCode = bookingCode.trim().toUpperCase();
  if (!normalizedCode) {
    throw new Error("Kode booking wajib diisi untuk membuat token invoice.");
  }
  const secret = resolveSigningSecret(explicitSecret);
  return crypto
    .createHmac("sha256", secret)
    .update(`rentalplus-invoice:${normalizedCode}`)
    .digest("hex")
    .slice(0, 20);
}

export function verifyInvoiceShareToken(
  bookingCode: string,
  token: string,
  explicitSecret?: string
): boolean {
  const cleanedToken = token.trim();
  if (!cleanedToken) {
    return false;
  }
  const expected = createInvoiceShareToken(bookingCode, explicitSecret);
  const a = Buffer.from(cleanedToken);
  const b = Buffer.from(expected);
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

export function buildPublicInvoicePath(
  bookingCode: string,
  token: string
): string {
  return `/invoice/${encodeURIComponent(bookingCode.trim().toUpperCase())}?t=${encodeURIComponent(token.trim())}`;
}
