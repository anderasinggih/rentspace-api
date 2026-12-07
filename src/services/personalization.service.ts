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
import { formatRupiah } from "@/lib/format";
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
      limit: 8,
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
        .orderBy(desc(waMessages.createdAt), desc(waMessages.id))
        .limit(16)
    : [];

  const chatTranscript = [...recentMessages]
    .reverse()
    .filter((m) => m.senderType !== "system" && m.body.trim().length > 0)
    .map((m) => `[${m.senderType}] ${m.body.trim().slice(0, 140)}`)
    .join("\n");

  const orderSummary =
    orderRows.length > 0
      ? orderRows
          .map((ord) => {
            const models = ord.items
              .map((i) => i.unit.unitModel.name)
              .join(", ");
            return `${ord.bookingCode}|${ord.status.code}|${models}|${ord.rentalPurposeCode ?? "-"}${ord.rentalPurposeDetail ? `(${ord.rentalPurposeDetail.slice(0, 40)})` : ""}`;
          })
          .join("\n")
      : "-";

  const purposeCatalogText = purposes
    .map((p) => `${p.code}=${p.label}`)
    .join(", ");

  const systemInstruction = [
    "Analis CRM rental HP. Kembalikan HANYA JSON valid ringkas (Bahasa Indonesia, tanpa mengarang fakta):",
    '{"primaryPurposeCode":string|null,"preferredCommunicationStyle":"santai"|"ringkas"|"formal"|"detail"|null,"preferredModelHint":string|null,"personalizationSummary":string,"marketingAngle":string}',
    "Batasi personalizationSummary <= 160 karakter dan marketingAngle <= 140 karakter.",
  ].join("\n");

  const prompt = [
    `Nama: ${customer.fullNameKtp}`,
    ...(customer.notes ? [`Catatan: ${customer.notes.slice(0, 120)}`] : []),
    ...(conv?.adminNotes ? [`CatatanChat: ${conv.adminNotes.slice(0, 120)}`] : []),
    `KodeTujuan: ${purposeCatalogText}`,
    `Order:\n${orderSummary}`,
    `Chat:\n${chatTranscript || "-"}`,
  ].join("\n");

  const { text } = await runGeminiPromptWithFailover({
    systemInstruction,
    prompt,
    responseMimeType: "application/json",
    maxOutputTokens: 280,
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
          .slice(0, 4)
          .map(
            (p) =>
              `${p.code}:${p.discountType === "percent" ? `${p.discountValue}%` : formatRupiah(p.discountValue)}`
          )
          .join(", ")
      : "tidak ada";

  const systemInstruction = [
    `Tulis 1 pesan WA personal dari ${businessName} (Bahasa Indonesia natural, 2-3 kalimat, sapa nama depan, sesuaikan gaya & kebutuhan, tanpa klise/mengarang promo). Balas HANYA isi pesan.`,
  ].join(" ");

  const prompt = [
    `TujuanPesan: ${goal}`,
    `Sapa: Kak ${firstName} (${levelInfo.levelName})`,
    `TujuanSewa: ${purposeMeta?.label ?? "-"} | Gaya: ${customer.preferredCommunicationStyle ?? "santai"} | Unit: ${customer.preferredModelHint ?? orderRows[0]?.items.map((i) => i.unit.unitModel.name).join(", ") ?? "-"}`,
    ...(customer.personalizationSummary
      ? [`Profil: ${customer.personalizationSummary.slice(0, 160)}`]
      : []),
    ...(customer.marketingAngle
      ? [`Angle: ${customer.marketingAngle.slice(0, 140)}`]
      : []),
    `PromoAktif: ${promoLines}`,
  ].join("\n");

  const result = await runGeminiPromptWithFailover({
    systemInstruction,
    prompt,
    responseMimeType: "text/plain",
    maxOutputTokens: 220,
  });

  return {
    draftText: result.text,
    modelName: result.modelName,
  };
}
