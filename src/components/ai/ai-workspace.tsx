"use client";

import { Activity, BookOpenText, Settings2, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "react-aria-components";
import type { AiKeySlotView } from "@/services/ai-keys.service";
import type { KnowledgeDocView } from "@/services/ai-knowledge.service";
import type { AiLogView, GeminiConfigView } from "@/services/gemini.service";
import { FailoverLogsTab } from "./failover-logs-tab";
import { KnowledgeTab } from "./knowledge-tab";
import { PlaygroundTab } from "./playground-tab";

interface AiWorkspaceProps {
  initialConfig: GeminiConfigView;
  initialSlots: AiKeySlotView[];
  initialDocs: KnowledgeDocView[];
  initialLogs: AiLogView[];
}

type AiTabKey = "knowledge" | "playground" | "logs";

export function AiWorkspace({
  initialConfig,
  initialSlots,
  initialDocs,
  initialLogs,
}: AiWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<AiTabKey>("knowledge");
  const [slots, setSlots] = useState(initialSlots);
  const [docs, setDocs] = useState(initialDocs);
  const [logs, setLogs] = useState(initialLogs);
  const [notice, setNotice] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  const activeKeyCount = slots.filter(
    (slot) => slot.isConfigured && slot.isActive
  ).length;
  const activeDocCount = docs.filter((doc) => doc.isActive).length;

  function notify(type: "ok" | "error", text: string) {
    setNotice({ type, text });
  }

  return (
    <div className="space-y-5">
      {notice && (
        <p
          className={
            notice.type === "error"
              ? "rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
              : "rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
          }
        >
          {notice.text}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:rounded-2xl sm:p-3.5">
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Model</p>
          <p className="mt-1 truncate font-mono text-xs font-semibold sm:text-sm">
            {initialConfig.modelName ?? "Belum Diatur"}
          </p>
          <Link
            href="/settings/ai"
            className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-[#007aff] dark:text-[#0a84ff]"
          >
            <Settings2 className="h-3 w-3" />
            <span>Ubah</span>
          </Link>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:rounded-2xl sm:p-3.5">
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            API Key Aktif
          </p>
          <p className="mt-1 text-base font-semibold tabular-nums sm:text-lg">
            {activeKeyCount} / 10
          </p>
          <p className="mt-0.5 text-[10px] text-zinc-500 dark:text-zinc-400 sm:text-[11px]">
            Failover otomatis
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:rounded-2xl sm:p-3.5">
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Rules .md
          </p>
          <p className="mt-1 text-base font-semibold tabular-nums sm:text-lg">
            {activeDocCount} aktif
          </p>
          <p className="mt-0.5 text-[10px] text-zinc-500 dark:text-zinc-400 sm:text-[11px]">
            Total {docs.length} file
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:rounded-2xl sm:p-3.5">
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Auto-Reply WA
          </p>
          <p className="mt-1 text-xs font-semibold sm:text-sm">
            {initialConfig.autoReplyEnabled ? "Aktif" : "Nonaktif"}
          </p>
          <Link
            href="/settings/ai"
            className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-[#007aff] dark:text-[#0a84ff]"
          >
            <span>Atur</span>
          </Link>
        </div>
      </div>

      <div className="flex w-full gap-1 overflow-x-auto rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:inline-flex sm:w-auto">
        <Button
          type="button"
          onPress={() => setActiveTab("knowledge")}
          className={
            activeTab === "knowledge"
              ? "inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-zinc-900 px-3 py-1.5 text-[11px] font-medium text-white dark:bg-zinc-100 dark:text-zinc-950 sm:text-xs"
              : "inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800 sm:text-xs"
          }
        >
          <BookOpenText className="h-3.5 w-3.5" />
          <span>Rules (.md)</span>
        </Button>

        <Button
          type="button"
          onPress={() => setActiveTab("playground")}
          className={
            activeTab === "playground"
              ? "inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-zinc-900 px-3 py-1.5 text-[11px] font-medium text-white dark:bg-zinc-100 dark:text-zinc-950 sm:text-xs"
              : "inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800 sm:text-xs"
          }
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Uji AI</span>
        </Button>

        <Button
          type="button"
          onPress={() => setActiveTab("logs")}
          className={
            activeTab === "logs"
              ? "inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-zinc-900 px-3 py-1.5 text-[11px] font-medium text-white dark:bg-zinc-100 dark:text-zinc-950 sm:text-xs"
              : "inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800 sm:text-xs"
          }
        >
          <Activity className="h-3.5 w-3.5" />
          <span>Log & 10 Key</span>
        </Button>
      </div>

      {activeTab === "knowledge" && (
        <KnowledgeTab docs={docs} onDocsChange={setDocs} onNotify={notify} />
      )}

      {activeTab === "playground" && (
        <PlaygroundTab
          modelName={initialConfig.modelName}
          onTelemetryUpdate={(nextSlots, nextLogs) => {
            setSlots(nextSlots);
            setLogs(nextLogs);
          }}
          onNotify={notify}
        />
      )}

      {activeTab === "logs" && (
        <FailoverLogsTab
          slots={slots}
          logs={logs}
          onSlotsChange={setSlots}
          onNotify={notify}
        />
      )}
    </div>
  );
}
