export interface PricingTierInput {
  id: number;
  branchId: number | null;
  label?: string;
  durationHours: number;
  price: number;
  isActive: boolean;
}

export function resolveActiveTiersForBranch(
  tiers: readonly PricingTierInput[],
  branchId: number
): PricingTierInput[] {
  const activeTiers = tiers.filter((t) => t.isActive);
  const branchTiers = activeTiers.filter((t) => t.branchId === branchId);
  const globalTiers = activeTiers.filter((t) => t.branchId === null);
  const pool = branchTiers.length > 0 ? branchTiers : globalTiers;
  return [...pool].sort((a, b) => a.durationHours - b.durationHours);
}

export function calculateTierPriceForHours(
  tiers: readonly PricingTierInput[],
  branchId: number,
  durationHours: number
): { pricingTierId: number | null; unitPrice: number } {
  const sorted = resolveActiveTiersForBranch(tiers, branchId);

  if (sorted.length === 0) {
    throw new Error(
      "Model unit belum memiliki paket harga aktif untuk cabang ini."
    );
  }

  const exact = sorted.find((t) => t.durationHours === durationHours);
  if (exact) {
    return { pricingTierId: exact.id, unitPrice: exact.price };
  }

  const eligible = sorted.filter((t) => t.durationHours <= durationHours);
  const baseTier =
    eligible.length > 0 ? eligible[eligible.length - 1] : sorted[0];
  const hourlyRate = baseTier.price / baseTier.durationHours;
  return {
    pricingTierId: baseTier.id,
    unitPrice: Math.round(hourlyRate * durationHours),
  };
}
