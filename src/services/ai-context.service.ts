import "server-only";
import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { db } from "@/db";
import {
  appSettings,
  branches,
  promos,
  unitModels,
  units,
} from "@/db/schema";
import { formatRupiah } from "@/lib/format";

export async function buildLiveRentalContextMarkdown(): Promise<{
  businessName: string;
  contextMd: string;
}> {
  const now = new Date();

  const [settingRows, branchRows, modelRows, unitRows, activePromos] =
    await Promise.all([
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

  return {
    businessName,
    contextMd: lines.join("\n"),
  };
}
