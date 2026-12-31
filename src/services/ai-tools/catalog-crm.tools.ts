import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  orders,
  promos,
  promoScopes,
  rentalPurposes,
  units,
  waConversationLabels,
  waConversations,
  waLabels,
} from "@/db/schema";
import {
  matchChatGroupLabels,
  mergeChatGroupLabelIds,
  type ChatGroupAssignMode,
} from "@/lib/chat-grouping";
import { formatRupiah } from "@/lib/format";
import { evaluatePromoDiscount } from "@/lib/promo-engine";
import { hydrateUnits } from "../db-hydrate.service";
import { matchRentalPurposeCode } from "@/lib/rental-purpose";
import { assertNonEmpty, assertPositiveInt } from "@/lib/validation";
import { findBusyUnitIds } from "../availability.service";
import { calculateTierPriceForHours } from "../order.service";
import {
  syncCustomerPrimaryPurpose,
  updateCustomerPersonalization,
} from "../personalization.service";
import {
  findActiveBranch,
  parseScheduleRange,
  resolveConversationCustomerId,
  type AiToolExecutionInput,
} from "./shared";

export async function handleCheckUnitAvailability(
  input: AiToolExecutionInput
): Promise<Record<string, unknown>> {
  const branch = await findActiveBranch(String(input.args.branchQuery ?? ""));
  const { startAt, endAt, durationHours } = parseScheduleRange(
    String(input.args.startAtIso ?? ""),
    input.args.durationHours
  );
  const modelQuery =
    typeof input.args.modelQuery === "string"
      ? input.args.modelQuery.trim().toLowerCase()
      : "";

  const candidateUnits = await db
    .select()
    .from(units)
    .where(
      and(
        eq(units.branchId, branch.id),
        eq(units.operationalStatus, "available")
      )
    )
    .orderBy(asc(units.unitCode))
    .then(hydrateUnits);

  const filteredUnits = modelQuery
    ? candidateUnits.filter((unit) =>
        unit.unitModel.name.toLowerCase().includes(modelQuery)
      )
    : candidateUnits;

  const busyIds = await findBusyUnitIds(db, {
    unitIds: filteredUnits.map((u) => u.id),
    startAt,
    endAt,
  });

  const available = filteredUnits
    .filter((unit) => !busyIds.has(unit.id))
    .map((unit) => {
      const pricing = calculateTierPriceForHours(
        unit.unitModel.pricingTiers,
        branch.id,
        durationHours
      );
      return {
        unitCode: unit.unitCode,
        modelName: unit.unitModel.name,
        storageSpec: unit.unitModel.storageSpec,
        color: unit.color,
        batteryHealth: unit.batteryHealth,
        estimatedPrice: pricing.unitPrice,
        estimatedPriceFormatted: formatRupiah(pricing.unitPrice),
      };
    });

  return {
    ok: true,
    branchName: branch.name,
    branchCode: branch.code,
    startAt: startAt.toISOString(),
    endAt: endAt.toISOString(),
    durationHours,
    availableCount: available.length,
    availableUnits: available,
  };
}

export async function handleValidatePromoCode(
  input: AiToolExecutionInput
): Promise<Record<string, unknown>> {
  const code = assertNonEmpty(input.args.promoCode, "Kode promo").toUpperCase();
  const branch = await findActiveBranch(String(input.args.branchQuery ?? ""));
  const subtotalAmount = assertPositiveInt(
    input.args.subtotalAmount,
    "Subtotal"
  );
  const durationHours = assertPositiveInt(
    input.args.durationHours,
    "Durasi jam"
  );

  const [promo] = await db
    .select()
    .from(promos)
    .where(eq(promos.code, code))
    .limit(1);

  if (!promo) {
    return {
      ok: false,
      error: `Kode promo "${code}" tidak ditemukan.`,
    };
  }

  const scopes = await db
    .select({
      branchId: promoScopes.branchId,
      unitModelId: promoScopes.unitModelId,
    })
    .from(promoScopes)
    .where(eq(promoScopes.promoId, promo.id));

  const snapshot = evaluatePromoDiscount(promo, scopes, {
    subtotalAmount,
    durationHours,
    branchId: branch.id,
    unitModelIds: [],
  });

  const finalTotal = Math.max(0, subtotalAmount - snapshot.discountAmount);
  return {
    ok: true,
    promoCode: snapshot.promoCodeSnapshot,
    promoName: snapshot.promoNameSnapshot,
    discountAmount: snapshot.discountAmount,
    discountFormatted: formatRupiah(snapshot.discountAmount),
    finalTotal,
    finalTotalFormatted: formatRupiah(finalTotal),
  };
}

