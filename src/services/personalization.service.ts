import "server-only";
import { and, asc, desc, eq, gte, lte } from "drizzle-orm";
import { db } from "@/db";
import {
  appSettings,
  crmLevels,
  customers,
  orders,
  promos,
  waConversations,
  waMessages,
} from "@/db/schema";
import { resolveCustomerLevel } from "@/lib/crm-level";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import {
  assertCommunicationStyle,
  computePrimaryPurposeCode,
  matchRentalPurposeCode,
  type CommunicationStyle,
} from "@/lib/rental-purpose";
import { assertPositiveInt } from "@/lib/validation";
import { extractFirstName } from "@/lib/whatsapp-format";
import {
  assertValidRentalPurposeCode,
  listRentalPurposes,
} from "./crm-config.service";
import { runGeminiPromptWithFailover } from "./gemini.service";

export interface CustomerPersonalizationView {
  primaryPurposeCode: string | null;
  primaryPurposeLabel: string | null;
  primaryPurposeTone: string | null;
  preferredCommunicationStyle: CommunicationStyle | null;
  preferredModelHint: string | null;
  personalizationSummary: string | null;
  marketingAngle: string | null;
  lastPersonalizedAt: string | null;
}

function cleanOptionalText(value: unknown, maxLen: number): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed.slice(0, maxLen) : null;
}

export async function updateCustomerPersonalization(
  rawCustomerId: unknown,
  input: {
    primaryPurposeCode?: unknown;
    preferredCommunicationStyle?: unknown;
    preferredModelHint?: unknown;
    personalizationSummary?: unknown;
    marketingAngle?: unknown;
  }
): Promise<CustomerPersonalizationView> {
  const customerId = assertPositiveInt(rawCustomerId, "ID penyewa");
  const [existing] = await db
    .select()
    .from(customers)
    .where(eq(customers.id, customerId))
    .limit(1);

  if (!existing) {
    throw new Error("Data penyewa tidak ditemukan.");
  }

  const now = new Date();
  const patch: Partial<typeof customers.$inferInsert> = {
    lastPersonalizedAt: now,
    updatedAt: now,
  };

  if (input.primaryPurposeCode !== undefined) {
    patch.primaryPurposeCode = await assertValidRentalPurposeCode(
      input.primaryPurposeCode
    );
  }
  if (input.preferredCommunicationStyle !== undefined) {
    patch.preferredCommunicationStyle = assertCommunicationStyle(
      input.preferredCommunicationStyle
    );
  }
  if (input.preferredModelHint !== undefined) {
    patch.preferredModelHint = cleanOptionalText(input.preferredModelHint, 140);
  }
  if (input.personalizationSummary !== undefined) {
    patch.personalizationSummary = cleanOptionalText(
      input.personalizationSummary,
      800
    );
  }
  if (input.marketingAngle !== undefined) {
    patch.marketingAngle = cleanOptionalText(input.marketingAngle, 800);
  }

  await db.update(customers).set(patch).where(eq(customers.id, customerId));

  const [[updated], purposeList] = await Promise.all([
    db.select().from(customers).where(eq(customers.id, customerId)).limit(1),
    listRentalPurposes(true),
  ]);

  const matchedPurpose = updated.primaryPurposeCode
    ? purposeList.find((p) => p.code === updated.primaryPurposeCode) ?? null
    : null;

  return {
    primaryPurposeCode: updated.primaryPurposeCode ?? null,
    primaryPurposeLabel: matchedPurpose?.label ?? null,
    primaryPurposeTone: matchedPurpose?.colorTone ?? null,
    preferredCommunicationStyle:
      (updated.preferredCommunicationStyle as CommunicationStyle | null) ??
      null,
    preferredModelHint: updated.preferredModelHint ?? null,
    personalizationSummary: updated.personalizationSummary ?? null,
    marketingAngle: updated.marketingAngle ?? null,
    lastPersonalizedAt: updated.lastPersonalizedAt
      ? updated.lastPersonalizedAt.toISOString()
      : null,
  };
}

export async function syncCustomerPrimaryPurpose(
  customerId: number
): Promise<string | null> {
  const orderRows = await db.query.orders.findMany({
    where: eq(orders.customerId, customerId),
    with: { status: true },
  });

  const bestCode = computePrimaryPurposeCode(
    orderRows.map((ord) => ({
      rentalPurposeCode: ord.rentalPurposeCode,
      createdAt: ord.createdAt,
      isCancelled: ord.status.code === "cancel",
    }))
  );

  if (!bestCode) {
    return null;
  }

  await db
    .update(customers)
    .set({
      primaryPurposeCode: bestCode,
      updatedAt: new Date(),
    })
    .where(eq(customers.id, customerId));

  return bestCode;
}

