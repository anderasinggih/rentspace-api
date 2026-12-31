import "server-only";
import { GoogleGenAI, type Content, type Part } from "@google/genai";
import { asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { aiApiKeys, aiKnowledgeDocs, aiLogs, appSettings } from "@/db/schema";
import {
  buildKnowledgeSystemPrompt,
  executeWithKeyFailover,
  type FailoverKeyCandidate,
} from "@/lib/ai-failover";
import { decryptSecret } from "@/lib/crypto";
import {
  buildCustomerLiveOrdersMarkdown,
  buildLiveRentalContextMarkdown,
} from "./ai-context.service";
import {
  executeRentalAiTool,
  RENTAL_AI_FUNCTION_DECLARATIONS,
  type QrisAttachment,
} from "./ai-tools.service";

export interface GeminiChatMessage {
  role: "user" | "model";
  text: string;
}

export interface GeminiConfigView {
  modelName: string | null;
  autoReplyEnabled: boolean;
}

export interface AiLogView {
  id: number;
  modelName: string;
  slotOrder: number | null;
  keyLabel: string | null;
  promptTokens: number | null;
  completionTokens: number | null;
  latencyMs: number;
  status: "success" | "failover" | "failed";
  errorMessage: string | null;
  createdAt: string;
}

export interface GenerateAiReplyResult {
  replyText: string;
  modelName: string;
  slotOrder: number;
  keyLabel: string;
  latencyMs: number;
  promptTokens: number | null;
  completionTokens: number | null;
  failoverCount: number;
  attempts: number;
  createdOrderIds: number[];
  qrisAttachments: QrisAttachment[];
  toolsUsed: string[];
}

export async function getGeminiConfig(): Promise<GeminiConfigView> {
  const rows = await db
    .select()
    .from(appSettings)
    .where(
      inArray(appSettings.settingKey, [
        "gemini_model",
        "ai_auto_reply_enabled",
      ])
    );

  const map = new Map(rows.map((row) => [row.settingKey, row.value]));
  const modelRaw = map.get("gemini_model")?.trim() ?? "";

  return {
    modelName: modelRaw.length > 0 ? modelRaw : null,
    autoReplyEnabled: map.get("ai_auto_reply_enabled") === "1",
  };
}

export async function listRecentAiLogs(limit = 30): Promise<AiLogView[]> {
  const rows = await db
    .select()
    .from(aiLogs)
    .orderBy(desc(aiLogs.id))
    .limit(limit);

  const keyIds = Array.from(
    new Set(
      rows.map((r) => r.apiKeyId).filter((id): id is number => id !== null)
    )
  );
  const keyRows =
    keyIds.length > 0
      ? await db.select().from(aiApiKeys).where(inArray(aiApiKeys.id, keyIds))
      : [];
  const keyMap = new Map(keyRows.map((k) => [k.id, k]));

  return rows.map((row) => {
    const apiKey = row.apiKeyId ? keyMap.get(row.apiKeyId) : undefined;
    return {
      id: row.id,
      modelName: row.modelName,
      slotOrder: apiKey?.slotOrder ?? null,
      keyLabel: apiKey?.label ?? null,
      promptTokens: row.promptTokens,
      completionTokens: row.completionTokens,
      latencyMs: row.latencyMs,
      status: row.status,
      errorMessage: row.errorMessage,
      createdAt: row.createdAt.toISOString(),
    };
  });
}

async function loadFailoverKeyCandidates(): Promise<FailoverKeyCandidate[]> {
  const rows = await db
    .select()
    .from(aiApiKeys)
    .orderBy(asc(aiApiKeys.slotOrder));

  return rows.map((row) => ({
    id: row.id,
    slotOrder: row.slotOrder,
    label: row.label,
    apiKey: decryptSecret(row.encryptedKey),
    isActive: row.isActive,
    cooldownUntil: row.cooldownUntil,
  }));
}

function formatCurrentWibDateTime(now: Date): string {
  const wibLabel = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now);
  const wibIso = new Date(now.getTime() + 7 * 60 * 60 * 1000)
    .toISOString()
    .replace("Z", "+07:00");
  return `${wibLabel} WIB (${wibIso})`;
}

