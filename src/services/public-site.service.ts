import "server-only";
import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import {
  appSettings,
  branches,
  promos,
  rentalPurposes,
  unitModels,
  units,
} from "@/db/schema";
import { slugifySeo } from "@/lib/seo";
import { hydrateBranches, hydrateUnitModels } from "./db-hydrate.service";

export interface PublicBusinessInfo {
  name: string;
  tagline: string;
  address: string;
  phone: string;
  publicBaseUrl: string;
  minDpPercent: number;
  lateToleranceMinutes: number;
  lateFeePerHour: number;
}

export interface PublicPricingTier {
  durationHours: number;
  price: number;
  branchId: number | null;
  branchName: string | null;
}

export interface PublicUnitModelView {
  id: number;
  slug: string;
  name: string;
  brand: string;
  storageSpec: string;
  categoryName: string;
  availableCount: number;
  totalCount: number;
  colors: string[];
  minBatteryHealth: number | null;
  maxBatteryHealth: number | null;
  branchIds: number[];
  tiers: PublicPricingTier[];
  lowestPrice: number | null;
  highestPrice: number | null;
  price24h: number | null;
}

export interface PublicBranchView {
  id: number;
  code: string;
  slug: string;
  citySlug: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  mapsUrl: string | null;
  availableUnitCount: number;
  totalUnitCount: number;
}

export interface PublicPromoView {
  code: string;
  name: string;
  discountType: "percent" | "fixed";
  discountValue: number;
  minOrderAmount: number;
  minDurationHours: number;
  endsAtIso: string;
}

export interface PublicPurposeView {
  code: string;
  label: string;
}

export interface PublicSiteData {
  business: PublicBusinessInfo;
  branches: PublicBranchView[];
  models: PublicUnitModelView[];
  promos: PublicPromoView[];
  purposes: PublicPurposeView[];
  primaryCity: string;
  lowestStartingPrice: number | null;
  totalAvailableUnits: number;
}

async function resolvePublicBaseUrl(configuredRaw: string | undefined): Promise<string> {
  const raw = configuredRaw?.trim() ?? "";
  if (raw) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.origin;
      }
    } catch {
      return raw.replace(/\/+$/, "");
    }
  }
  try {
    const headerStore = await headers();
    const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host");
    const proto = headerStore.get("x-forwarded-proto") ?? "https";
    if (host) {
      return `${proto.split(",")[0].trim()}://${host.split(",")[0].trim()}`;
    }
  } catch {
    return "";
  }
  return "";
}

const PUBLIC_SITE_CACHE_TTL_MS = 30_000;
let cachedPublicSite: { data: PublicSiteData; expiresAt: number } | null = null;