export async function analyzeCustomerPersonalizationWithAi(
  rawCustomerId: unknown
): Promise<CustomerPersonalizationView> {
  const customerId = assertPositiveInt(rawCustomerId, "ID penyewa");

  const [[customer], orderRows, purposes, [conv]] = await Promise.all([
    db.select().from(customers).where(eq(customers.id, customerId)).limit(1),
    db.query.orders.findMany({
      where: eq(orders.customerId, customerId),
      with: {
        status: true,
        branch: true,
        items: { with: { unit: { with: { unitModel: true } } } },
      },
      orderBy: [desc(orders.id)],
      limit: 20,
    }),
    listRentalPurposes(false),
    db
      .select({ id: waConversations.id, adminNotes: waConversations.adminNotes })
      .from(waConversations)
      .where(eq(waConversations.customerId, customerId))
      .limit(1),
  ]);

  if (!customer) {
    throw new Error("Data penyewa tidak ditemukan.");
  }

  const recentMessages = conv
    ? await db
        .select({
          senderType: waMessages.senderType,
          body: waMessages.body,
          createdAt: waMessages.createdAt,
        })
        .from(waMessages)
        .where(eq(waMessages.conversationId, conv.id))
        .orderBy(desc(waMessages.id))
        .limit(40)
    : [];

  const chatTranscript = [...recentMessages]
    .reverse()
    .map((m) => `[${m.senderType}] ${m.body.slice(0, 220)}`)
    .join("\n");

  const orderSummary =
    orderRows.length > 0
      ? orderRows
          .map((ord) => {
            const models = ord.items
              .map((i) => i.unit.unitModel.name)
              .join(", ");
            return `- ${ord.bookingCode} | ${ord.status.label} | ${models} | Cabang ${ord.branch.name} | Tujuan: ${ord.rentalPurposeCode ?? "belum dicatat"}${ord.rentalPurposeDetail ? ` (${ord.rentalPurposeDetail})` : ""} | Total ${formatRupiah(ord.totalAmount)} | ${formatDateTimeId(ord.startAt)}`;
          })
          .join("\n")
      : "- Belum ada transaksi.";

  const purposeCatalogText = purposes
    .map((p) => `- ${p.code}: ${p.label}${p.aiHint ? ` (${p.aiHint})` : ""}`)
    .join("\n");

  const systemInstruction = [
    "Kamu adalah analis CRM & pemasaran untuk bisnis rental HP.",
    "Tugasmu menyusun profil personalisasi individu yang akurat, objektif, dan ringkas dalam Bahasa Indonesia berdasarkan data transaksi & riwayat chat nyata.",
    "Jangan mengarang fakta yang tidak ada di data. Kembalikan HANYA JSON valid dengan struktur tepat:",
    '{"primaryPurposeCode": string | null, "preferredCommunicationStyle": "santai" | "ringkas" | "formal" | "detail" | null, "preferredModelHint": string | null, "personalizationSummary": string, "marketingAngle": string}',
  ].join("\n");

  const prompt = [
    `Nama Penyewa: ${customer.fullNameKtp}`,
    `Catatan CRM: ${customer.notes ?? "-"}`,
    `Catatan Chat Admin: ${conv?.adminNotes ?? "-"}`,
    "",
    "Daftar Kode Tujuan Sewa Valid (pilih salah satu code di bawah atau null):",
    purposeCatalogText,
    "",
    "Riwayat Transaksi:",
    orderSummary,
    "",
    "Riwayat Chat WhatsApp Terbaru:",
    chatTranscript || "- Belum ada riwayat chat.",
  ].join("\n");

  const { text } = await runGeminiPromptWithFailover({
    systemInstruction,
    prompt,
    responseMimeType: "application/json",
    conversationId: conv?.id ?? null,
  });

  const parsed = JSON.parse(text) as {
    primaryPurposeCode?: unknown;
    preferredCommunicationStyle?: unknown;
    preferredModelHint?: unknown;
    personalizationSummary?: unknown;
    marketingAngle?: unknown;
  };

  const matchedCode =
    typeof parsed.primaryPurposeCode === "string"
      ? matchRentalPurposeCode(parsed.primaryPurposeCode, purposes)
      : null;

  let validStyle: CommunicationStyle | null = null;
  if (typeof parsed.preferredCommunicationStyle === "string") {
    try {
      validStyle = assertCommunicationStyle(parsed.preferredCommunicationStyle);
    } catch {
      validStyle = null;
    }
  }

  return updateCustomerPersonalization(customerId, {
    primaryPurposeCode: matchedCode,
    preferredCommunicationStyle: validStyle,
    preferredModelHint: parsed.preferredModelHint ?? null,
    personalizationSummary: parsed.personalizationSummary ?? null,
    marketingAngle: parsed.marketingAngle ?? null,
  });
}