async function loadBusinessName(): Promise<string> {
  const [row] = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.settingKey, "business_name"))
    .limit(1);

  const name = row?.value.trim() ?? "";
  if (!name) {
    throw new Error('Pengaturan "Nama Usaha" belum dikonfigurasi.');
  }
  return name;
}

export async function generateRentalAiReply(input: {
  prompt: string;
  history?: GeminiChatMessage[];
  conversationId?: number | null;
  senderPhone?: string | null;
  requestOrigin?: string | null;
  includeLiveContext?: boolean;
  enableTools?: boolean;
  allowedTools?: string[];
}): Promise<GenerateAiReplyResult> {
  const cleanPrompt = input.prompt.trim();
  if (!cleanPrompt) {
    throw new Error("Pesan prompt wajib diisi.");
  }

  const config = await getGeminiConfig();
  if (!config.modelName) {
    throw new Error(
      "Nama Model Gemini AI belum dikonfigurasi. Atur terlebih dahulu di Pengaturan > Gemini AI."
    );
  }

  const [candidates, activeDocs, liveContext, customerOrdersMd] =
    await Promise.all([
      loadFailoverKeyCandidates(),
      db
        .select({
          title: aiKnowledgeDocs.title,
          contentMd: aiKnowledgeDocs.contentMd,
        })
        .from(aiKnowledgeDocs)
        .where(eq(aiKnowledgeDocs.isActive, true))
        .orderBy(asc(aiKnowledgeDocs.id)),
      input.includeLiveContext === false
        ? loadBusinessName().then((businessName) => ({
            businessName,
            contextMd: null as string | null,
          }))
        : buildLiveRentalContextMarkdown(),
      input.conversationId
        ? buildCustomerLiveOrdersMarkdown(
            input.conversationId,
            input.requestOrigin
          )
        : Promise.resolve(null),
    ]);

  const systemInstruction = buildKnowledgeSystemPrompt({
    businessName: liveContext.businessName,
    docs: activeDocs,
    liveContextMd: liveContext.contextMd,
    customerOrdersMd,
    senderPhone: input.senderPhone ?? null,
    currentDateTimeIso: formatCurrentWibDateTime(new Date()),
  });

  const historyContents: Content[] = (input.history ?? [])
    .filter((item) => item.text.trim().length > 0)
    .map((item) => ({
      role: item.role,
      parts: [{ text: item.text.trim() }],
    }));

  const contents: Content[] = [
    ...historyContents,
    {
      role: "user",
      parts: [{ text: cleanPrompt }],
    },
  ];

  const modelName = config.modelName;
  const allowedToolSet =
    Array.isArray(input.allowedTools) && input.allowedTools.length > 0
      ? new Set(input.allowedTools)
      : null;
  const activeFunctionDeclarations = input.enableTools
    ? allowedToolSet
      ? RENTAL_AI_FUNCTION_DECLARATIONS.filter(
          (decl) => decl.name && allowedToolSet.has(decl.name)
        )
      : RENTAL_AI_FUNCTION_DECLARATIONS
    : [];
  const toolsEnabledForTurn = activeFunctionDeclarations.length > 0;

  const execution = await executeWithKeyFailover({
    keys: candidates,
    invoke: async (candidate) => {
      const client = new GoogleGenAI({ apiKey: candidate.apiKey });
      const turnContents: Content[] = [...contents];
      const attemptCreatedOrderIds: number[] = [];
      const attemptQrisAttachments: QrisAttachment[] = [];
      const attemptToolsUsed: string[] = [];
      let totalPromptTokens = 0;
      let totalCompletionTokens = 0;
      let hasTokenMeta = false;
      const maxToolRounds = toolsEnabledForTurn ? 6 : 1;

      for (let round = 0; round < maxToolRounds; round += 1) {
        const allowToolsThisRound =
          toolsEnabledForTurn && round < maxToolRounds - 1;
        const response = await client.models.generateContent({
          model: modelName,
          contents: turnContents,
          config: {
            systemInstruction,
            tools: allowToolsThisRound
              ? [{ functionDeclarations: activeFunctionDeclarations }]
              : undefined,
          },
        });

        if (response.usageMetadata) {
          hasTokenMeta = true;
          totalPromptTokens += response.usageMetadata.promptTokenCount ?? 0;
          totalCompletionTokens +=
            response.usageMetadata.candidatesTokenCount ?? 0;
        }

        const calls = response.functionCalls ?? [];
        if (allowToolsThisRound && calls.length > 0) {
          const modelContent = response.candidates?.[0]?.content;
          if (modelContent) {
            turnContents.push(modelContent);
          }

          const responseParts: Part[] = [];
          for (const call of calls) {
            const toolName = call.name ?? "";
            attemptToolsUsed.push(toolName);
            const toolResult =
              allowedToolSet && !allowedToolSet.has(toolName)
                ? {
                    ok: false,
                    error: `Tool "${toolName}" tidak diizinkan pada konteks ini.`,
                  }
                : await executeRentalAiTool({
                    name: toolName,
                    args: (call.args as Record<string, unknown>) ?? {},
                    conversationId: input.conversationId,
                    senderPhone: input.senderPhone,
                    requestOrigin: input.requestOrigin,
                    onOrderCreated: (orderId) => {
                      if (!attemptCreatedOrderIds.includes(orderId)) {
                        attemptCreatedOrderIds.push(orderId);
                      }
                    },
                    onQrisAttachment: (attachment) => {
                      const existingIdx = attemptQrisAttachments.findIndex(
                        (item) => item.orderId === attachment.orderId
                      );
                      if (existingIdx >= 0) {
                        attemptQrisAttachments[existingIdx] = attachment;
                      } else {
                        attemptQrisAttachments.push(attachment);
                      }
                    },
                  });
            responseParts.push({
              functionResponse: {
                name: toolName,
                response: toolResult,
              },
            });
          }

          turnContents.push({
            role: "user",
            parts: responseParts,
          });
          continue;
        }

        let replyText = response.text?.trim() ?? "";
        if (!replyText && attemptToolsUsed.length > 0) {
          turnContents.push({
            role: "user",
            parts: [
              {
                text: "Semua aksi tool sudah selesai. Sekarang tuliskan balasan WhatsApp singkat dan jelas ke pelanggan berisi hasil aksi tersebut (kode booking, rincian, dan link invoice jika baru dibuat).",
              },
            ],
          });
          const recoveryResponse = await client.models.generateContent({
            model: modelName,
            contents: turnContents,
            config: {
              systemInstruction,
            },
          });
          if (recoveryResponse.usageMetadata) {
            hasTokenMeta = true;
            totalPromptTokens +=
              recoveryResponse.usageMetadata.promptTokenCount ?? 0;
            totalCompletionTokens +=
              recoveryResponse.usageMetadata.candidatesTokenCount ?? 0;
          }
          replyText = recoveryResponse.text?.trim() ?? "";
        }

        if (!replyText) {
          throw new Error("Gemini mengembalikan respons kosong.");
        }

        return {
          replyText,
          promptTokens: hasTokenMeta ? totalPromptTokens : null,
          completionTokens: hasTokenMeta ? totalCompletionTokens : null,
          createdOrderIds: attemptCreatedOrderIds,
          qrisAttachments: attemptQrisAttachments,
          toolsUsed: attemptToolsUsed,
        };
      }

      throw new Error("Batas iterasi pemanggilan tool AI tercapai.");
    },
    onAttemptSuccess: async (candidate, result, latencyMs) => {
      const now = new Date();
      await Promise.all([
        db
          .update(aiApiKeys)
          .set({
            successCount: sql`${aiApiKeys.successCount} + 1`,
            lastUsedAt: now,
            lastError: null,
            cooldownUntil: null,
            updatedAt: now,
          })
          .where(eq(aiApiKeys.id, candidate.id)),
        db.insert(aiLogs).values({
          conversationId: input.conversationId ?? null,
          apiKeyId: candidate.id,
          modelName,
          promptTokens: result.promptTokens,
          completionTokens: result.completionTokens,
          latencyMs,
          status: "success",
          errorMessage: null,
          createdAt: now,
        }),
      ]);
    },
    onAttemptFailure: async (candidate, classified, latencyMs, willFailover) => {
      const now = new Date();
      const cooldownUntil =
        classified.cooldownMs > 0
          ? new Date(now.getTime() + classified.cooldownMs)
          : null;

      await Promise.all([
        db
          .update(aiApiKeys)
          .set({
            errorCount: sql`${aiApiKeys.errorCount} + 1`,
            lastUsedAt: now,
            lastError: classified.reason.slice(0, 1000),
            cooldownUntil,
            updatedAt: now,
          })
          .where(eq(aiApiKeys.id, candidate.id)),
        db.insert(aiLogs).values({
          conversationId: input.conversationId ?? null,
          apiKeyId: candidate.id,
          modelName,
          promptTokens: null,
          completionTokens: null,
          latencyMs,
          status: willFailover ? "failover" : "failed",
          errorMessage: classified.reason.slice(0, 1000),
          createdAt: now,
        }),
      ]);
    },
  });

  return {
    replyText: execution.result.replyText,
    modelName,
    slotOrder: execution.usedKey.slotOrder,
    keyLabel: execution.usedKey.label,
    latencyMs: execution.latencyMs,
    promptTokens: execution.result.promptTokens,
    completionTokens: execution.result.completionTokens,
    failoverCount: execution.failoverCount,
    attempts: execution.attempts,
    createdOrderIds: execution.result.createdOrderIds,
    qrisAttachments: execution.result.qrisAttachments,
    toolsUsed: execution.result.toolsUsed,
  };
}

