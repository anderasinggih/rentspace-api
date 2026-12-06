const PHONE_REGEX = /^08[0-9]{8,13}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function assertNonEmpty(value: unknown, fieldLabel: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${fieldLabel} wajib diisi.`);
  }
  return value.trim();
}

export function assertPhone08(value: unknown, fieldLabel = "Nomor telepon"): string {
  const cleaned = assertNonEmpty(value, fieldLabel).replace(/[\s-]/g, "");
  if (!PHONE_REGEX.test(cleaned)) {
    throw new Error(
      `${fieldLabel} wajib diawali 08 dan terdiri dari 10 sampai 15 digit angka.`
    );
  }
  return cleaned;
}

export function assertValidEmail(value: unknown, fieldLabel = "Email"): string {
  const cleaned = assertNonEmpty(value, fieldLabel).toLowerCase();
  if (!EMAIL_REGEX.test(cleaned)) {
    throw new Error(`${fieldLabel} tidak valid.`);
  }
  return cleaned;
}

export function assertPositiveInt(value: unknown, fieldLabel: string): number {
  const parsed =
    typeof value === "number" ? value : Number.parseInt(String(value), 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${fieldLabel} harus berupa bilangan bulat lebih dari 0.`);
  }
  return parsed;
}