export async function generatePersonalizedMarketingDraft(
  rawCustomerId: unknown,
  rawGoal?: unknown
): Promise<{ draftText: string; modelName: string }> {
  const customerId = assertPositiveInt(rawCustomerId, "ID penyewa");
  const goal =
    typeof rawGoal === "string" && rawGoal.trim().length > 0
      ? rawGoal.trim().slice(0, 200)
      : "Sapaan hangat dan penawaran sewa ulang personal sesuai kebutuhan penyewa";

  const now = new Date();
  const [
    [customer],
    orderRows,
    purposes,
    activePromos,
    levelRows,
    [bizNameRow],
  ] = await Promise.all([
    db.select().from(customers).where(eq(customers.id, customerId)).limit(1),
    db.query.orders.findMany({
      where: eq(orders.customerId, customerId),
      with: {
        status: true,
        items: { with: { unit: { with: { unitModel: true } } } },
      },
      orderBy: [desc(orders.id)],
      limit: 5,
    }),
    listRentalPurposes(true),
    db
      .select()
      .from(promos)
      .where(
        and(
          eq(promos.isActive, true),
          lte(promos.startsAt, now),
          gte(promos.endsAt, now)
        )
      )
      .orderBy(asc(promos.code)),
    db.select().from(crmLevels).orderBy(asc(crmLevels.levelNumber)),
    db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.settingKey, "business_name"))
      .limit(1),
  ]);

  if (!customer) {
    throw new Error("Data penyewa tidak ditemukan.");
  }

  const totalSpent = orderRows.reduce(
    (sum, ord) => (ord.status.code !== "cancel" ? sum + ord.paidAmount : sum),
    0
  );
  const levelInfo = resolveCustomerLevel(totalSpent, levelRows);
  const purposeMeta = customer.primaryPurposeCode
    ? purposes.find((p) => p.code === customer.primaryPurposeCode) ?? null
    : null;
  const firstName =
    extractFirstName(customer.fullNameKtp) ?? customer.fullNameKtp;
  const businessName = bizNameRow?.value.trim() || "RentalPlus";

  const promoLines =
    activePromos.length > 0
      ? activePromos
          .map(
            (p) =>
              `- Kode ${p.code} (${p.name}): diskon ${p.discountType === "percent" ? `${p.discountValue}%` : formatRupiah(p.discountValue)}`
          )
          .join("\n")
      : "- Tidak ada promo aktif saat ini (dilarang mengarang diskon).";

  const systemInstruction = [
    `Kamu menulis 1 pesan WhatsApp personal dari tim ${businessName} untuk satu pelanggan spesifik.`,
    "Aturan wajib:",
    "- Bahasa Indonesia natural, manusiawi, sopan, singkat (2-4 kalimat), tanpa embel-embel lebay atau klise iklan.",
    "- Sapa memakai nama depan pelanggan.",
    "- Sesuaikan nada bicara dengan gaya komunikasi pelanggan dan tujuan sewa utamanya.",
    "- Dilarang mengarang diskon atau harga; sebutkan promo hanya jika tercantum pada daftar Promo Aktif.",
    "- Kembalikan HANYA teks pesan WhatsApp siap kirim tanpa penjelasan pembuka atau tanda kutip.",
  ].join("\n");

  const prompt = [
    `Tujuan Pesan: ${goal}`,
    `Nama Depan: Kak ${firstName}`,
    `Level CRM: ${levelInfo.levelName}`,
    `Tujuan Sewa Utama: ${purposeMeta ? `${purposeMeta.label}${purposeMeta.aiHint ? ` — ${purposeMeta.aiHint}` : ""}` : "Belum ditentukan"}`,
    `Gaya Komunikasi: ${customer.preferredCommunicationStyle ?? "santai"}`,
    `Preferensi Unit: ${customer.preferredModelHint ?? "-"}`,
    `Ringkasan Profil Individu: ${customer.personalizationSummary ?? "-"}`,
    `Angle Marketing: ${customer.marketingAngle ?? "-"}`,
    `Riwayat Unit Terakhir: ${orderRows[0]?.items.map((i) => i.unit.unitModel.name).join(", ") || "-"}`,
    "",
    "Promo Aktif di Database:",
    promoLines,
  ].join("\n");

  const result = await runGeminiPromptWithFailover({
    systemInstruction,
    prompt,
    responseMimeType: "text/plain",
  });

  return {
    draftText: result.text,
    modelName: result.modelName,
  };
}
