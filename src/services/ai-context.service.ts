import "server-only";
import { and, asc, desc, eq, gte, inArray, lte } from "drizzle-orm";
import { db } from "@/db";
import {
  appSettings,
  branches,
  crmLevels,
  crmStatuses,
  customers,
  orders,
  promos,
  rentalPurposes,
  unitModels,
  units,
  waConversationLabels,
  waConversations,
  waLabels,
} from "@/db/schema";
import { formatConversationMemoryForPrompt } from "@/lib/conversation-memory";
import { resolveCustomerLevel } from "@/lib/crm-level";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import {
  buildPublicInvoicePath,
  createInvoiceShareToken,
} from "@/lib/invoice-token";
import { extractFirstName, normalizePhoneTo08 } from "@/lib/whatsapp-format";

export async function buildLiveRentalContextMarkdown(): Promise<{
  businessName: string;
  contextMd: string;
}> {
  const now = new Date();

  const [
    settingRows,
    branchRows,
    modelRows,
    unitRows,
    activePromos,
    purposeRows,
  ] = await Promise.all([
      db
        .select()
        .from(appSettings)
        .where(
          inArray(appSettings.settingKey, [
            "business_name",
            "business_address",
            "business_phone",
            "min_dp_percent",
            "late_tolerance_minutes",
            "late_fee_per_hour",
          ])
        ),
      db.query.branches.findMany({
        where: eq(branches.isActive, true),
        with: { location: true },
        orderBy: [asc(branches.id)],
      }),
      db.query.unitModels.findMany({
        where: eq(unitModels.isActive, true),
        with: {
          category: true,
          pricingTiers: true,
        },
        orderBy: [asc(unitModels.name)],
      }),
      db
        .select({
          branchId: units.branchId,
          unitModelId: units.unitModelId,
          operationalStatus: units.operationalStatus,
        })
        .from(units)
        .where(eq(units.operationalStatus, "available")),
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
      db
        .select()
        .from(rentalPurposes)
        .where(eq(rentalPurposes.isActive, true))
        .orderBy(asc(rentalPurposes.sortOrder), asc(rentalPurposes.id)),
    ]);

  const settingsMap = new Map(
    settingRows.map((row) => [row.settingKey, row.value])
  );
  const businessName = settingsMap.get("business_name")?.trim();
  if (!businessName) {
    throw new Error('Pengaturan "Nama Usaha" belum dikonfigurasi.');
  }

  const branchNameById = new Map(branchRows.map((b) => [b.id, b.name]));
  const availableCountByModel = new Map<number, number>();
  for (const unit of unitRows) {
    availableCountByModel.set(
      unit.unitModelId,
      (availableCountByModel.get(unit.unitModelId) ?? 0) + 1
    );
  }

  const lines: string[] = [
    `- Usaha: ${businessName}`,
    `- Alamat Utama: ${settingsMap.get("business_address") ?? "-"}`,
    `- WhatsApp Admin: ${settingsMap.get("business_phone") ?? "-"}`,
    `- Minimal DP: ${settingsMap.get("min_dp_percent") ?? "-"}%`,
    `- Toleransi Telat: ${settingsMap.get("late_tolerance_minutes") ?? "-"} menit`,
    `- Denda Telat/Jam: ${settingsMap.get("late_fee_per_hour") ? formatRupiah(Number(settingsMap.get("late_fee_per_hour"))) : "-"}`,
  ];

  lines.push("", "### Cabang Aktif");
  for (const branch of branchRows) {
    const addr = branch.location?.address ?? "-";
    const city = branch.location?.city ?? "-";
    lines.push(
      `- ${branch.name} (${branch.code}) · ${addr}, ${city} · WA: ${branch.phone}`
    );
  }

  lines.push("", "### Katalog Unit & Tarif Sewa");
  for (const model of modelRows) {
    const activeTiers = model.pricingTiers
      .filter((tier) => tier.isActive)
      .sort((a, b) => a.durationHours - b.durationHours);

    const tierSummary = activeTiers
      .map((tier) => {
        const scope = tier.branchId
          ? ` (${branchNameById.get(tier.branchId) ?? "Cabang"})`
          : "";
        return `${tier.durationHours} jam: ${formatRupiah(tier.price)}${scope}`;
      })
      .join(" | ");

    const readyCount = availableCountByModel.get(model.id) ?? 0;
    lines.push(
      `- ${model.name} (${model.storageSpec}, ${model.category.name}) · Ready: ${readyCount} unit · Tarif: ${tierSummary || "Belum diatur"}`
    );
  }

  lines.push("", "### Promo Voucher Aktif");
  if (activePromos.length === 0) {
    lines.push("- Tidak ada promo aktif saat ini.");
  } else {
    for (const promo of activePromos) {
      const valueText =
        promo.discountType === "percent"
          ? `${promo.discountValue}%`
          : formatRupiah(promo.discountValue);
      lines.push(
        `- Kode ${promo.code} (${promo.name}): diskon ${valueText}, min order ${formatRupiah(promo.minOrderAmount)}, min durasi ${promo.minDurationHours} jam.`
      );
    }
  }

  lines.push("", "### Daftar Tujuan Sewa (Database)");
  if (purposeRows.length === 0) {
    lines.push("- Belum ada kategori aktif.");
  } else {
    lines.push(
      purposeRows
        .map((purpose) => `${purpose.code} (${purpose.label})`)
        .join(", ")
    );
  }

  return {
    businessName,
    contextMd: lines.join("\n"),
  };
}