export async function runGeminiPromptWithFailover(input: {
  systemInstruction: string;
  prompt: string;
  responseMimeType?: "text/plain" | "application/json";
  maxOutputTokens?: number;
  conversationId?: number | null;
}): Promise<{ text: string; modelName: string }> {
  const config = await getGeminiConfig();
  if (!config.modelName) {
    throw new Error(
      "Nama Model Gemini AI belum dikonfigurasi. Atur terlebih dahulu di Pengaturan > Gemini AI."
    );
  }
  const modelName = config.modelName;
  const candidates = await loadFailoverKeyCandidates();

  const execution = await executeWithKeyFailover({
    keys: candidates,
    invoke: async (candidate) => {
      const client = new GoogleGenAI({ apiKey: candidate.apiKey });
      const response = await client.models.generateContent({
        model: modelName,
        contents: [{ role: "user", parts: [{ text: input.prompt }] }],
        config: {
          systemInstruction: input.systemInstruction,
          responseMimeType: input.responseMimeType,
          maxOutputTokens: input.maxOutputTokens,
        },
      });
      const text = response.text?.trim() ?? "";
      if (!text) {
        throw new Error("Gemini AI tidak mengembalikan teks respons.");
      }
      return {
        text,
        promptTokens: response.usageMetadata?.promptTokenCount ?? null,
        completionTokens: response.usageMetadata?.candidatesTokenCount ?? null,
      };
    },
    onAttemptSuccess: async (candidate, result, latencyMs) => {
      const now = new Date();
      await Promise.all([
        db
          .update(aiApiKeys)
          .set({
            successCount: sql`${aiApiKeys.successCount} + 1`,
            lastUsedAt: now,
            lastError: null,
            cooldownUntil: null,
            updatedAt: now,
          })
          .where(eq(aiApiKeys.id, candidate.id)),
        db.insert(aiLogs).values({
          conversationId: input.conversationId ?? null,
          apiKeyId: candidate.id,
          modelName,
          promptTokens: result.promptTokens,
          completionTokens: result.completionTokens,
          latencyMs,
          status: "success",
          errorMessage: null,
          createdAt: now,
        }),
      ]);
    },
    onAttemptFailure: async (candidate, classified, latencyMs, willFailover) => {
      const now = new Date();
      const cooldownUntil =
        classified.cooldownMs > 0
          ? new Date(now.getTime() + classified.cooldownMs)
          : null;
      await Promise.all([
        db
          .update(aiApiKeys)
          .set({
            errorCount: sql`${aiApiKeys.errorCount} + 1`,
            lastUsedAt: now,
            lastError: classified.reason.slice(0, 1000),
            cooldownUntil,
            updatedAt: now,
          })
          .where(eq(aiApiKeys.id, candidate.id)),
        db.insert(aiLogs).values({
          conversationId: input.conversationId ?? null,
          apiKeyId: candidate.id,
          modelName,
          promptTokens: null,
          completionTokens: null,
          latencyMs,
          status: willFailover ? "failover" : "failed",
          errorMessage: classified.reason.slice(0, 1000),
          createdAt: now,
        }),
      ]);
    },
  });

  return { text: execution.result.text, modelName };
}
