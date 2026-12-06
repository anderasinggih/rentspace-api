const PHONE_08_REGEX = /^08[0-9]{8,13}$/;

export function normalizePhoneTo08(raw: string): string | null {
  const withoutDomain = raw.split("@")[0]?.split(":")[0] ?? "";
  const digits = withoutDomain.replace(/[^0-9]/g, "");

  let normalized = digits;
  if (digits.startsWith("628")) {
    normalized = `0${digits.slice(2)}`;
  } else if (digits.startsWith("8") && digits.length >= 9 && digits.length <= 14) {
    normalized = `0${digits}`;
  }

  return PHONE_08_REGEX.test(normalized) ? normalized : null;
}

export function phone08ToWaJid(phoneOrJid: string): string {
  const trimmed = phoneOrJid.trim();
  if (trimmed.includes("@")) {
    return trimmed;
  }

  const normalized = normalizePhoneTo08(trimmed);
  if (!normalized) {
    throw new Error(
      `Nomor WhatsApp "${phoneOrJid}" tidak valid (wajib format 08... atau 628...).`
    );
  }
  return `62${normalized.slice(1)}@s.whatsapp.net`;
}

export function renderReminderTemplate(
  template: string,
  variables: {
    nama: string;
    unit: string;
    kode: string;
    selesai: string;
    cabang: string;
  }
): string {
  return template
    .replace(/\{nama\}/gi, variables.nama)
    .replace(/\{unit\}/gi, variables.unit)
    .replace(/\{kode\}/gi, variables.kode)
    .replace(/\{selesai\}/gi, variables.selesai)
    .replace(/\{cabang\}/gi, variables.cabang);
}

const ADMIN_HANDOFF_KEYWORDS = new Set([
  "admin",
  "cs",
  "hubungi admin",
  "minta admin",
  "bicara admin",
  "chat admin",
  "bantuan admin",
]);

export function isAdminHandoffRequest(messageText: string): boolean {
  const cleaned = messageText.trim().toLowerCase().replace(/[!?.]+$/g, "");
  return ADMIN_HANDOFF_KEYWORDS.has(cleaned);
}
