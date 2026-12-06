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

export function formatTextForWhatsApp(rawText: string): string {
  return rawText
    .replace(/\r\n/g, "\n")
    .replace(/```[a-zA-Z0-9_-]*\n?([\s\S]*?)```/g, "$1")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_m, label: string, url: string) => {
      const cleanLabel = label.trim();
      const cleanUrl = url.trim();
      return cleanLabel === cleanUrl ? cleanUrl : `${cleanLabel}: ${cleanUrl}`;
    })
    .replace(/^#{1,6}\s+(.+)$/gm, "*$1*")
    .replace(/\*\*([^*\n]+)\*\*/g, "*$1*")
    .replace(/__([^_\n]+)__/g, "*$1*")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function detectQrisPaymentRequest(messageText: string): {
  requested: boolean;
  paymentMode: "dp" | "full";
} {
  const lower = messageText.trim().toLowerCase();
  const mentionsQris = /\bqris\w*|\bqr\s*code\b|\bbarcode\s*qris|\bkode\s*qr\b/i.test(
    lower
  );
  if (!mentionsQris) {
    return { requested: false, paymentMode: "full" };
  }
  const wantsDp = /\b(dp|uang\s*muka)\b/i.test(lower);
  return {
    requested: true,
    paymentMode: wantsDp ? "dp" : "full",
  };
}

const EXACT_PAYMENT_CLAIMS = new Set([
  "udah",
  "sudah",
  "sdh",
  "udh",
  "done",
  "beres",
  "masuk",
  "terkirim",
  "sent",
  "lunas",
]);

export function isPaymentClaimMessage(messageText: string): boolean {
  const cleaned = messageText
    .trim()
    .toLowerCase()
    .replace(/[!?.]+$/g, "")
    .replace(/\s+/g, " ");

  if (EXACT_PAYMENT_CLAIMS.has(cleaned)) {
    return true;
  }

  return /\b(udah|sudah|udh|sdh|barusan|baru|done)\s+(bayar|byr|tf|transfer|trf|scan|qris|dp|lunas|kirim\s*bukti|pembayaran)\b|\bbukti\s+(bayar|tf|transfer|pembayaran)\b/i.test(
    cleaned
  );
}

export function isInvoiceLinkRequest(messageText: string): boolean {
  const cleaned = messageText.trim().toLowerCase();
  return /\b(link\s*invoice|invoicenya|kirim\s*invoice|minta\s*invoice|cek\s*invoice|nota\s*online)\b/i.test(
    cleaned
  );
}

export function extractFirstName(fullName: string | null | undefined): string | null {
  const cleaned = (fullName ?? "").trim();
  if (!cleaned) {
    return null;
  }
  const firstWord = cleaned.split(/\s+/)[0]?.replace(/[^a-zA-ZÀ-ÿ'-]/g, "") ?? "";
  if (firstWord.length < 2) {
    return null;
  }
  return firstWord.charAt(0).toUpperCase() + firstWord.slice(1).toLowerCase();
}

export interface ParsedValidateCommand {
  isValidateCommand: boolean;
  bookingCode: string | null;
  amount: number | null;
  isDp: boolean;
  methodHint: string | null;
}

export function parseAdminValidateCommand(
  messageText: string
): ParsedValidateCommand {
  const trimmed = messageText.trim();
  if (!/^\/validate(?:\s|$)/i.test(trimmed)) {
    return {
      isValidateCommand: false,
      bookingCode: null,
      amount: null,
      isDp: false,
      methodHint: null,
    };
  }

  const tokens = trimmed.split(/\s+/).slice(1);
  let bookingCode: string | null = null;
  let amount: number | null = null;
  let isDp = false;
  let methodHint: string | null = null;

  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (lower === "dp") {
      isDp = true;
      continue;
    }
    if (/^[a-z]{2,6}-\d{8}-[a-z0-9]{4,}$/i.test(token)) {
      bookingCode = token.toUpperCase();
      continue;
    }
    const numeric = token.replace(/[.,]/g, "");
    if (/^\d+$/.test(numeric)) {
      const parsed = Number.parseInt(numeric, 10);
      if (Number.isInteger(parsed) && parsed > 0) {
        amount = parsed;
        continue;
      }
    }
    if (!methodHint) {
      methodHint = lower;
    }
  }

  return {
    isValidateCommand: true,
    bookingCode,
    amount,
    isDp,
    methodHint,
  };
}
