export interface PromoRuleInput {
  id: number;
  code: string;
  name: string;
  discountType: "percent" | "fixed";
  discountValue: number;
  minOrderAmount: number;
  minDurationHours: number;
  maxDiscountAmount: number | null;
  usageLimit: number | null;
  usageCount: number;
  startsAt: Date;
  endsAt: Date;
  isActive: boolean;
}

export interface PromoScopeRule {
  branchId: number | null;
  unitModelId: number | null;
}

export interface PromoEvaluationContext {
  subtotalAmount: number;
  durationHours: number;
  branchId: number;
  unitModelIds: number[];
  now?: Date;
}

export interface PromoSnapshot {
  promoId: number;
  promoCodeSnapshot: string;
  promoNameSnapshot: string;
  discountTypeSnapshot: "percent" | "fixed";
  discountValueSnapshot: number;
  discountAmount: number;
}

export function evaluatePromoDiscount(
  promo: PromoRuleInput,
  scopes: PromoScopeRule[],
  context: PromoEvaluationContext
): PromoSnapshot {
  const now = context.now ?? new Date();

  if (!promo.isActive) {
    throw new Error(`Voucher ${promo.code} sedang tidak aktif.`);
  }
  if (now < promo.startsAt || now > promo.endsAt) {
    throw new Error(`Voucher ${promo.code} tidak berlaku pada waktu saat ini.`);
  }
  if (promo.usageLimit !== null && promo.usageCount >= promo.usageLimit) {
    throw new Error(`Kuota voucher ${promo.code} sudah habis.`);
  }
  if (context.subtotalAmount < promo.minOrderAmount) {
    throw new Error(
      `Minimal transaksi untuk voucher ${promo.code} adalah Rp ${promo.minOrderAmount.toLocaleString("id-ID")}.`
    );
  }
  if (context.durationHours < promo.minDurationHours) {
    throw new Error(
      `Minimal durasi sewa untuk voucher ${promo.code} adalah ${promo.minDurationHours} jam.`
    );
  }

  if (scopes.length > 0) {
    const matched = scopes.some((scope) => {
      const branchOk =
        scope.branchId === null || scope.branchId === context.branchId;
      const modelOk =
        scope.unitModelId === null ||
        context.unitModelIds.includes(scope.unitModelId);
      return branchOk && modelOk;
    });
    if (!matched) {
      throw new Error(
        `Voucher ${promo.code} tidak berlaku untuk cabang atau model unit yang dipilih.`
      );
    }
  }

  let discountAmount = 0;
  if (promo.discountType === "percent") {
    discountAmount = Math.floor(
      (context.subtotalAmount * promo.discountValue) / 100
    );
    if (
      promo.maxDiscountAmount !== null &&
      discountAmount > promo.maxDiscountAmount
    ) {
      discountAmount = promo.maxDiscountAmount;
    }
  } else {
    discountAmount = promo.discountValue;
  }

  if (discountAmount > context.subtotalAmount) {
    discountAmount = context.subtotalAmount;
  }

  return {
    promoId: promo.id,
    promoCodeSnapshot: promo.code,
    promoNameSnapshot: promo.name,
    discountTypeSnapshot: promo.discountType,
    discountValueSnapshot: promo.discountValue,
    discountAmount,
  };
}