export async function buildCustomerLiveOrdersMarkdown(
  conversationId: number,
  requestOrigin?: string | null
): Promise<string | null> {
  const [conv] = await db
    .select({
      customerId: waConversations.customerId,
      phone: waConversations.phone,
      displayName: waConversations.displayName,
      adminNotes: waConversations.adminNotes,
      aiMemoryNotes: waConversations.aiMemoryNotes,
    })
    .from(waConversations)
    .where(eq(waConversations.id, conversationId))
    .limit(1);

  if (!conv) {
    return null;
  }

  const memorySectionLines = formatConversationMemoryForPrompt({
    aiMemoryNotes: conv.aiMemoryNotes,
    adminNotes: conv.adminNotes,
  });

  const [allLabels, assignedRows] = await Promise.all([
    db
      .select({
        id: waLabels.id,
        name: waLabels.name,
        slug: waLabels.slug,
      })
      .from(waLabels)
      .orderBy(asc(waLabels.name), asc(waLabels.id)),
    db
      .select({
        labelId: waConversationLabels.labelId,
      })
      .from(waConversationLabels)
      .where(eq(waConversationLabels.conversationId, conversationId)),
  ]);

  const assignedSet = new Set(assignedRows.map((row) => row.labelId));
  const assignedLabels = allLabels.filter((label) => assignedSet.has(label.id));
  const chatGroupSectionLines = [
    "",
    "### Grup / Label Chat Tersedia (Database)",
    ...(allLabels.length > 0
      ? allLabels.map((label) => `- \`${label.slug}\` (${label.name})`)
      : ["- Belum ada grup/label chat di database."]),
    "",
    "### Grup Chat Saat Ini",
    ...(assignedLabels.length > 0
      ? assignedLabels.map((label) => `- ${label.name} (\`${label.slug}\`)`)
      : ["- Belum masuk grup mana pun."]),
  ];

  let customer: typeof customers.$inferSelect | null = null;
  if (conv.customerId) {
    const [matched] = await db
      .select()
      .from(customers)
      .where(eq(customers.id, conv.customerId))
      .limit(1);
    customer = matched ?? null;
  }
  if (!customer) {
    const [matched] = await db
      .select()
      .from(customers)
      .where(eq(customers.phone, conv.phone))
      .limit(1);
    customer = matched ?? null;
  }

  if (!customer) {
    const fallbackFirst = extractFirstName(conv.displayName);
    const activePhone = normalizePhoneTo08(conv.phone);
    return [
      "### Profil Penyewa",
      `- Status CRM: Belum terdaftar${fallbackFirst ? ` (nama profil WA: ${fallbackFirst})` : ""}`,
      ...(activePhone
        ? [`- Nomor WA aktif yang sedang dipakai: ${activePhone}`]
        : []),
      "",
      "### Daftar Pesanan Milik Nomor Ini",
      "- Belum ada pesanan tercatat untuk nomor WhatsApp ini.",
      ...memorySectionLines,
      ...chatGroupSectionLines,
    ].join("\n");
  }

  const [orderRows, [urlSetting], [crmStatusRow], levelRows, purposeRows] =
    await Promise.all([
      db.query.orders.findMany({
        where: eq(orders.customerId, customer.id),
        with: {
          status: true,
          branch: { with: { location: true } },
          items: { with: { unit: { with: { unitModel: true } } } },
        },
        orderBy: [desc(orders.id)],
        limit: 20,
      }),
      db
        .select({ value: appSettings.value })
        .from(appSettings)
        .where(eq(appSettings.settingKey, "public_app_url"))
        .limit(1),
      db
        .select({ label: crmStatuses.label })
        .from(crmStatuses)
        .where(eq(crmStatuses.code, customer.status))
        .limit(1),
      db.select().from(crmLevels).orderBy(asc(crmLevels.levelNumber)),
      db
        .select({ code: rentalPurposes.code, label: rentalPurposes.label })
        .from(rentalPurposes),
    ]);

  const purposeLabelByCode = new Map(
    purposeRows.map((row) => [row.code, row.label])
  );
  const totalSpent = orderRows.reduce(
    (sum, ord) => (ord.status.code !== "cancel" ? sum + ord.paidAmount : sum),
    0
  );
  const customerLevel = resolveCustomerLevel(totalSpent, levelRows);
  const firstName =
    extractFirstName(customer.fullNameKtp) ?? customer.fullNameKtp;
  const primaryPurposeLabel = customer.primaryPurposeCode
    ? purposeLabelByCode.get(customer.primaryPurposeCode) ??
      customer.primaryPurposeCode
    : null;
  const personalizationParts: string[] = [];
  if (primaryPurposeLabel) {
    personalizationParts.push(
      `Tujuan: ${primaryPurposeLabel} (${customer.primaryPurposeCode})`
    );
  }
  if (customer.preferredCommunicationStyle) {
    personalizationParts.push(`Gaya: ${customer.preferredCommunicationStyle}`);
  }
  if (customer.preferredModelHint) {
    personalizationParts.push(`Unit: ${customer.preferredModelHint}`);
  }
  if (customer.personalizationSummary) {
    personalizationParts.push(
      `Profil: ${customer.personalizationSummary.slice(0, 180)}`
    );
  }
  if (customer.marketingAngle) {
    personalizationParts.push(
      `Angle: ${customer.marketingAngle.slice(0, 160)}`
    );
  }

  const hasCompleteCrmProfile = Boolean(
    customer.fullNameKtp.trim() &&
      customer.phone.trim() &&
      customer.email.trim() &&
      customer.address.trim()
  );

  const profileLines = [
    "### Profil Penyewa (CRM)",
    `- Panggilan (nama depan): kak ${firstName}`,
    `- Nama Lengkap KTP: ${customer.fullNameKtp}`,
    `- No HP Terdaftar: ${customer.phone}`,
    `- Email: ${customer.email}`,
    `- Alamat: ${customer.address}`,
    `- Kelengkapan Data Booking: ${hasCompleteCrmProfile ? "SUDAH LENGKAP DI CRM (JANGAN tanya ulang nama/email/alamat satu per satu; cukup konfirmasi 1x apakah masih sama, lalu pakai data di atas)" : "Belum lengkap"}`,
    `- Status CRM: ${crmStatusRow?.label ?? customer.status}`,
    `- Peringkat Level: ${customerLevel.levelName} (Total bayar: ${formatRupiah(totalSpent)})`,
    `- Personalisasi: ${personalizationParts.length > 0 ? personalizationParts.join(" | ") : "Belum tercatat"}`,
    "",
    "### Daftar Pesanan Milik Nomor Ini",
  ];

  if (orderRows.length === 0) {
    profileLines.push("- Belum ada pesanan tercatat untuk nomor WhatsApp ini.");
    profileLines.push(...memorySectionLines);
    profileLines.push(...chatGroupSectionLines);
    return profileLines.join("\n");
  }

  const rawConfiguredBaseUrl = urlSetting?.value.trim() ?? "";
  let configuredBaseUrl = "";
  if (rawConfiguredBaseUrl) {
    try {
      const parsed = new URL(rawConfiguredBaseUrl);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        configuredBaseUrl = parsed.origin;
      }
    } catch {
      configuredBaseUrl = rawConfiguredBaseUrl.replace(/\/+$/, "");
    }
  }
  const dynamicOrigin =
    requestOrigin && /^https?:\/\//i.test(requestOrigin)
      ? requestOrigin.trim().replace(/\/+$/, "")
      : "";
  const baseUrl = configuredBaseUrl || dynamicOrigin;

  for (const order of orderRows) {
    const remaining = Math.max(0, order.totalAmount - order.paidAmount);
    const unitNames = order.items
      .map((item) => `${item.unit.unitModel.name} (${item.unit.unitCode})`)
      .join(", ");
    const token = createInvoiceShareToken(order.bookingCode);
    const path = buildPublicInvoicePath(order.bookingCode, token);
    const link = baseUrl ? `${baseUrl}${path}` : null;

    const purposeText = order.rentalPurposeCode
      ? ` | Tujuan: ${purposeLabelByCode.get(order.rentalPurposeCode) ?? order.rentalPurposeCode}${order.rentalPurposeDetail ? ` (${order.rentalPurposeDetail})` : ""}`
      : "";

    profileLines.push(
      `- Kode *${order.bookingCode}* | Status LIVE: *${order.status.label}* (${order.status.code}) | Unit: ${unitNames} | Cabang: ${order.branch.name}${purposeText} | Jadwal: ${formatDateTimeId(order.startAt)} s/d ${formatDateTimeId(order.endAt)} | Total: ${formatRupiah(order.totalAmount)} | Dibayar: ${formatRupiah(order.paidAmount)} | Sisa: ${formatRupiah(remaining)}${link ? ` | Link Invoice: ${link}` : ""}`
    );
  }

  profileLines.push(...memorySectionLines);
  profileLines.push(...chatGroupSectionLines);
  return profileLines.join("\n");
}