export async function handleAssignChatGroups(
  input: AiToolExecutionInput
): Promise<Record<string, unknown>> {
  if (!input.conversationId) {
    return {
      ok: false,
      error: "Percakapan WhatsApp tidak teridentifikasi untuk auto-grouping.",
    };
  }

  const rawSlugs = Array.isArray(input.args.groupSlugs)
    ? input.args.groupSlugs
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter((item) => item.length > 0)
    : [];

  const rawMode =
    typeof input.args.mode === "string"
      ? input.args.mode.trim().toLowerCase()
      : "replace";
  const mode: ChatGroupAssignMode =
    rawMode === "add" || rawMode === "remove" ? rawMode : "replace";

  const allLabels = await db
    .select({
      id: waLabels.id,
      name: waLabels.name,
      slug: waLabels.slug,
    })
    .from(waLabels)
    .orderBy(asc(waLabels.name), asc(waLabels.id));

  if (allLabels.length === 0) {
    return {
      ok: false,
      error: "Belum ada grup/label chat yang terdaftar di database.",
    };
  }

  const { matched, unmatched } = matchChatGroupLabels(allLabels, rawSlugs);
  if (matched.length === 0) {
    return {
      ok: false,
      error: `Tidak ada grup yang cocok. Grup tersedia: ${allLabels.map((item) => `${item.slug} (${item.name})`).join(", ")}.`,
      unmatched,
    };
  }

  const convId = input.conversationId;
  const now = new Date();
  const nextIds = await db.transaction(async (tx) => {
    const currentRows = await tx
      .select({ labelId: waConversationLabels.labelId })
      .from(waConversationLabels)
      .where(eq(waConversationLabels.conversationId, convId));

    const merged = mergeChatGroupLabelIds(
      currentRows.map((row) => row.labelId),
      matched.map((item) => item.id),
      mode
    );

    await tx
      .delete(waConversationLabels)
      .where(eq(waConversationLabels.conversationId, convId));

    if (merged.length > 0) {
      await tx.insert(waConversationLabels).values(
        merged.map((labelId) => ({
          conversationId: convId,
          labelId,
          createdAt: now,
        }))
      );
    }

    await tx
      .update(waConversations)
      .set({ updatedAt: now })
      .where(eq(waConversations.id, convId));

    return merged;
  });

  const labelById = new Map(allLabels.map((item) => [item.id, item]));
  return {
    ok: true,
    mode,
    assignedGroups: nextIds
      .map((id) => labelById.get(id))
      .filter((item): item is { id: number; name: string; slug: string } =>
        Boolean(item)
      )
      .map((item) => ({ slug: item.slug, name: item.name })),
    unmatched,
  };
}

export async function handleUpdateCustomerPersonalization(
  input: AiToolExecutionInput
): Promise<Record<string, unknown>> {
  if (!input.conversationId) {
    return {
      ok: false,
      error:
        "Personalisasi penyewa hanya dapat dijalankan dari sesi percakapan WhatsApp aktif.",
    };
  }

  const targetCustomerId = await resolveConversationCustomerId(
    input.conversationId
  );

  if (!targetCustomerId) {
    return {
      ok: false,
      error:
        "Penyewa belum terdaftar di CRM. Catat tujuan sewa saat memanggil create_rental_booking.",
    };
  }

  const activePurposes = await db
    .select({
      code: rentalPurposes.code,
      label: rentalPurposes.label,
      isActive: rentalPurposes.isActive,
    })
    .from(rentalPurposes)
    .where(eq(rentalPurposes.isActive, true));

  const rawPurpose =
    typeof input.args.primaryPurposeCode === "string"
      ? input.args.primaryPurposeCode
      : undefined;
  const matchedPurposeCode =
    rawPurpose !== undefined
      ? matchRentalPurposeCode(rawPurpose, activePurposes)
      : undefined;

  const updatedProfile = await updateCustomerPersonalization(targetCustomerId, {
    primaryPurposeCode:
      matchedPurposeCode !== undefined ? matchedPurposeCode : undefined,
    preferredCommunicationStyle:
      input.args.preferredCommunicationStyle !== undefined
        ? input.args.preferredCommunicationStyle
        : undefined,
    preferredModelHint:
      input.args.preferredModelHint !== undefined
        ? input.args.preferredModelHint
        : undefined,
    personalizationSummary:
      input.args.personalizationSummary !== undefined
        ? input.args.personalizationSummary
        : undefined,
    marketingAngle:
      input.args.marketingAngle !== undefined
        ? input.args.marketingAngle
        : undefined,
  });

  if (matchedPurposeCode) {
    const bookingCodeArg =
      typeof input.args.orderBookingCode === "string" &&
      input.args.orderBookingCode.trim().length > 0
        ? input.args.orderBookingCode.trim().toUpperCase()
        : null;
    const orderPurposeDetail =
      typeof input.args.orderPurposeDetail === "string" &&
      input.args.orderPurposeDetail.trim().length > 0
        ? input.args.orderPurposeDetail.trim().slice(0, 200)
        : undefined;

    const targetOrder = bookingCodeArg
      ? await db.query.orders.findFirst({
          where: and(
            eq(orders.customerId, targetCustomerId),
            eq(orders.bookingCode, bookingCodeArg)
          ),
        })
      : await db.query.orders.findFirst({
          where: eq(orders.customerId, targetCustomerId),
          orderBy: [desc(orders.id)],
        });

    if (targetOrder && (!targetOrder.rentalPurposeCode || bookingCodeArg)) {
      await db
        .update(orders)
        .set({
          rentalPurposeCode: matchedPurposeCode,
          ...(orderPurposeDetail !== undefined
            ? { rentalPurposeDetail: orderPurposeDetail }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(orders.id, targetOrder.id));
      await syncCustomerPrimaryPurpose(targetCustomerId);
    }
  }

  return {
    ok: true,
    personalization: updatedProfile,
  };
}