export async function getPublicSiteData(): Promise<PublicSiteData> {
  const nowMs = Date.now();
  if (cachedPublicSite && cachedPublicSite.expiresAt > nowMs) {
    return cachedPublicSite.data;
  }

  const now = new Date();
  const [
    settingRows,
    branchRows,
    modelRows,
    unitRows,
    promoRows,
    purposeRows,
  ] = await Promise.all([
    db
      .select({
        key: appSettings.settingKey,
        value: appSettings.value,
      })
      .from(appSettings)
      .where(
        inArray(appSettings.settingKey, [
          "business_name",
          "business_tagline",
          "business_address",
          "business_phone",
          "public_app_url",
          "min_dp_percent",
          "late_tolerance_minutes",
          "late_fee_per_hour",
        ])
      ),
    db
      .select()
      .from(branches)
      .where(eq(branches.isActive, true))
      .orderBy(asc(branches.id))
      .then(hydrateBranches),
    db
      .select()
      .from(unitModels)
      .where(eq(unitModels.isActive, true))
      .orderBy(asc(unitModels.name))
      .then(hydrateUnitModels),
    db
      .select({
        id: units.id,
        unitModelId: units.unitModelId,
        branchId: units.branchId,
        color: units.color,
        batteryHealth: units.batteryHealth,
        operationalStatus: units.operationalStatus,
      })
      .from(units),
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
      .select({
        code: rentalPurposes.code,
        label: rentalPurposes.label,
      })
      .from(rentalPurposes)
      .where(eq(rentalPurposes.isActive, true))
      .orderBy(asc(rentalPurposes.sortOrder), asc(rentalPurposes.id)),
  ]);

  const settingsMap = new Map(settingRows.map((row) => [row.key, row.value]));
  const businessName = settingsMap.get("business_name")?.trim();
  if (!businessName) {
    throw new Error('Pengaturan "business_name" belum tersedia di database.');
  }

  const publicBaseUrl = await resolvePublicBaseUrl(
    settingsMap.get("public_app_url")
  );
  const activeBranchIdSet = new Set(branchRows.map((row) => row.id));
  const branchNameById = new Map(branchRows.map((row) => [row.id, row.name]));

  const activeUnits = unitRows.filter((row) =>
    activeBranchIdSet.has(row.branchId)
  );

  const branchViews: PublicBranchView[] = branchRows.map((branch) => {
    const city = branch.location?.city?.trim() || branch.name;
    const branchUnits = activeUnits.filter((u) => u.branchId === branch.id);
    const availableUnitCount = branchUnits.filter(
      (u) => u.operationalStatus === "available"
    ).length;
    const citySlug = slugifySeo(city) || slugifySeo(branch.code);

    return {
      id: branch.id,
      code: branch.code,
      slug: citySlug,
      citySlug,
      name: branch.name,
      city,
      address:
        branch.location?.address?.trim() ||
        settingsMap.get("business_address")?.trim() ||
        "-",
      phone: branch.phone.trim(),
      mapsUrl: branch.location?.mapsUrl?.trim() || null,
      availableUnitCount,
      totalUnitCount: branchUnits.length,
    };
  });

  const usedBranchSlugs = new Map<string, number>();
  for (const branch of branchViews) {
    const count = (usedBranchSlugs.get(branch.slug) ?? 0) + 1;
    usedBranchSlugs.set(branch.slug, count);
    if (count > 1) {
      branch.slug = `${branch.citySlug}-${slugifySeo(branch.code)}`;
    }
  }

  const modelViews: PublicUnitModelView[] = modelRows.map((model) => {
    const modelUnits = activeUnits.filter((u) => u.unitModelId === model.id);
    const availableUnits = modelUnits.filter(
      (u) => u.operationalStatus === "available"
    );
    const colors = Array.from(
      new Set(
        modelUnits
          .map((u) => u.color.trim())
          .filter((color) => color.length > 0)
      )
    );
    const batteryValues = modelUnits
      .map((u) => u.batteryHealth)
      .filter((val): val is number => typeof val === "number" && val > 0);
    const branchIds = Array.from(new Set(modelUnits.map((u) => u.branchId)));

    const tiers: PublicPricingTier[] = model.pricingTiers
      .filter(
        (tier) =>
          tier.isActive &&
          (tier.branchId === null || activeBranchIdSet.has(tier.branchId))
      )
      .sort((a, b) => a.durationHours - b.durationHours || a.price - b.price)
      .map((tier) => ({
        durationHours: tier.durationHours,
        price: tier.price,
        branchId: tier.branchId,
        branchName: tier.branchId
          ? (branchNameById.get(tier.branchId) ?? null)
          : null,
      }));

    const prices = tiers.map((t) => t.price);
    const lowestPrice = prices.length > 0 ? Math.min(...prices) : null;
    const highestPrice = prices.length > 0 ? Math.max(...prices) : null;
    const tier24 = tiers.find((t) => t.durationHours === 24) ?? null;

    return {
      id: model.id,
      slug: slugifySeo(model.name),
      name: model.name,
      brand: model.brand,
      storageSpec: model.storageSpec,
      categoryName: model.category.name,
      availableCount: availableUnits.length,
      totalCount: modelUnits.length,
      colors,
      minBatteryHealth:
        batteryValues.length > 0 ? Math.min(...batteryValues) : null,
      maxBatteryHealth:
        batteryValues.length > 0 ? Math.max(...batteryValues) : null,
      branchIds,
      tiers,
      lowestPrice,
      highestPrice,
      price24h: tier24?.price ?? lowestPrice,
    };
  });

  const promoViews: PublicPromoView[] = promoRows.map((promo) => ({
    code: promo.code,
    name: promo.name,
    discountType: promo.discountType,
    discountValue: promo.discountValue,
    minOrderAmount: promo.minOrderAmount,
    minDurationHours: promo.minDurationHours,
    endsAtIso: promo.endsAt.toISOString(),
  }));

  const allLowestPrices = modelViews
    .map((m) => m.lowestPrice)
    .filter((p): p is number => p !== null);

  const totalAvailableUnits = activeUnits.filter(
    (u) => u.operationalStatus === "available"
  ).length;

  const primaryCity = branchViews[0]?.city ?? "";

  const result: PublicSiteData = {
    business: {
      name: businessName,
      tagline: settingsMap.get("business_tagline")?.trim() ?? "",
      address: settingsMap.get("business_address")?.trim() ?? "",
      phone: settingsMap.get("business_phone")?.trim() ?? "",
      publicBaseUrl,
      minDpPercent: Number.parseInt(
        settingsMap.get("min_dp_percent") ?? "50",
        10
      ),
      lateToleranceMinutes: Number.parseInt(
        settingsMap.get("late_tolerance_minutes") ?? "60",
        10
      ),
      lateFeePerHour: Number.parseInt(
        settingsMap.get("late_fee_per_hour") ?? "0",
        10
      ),
    },
    branches: branchViews,
    models: modelViews,
    promos: promoViews,
    purposes: purposeRows,
    primaryCity,
    lowestStartingPrice:
      allLowestPrices.length > 0 ? Math.min(...allLowestPrices) : null,
    totalAvailableUnits,
  };

  cachedPublicSite = {
    data: result,
    expiresAt: Date.now() + PUBLIC_SITE_CACHE_TTL_MS,
  };

  return result;
}

export function findPublicModelBySlug(
  site: PublicSiteData,
  slug: string
): PublicUnitModelView | null {
  const clean = slugifySeo(slug);
  return site.models.find((model) => model.slug === clean) ?? null;
}

export function findPublicBranchBySlug(
  site: PublicSiteData,
  slug: string
): PublicBranchView | null {
  const clean = slugifySeo(slug);
  return (
    site.branches.find(
      (branch) =>
        branch.slug === clean ||
        branch.citySlug === clean ||
        slugifySeo(branch.name) === clean ||
        slugifySeo(branch.code) === clean
    ) ?? null
  );
}

export function findPublicPurposeByCode(
  site: PublicSiteData,
  code: string
): PublicPurposeView | null {
  const clean = code.trim().toLowerCase();
  return (
    site.purposes.find((purpose) => purpose.code.toLowerCase() === clean) ??
    null
  );
}
