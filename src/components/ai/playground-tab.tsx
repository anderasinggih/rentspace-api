"use client";

import { RotateCcw, Send } from "lucide-react";
import { FormEvent, useState } from "react";
import { Button, Switch } from "react-aria-components";
import type { AiKeySlotView } from "@/services/ai-keys.service";
import type { AiLogView, GenerateAiReplyResult } from "@/services/gemini.service";

interface ChatEntry {
  role: "user" | "model";
  text: string;
  meta?: {
    modelName: string;
    slotOrder: number;
    keyLabel: string;
    latencyMs: number;
    failoverCount: number;
    promptTokens: number | null;
    completionTokens: number | null;
    toolsUsed: string[];
  };
}

interface PlaygroundTabProps {
  modelName: string | null;
  onTelemetryUpdate: (slots: AiKeySlotView[], logs: AiLogView[]) => void;
  onNotify: (type: "ok" | "error", message: string) => void;
}

export function PlaygroundTab({
  modelName,
  onTelemetryUpdate,
  onNotify,
}: PlaygroundTabProps) {
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [prompt, setPrompt] = useState("");
  const [includeLiveContext, setIncludeLiveContext] = useState(true);
  const [enableTools, setEnableTools] = useState(true);
  const [sending, setSending] = useState(false);

  async function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed) {
      return;
    }

    const nextHistory = messages.map((msg) => ({
      role: msg.role,
      text: msg.text,
    }));

    setMessages((prev) => [...prev, { role: "user", text: trimmed }]);
    setPrompt("");
    setSending(true);

    try {
      const response = await fetch("/api/ai/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: trimmed,
          includeLiveContext,
          enableTools,
          history: nextHistory,
        }),
      });

      const payload = (await response.json()) as {
        error?: string;
        result?: GenerateAiReplyResult;
        slots?: AiKeySlotView[];
        logs?: AiLogView[];
      };

      if (payload.slots && payload.logs) {
        onTelemetryUpdate(payload.slots, payload.logs);
      }

      if (!response.ok || !payload.result) {
        onNotify("error", payload.error ?? "Gagal menjalankan uji respons AI.");
        return;
      }

      const res = payload.result;
      setMessages((prev) => [
        ...prev,
        {
          role: "model",
          text: res.replyText,
          meta: {
            modelName: res.modelName,
            slotOrder: res.slotOrder,
            keyLabel: res.keyLabel,
            latencyMs: res.latencyMs,
            failoverCount: res.failoverCount,
            promptTokens: res.promptTokens,
            completionTokens: res.completionTokens,
            toolsUsed: res.toolsUsed,
          },
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-[#1c1c1e]">
        <div className="flex flex-wrap items-center gap-4">
          <Switch
            isSelected={includeLiveContext}
            onChange={setIncludeLiveContext}
            className="group inline-flex cursor-pointer items-center gap-2.5 text-xs font-medium"
          >
            <div className="flex h-6 w-11 items-center rounded-full bg-zinc-300 p-0.5 transition-colors group-data-[selected]:bg-[#007aff] dark:bg-zinc-700 dark:group-data-[selected]:bg-[#0a84ff]">
              <span className="h-5 w-5 rounded-full bg-white shadow transition-transform group-data-[selected]:translate-x-5" />
            </div>
            <span>Sertakan katalog & promo real-time</span>
          </Switch>

          <Switch
            isSelected={enableTools}
            onChange={setEnableTools}
            className="group inline-flex cursor-pointer items-center gap-2.5 text-xs font-medium"
          >
            <div className="flex h-6 w-11 items-center rounded-full bg-zinc-300 p-0.5 transition-colors group-data-[selected]:bg-[#007aff] dark:bg-zinc-700 dark:group-data-[selected]:bg-[#0a84ff]">
              <span className="h-5 w-5 rounded-full bg-white shadow transition-transform group-data-[selected]:translate-x-5" />
            </div>
            <span>Aktifkan Tool Cek Stok, Promo & Booking</span>
          </Switch>
        </div>

        <Button
          type="button"
          onPress={() => setMessages([])}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset Percakapan</span>
        </Button>
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white p-4 space-y-4 dark:border-zinc-800 dark:bg-[#1c1c1e]">
        <div className="min-h-64 max-h-[460px] space-y-3 overflow-y-auto pr-1">
          {messages.length === 0 && (
            <div className="flex h-56 flex-col items-center justify-center text-center text-xs text-zinc-500 dark:text-zinc-400">
              <p className="font-medium text-zinc-700 dark:text-zinc-200">
                Simulasi Balasan WhatsApp AI
              </p>
              <p className="mt-1 max-w-md">
                Ketik pertanyaan layaknya calon penyewa untuk menguji aturan .md, data katalog real-time, serta rotasi failover 10 kunci API Gemini ({modelName ?? "Model belum diatur"}).
              </p>
            </div>
          )}

          {messages.map((msg, idx) => (
            <div
              key={idx}
              className={
                msg.role === "user"
                  ? "ml-auto max-w-xl rounded-2xl bg-[#007aff] px-4 py-3 text-xs text-white dark:bg-[#0a84ff]"
                  : "mr-auto max-w-2xl rounded-2xl border border-zinc-200 bg-[#f5f5f7] px-4 py-3 text-xs text-zinc-900 dark:border-zinc-800 dark:bg-black dark:text-zinc-100"
              }
            >
              <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
              {msg.meta && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-zinc-200 pt-2 font-mono text-[10px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <span>{msg.meta.modelName}</span>
                  <span>·</span>
                  <span>
                    Slot #{msg.meta.slotOrder} ({msg.meta.keyLabel})
                  </span>
                  <span>·</span>
                  <span className="tabular-nums">{msg.meta.latencyMs} ms</span>
                  {msg.meta.failoverCount > 0 && (
                    <>
                      <span>·</span>
                      <span className="text-amber-600 dark:text-amber-400">
                        {msg.meta.failoverCount}x failover
                      </span>
                    </>
                  )}
                  {msg.meta.toolsUsed.length > 0 && (
                    <>
                      <span>·</span>
                      <span className="text-[#007aff] dark:text-[#0a84ff]">
                        Tools: {msg.meta.toolsUsed.join(", ")}
                      </span>
                    </>
                  )}
                  {msg.meta.promptTokens !== null &&
                    msg.meta.completionTokens !== null && (
                      <>
                        <span>·</span>
                        <span className="tabular-nums">
                          {msg.meta.promptTokens}+{msg.meta.completionTokens} tok
                        </span>
                      </>
                    )}
                </div>
              )}
            </div>
          ))}
        </div>

        <form onSubmit={handleSend} className="flex gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <input
            type="text"
            required
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="Mis. Kak, iPhone 15 Pro di Purwokerto buat 24 jam kena berapa dan promo apa yang aktif?"
            className="flex-1 rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2.5 text-xs focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black"
          />
          <Button
            type="submit"
            isDisabled={sending}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[#007aff] px-4 py-2.5 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{sending ? "Memproses..." : "Kirim Uji"}</span>
          </Button>
        </form>
      </div>
    </div>
  );
}
