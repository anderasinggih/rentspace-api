import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { aiApiKeys } from "@/db/schema";
import { decryptSecret, encryptSecret } from "@/lib/crypto";

export interface AiKeySlotView {
  slotOrder: number;
  label: string;
  maskedKey: string | null;
  isConfigured: boolean;
  isActive: boolean;
  isInCooldown: boolean;
  cooldownUntil: string | null;
  lastError: string | null;
  lastUsedAt: string | null;
  successCount: number;
  errorCount: number;
}

function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (trimmed.length <= 8) {
    return "••••••••";
  }
  return `${trimmed.slice(0, 4)}••••••${trimmed.slice(-4)}`;
}

export async function listAiApiKeySlots(): Promise<AiKeySlotView[]> {
  const rows = await db
    .select()
    .from(aiApiKeys)
    .orderBy(asc(aiApiKeys.slotOrder));

  const nowMs = Date.now();
  const bySlot = new Map(rows.map((row) => [row.slotOrder, row]));
  const slots: AiKeySlotView[] = [];

  for (let slot = 1; slot <= 10; slot += 1) {
    const existing = bySlot.get(slot);
    if (!existing) {
      slots.push({
        slotOrder: slot,
        label: `Kunci Cadangan #${slot}`,
        maskedKey: null,
        isConfigured: false,
        isActive: false,
        isInCooldown: false,
        cooldownUntil: null,
        lastError: null,
        lastUsedAt: null,
        successCount: 0,
        errorCount: 0,
      });
    } else {
      let masked = "••••••••";
      try {
        masked = maskApiKey(decryptSecret(existing.encryptedKey));
      } catch {
        masked = "Key tidak valid";
      }
      slots.push({
        slotOrder: existing.slotOrder,
        label: existing.label,
        maskedKey: masked,
        isConfigured: true,
        isActive: existing.isActive,
        isInCooldown: Boolean(
          existing.cooldownUntil && existing.cooldownUntil.getTime() > nowMs
        ),
        cooldownUntil: existing.cooldownUntil
          ? existing.cooldownUntil.toISOString()
          : null,
        lastError: existing.lastError,
        lastUsedAt: existing.lastUsedAt
          ? existing.lastUsedAt.toISOString()
          : null,
        successCount: existing.successCount,
        errorCount: existing.errorCount,
      });
    }
  }

  return slots;
}

export async function saveAiApiKeySlot(input: {
  slotOrder: number;
  label: string;
  apiKey?: string | null;
  isActive: boolean;
}): Promise<void> {
  if (
    !Number.isInteger(input.slotOrder) ||
    input.slotOrder < 1 ||
    input.slotOrder > 10
  ) {
    throw new Error("Slot API Key harus bernilai antara 1 sampai 10.");
  }

  const label = input.label.trim();
  if (!label) {
    throw new Error("Label slot API Key wajib diisi.");
  }

  const [existing] = await db
    .select()
    .from(aiApiKeys)
    .where(eq(aiApiKeys.slotOrder, input.slotOrder))
    .limit(1);

  const now = new Date();
  const rawKey = input.apiKey?.trim() ?? "";

  if (existing) {
    await db
      .update(aiApiKeys)
      .set({
        label,
        encryptedKey: rawKey ? encryptSecret(rawKey) : existing.encryptedKey,
        isActive: input.isActive,
        cooldownUntil: rawKey ? null : existing.cooldownUntil,
        lastError: rawKey ? null : existing.lastError,
        updatedAt: now,
      })
      .where(eq(aiApiKeys.id, existing.id));
    return;
  }

  if (!rawKey) {
    throw new Error("API Key Gemini wajib diisi untuk slot baru.");
  }

  await db.insert(aiApiKeys).values({
    slotOrder: input.slotOrder,
    label,
    encryptedKey: encryptSecret(rawKey),
    isActive: input.isActive,
    cooldownUntil: null,
    lastError: null,
    lastUsedAt: null,
    successCount: 0,
    errorCount: 0,
    updatedAt: now,
  });
}

export async function resetAiApiKeyCooldown(slotOrder: number): Promise<void> {
  await db
    .update(aiApiKeys)
    .set({
      cooldownUntil: null,
      lastError: null,
      updatedAt: new Date(),
    })
    .where(eq(aiApiKeys.slotOrder, slotOrder));
}

export async function clearAiApiKeySlot(slotOrder: number): Promise<void> {
  await db.delete(aiApiKeys).where(eq(aiApiKeys.slotOrder, slotOrder));
}
