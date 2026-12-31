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
              ? "rounded-xl bg-red-500/12 px-4 py-2.5 text-xs font-medium text-red-600 dark:text-red-400"
              : "rounded-xl bg-emerald-500/12 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-400"
          }
        >
          {notice.text}
        </p>
      )}

      <div className="grid grid-cols-2 gap-x-6 gap-y-3 border-b border-zinc-200/90 pb-4 dark:border-zinc-800/90 md:grid-cols-4">
        <div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Model</p>
          <p className="mt-0.5 truncate font-mono text-sm font-bold">
            {initialConfig.modelName ?? "Belum Diatur"}
          </p>
          <Link
            href="/settings/ai"
            className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#007aff] dark:text-[#0a84ff]"
          >
            <Settings2 className="h-3 w-3" />
            <span>Ubah</span>
          </Link>
        </div>

        <div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            API Key Aktif
          </p>
          <p className="mt-0.5 text-lg font-bold tabular-nums">
            {activeKeyCount} / 10
          </p>
        </div>

        <div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Rules .md
          </p>
          <p className="mt-0.5 text-lg font-bold tabular-nums">
            {activeDocCount} / {docs.length}
          </p>
        </div>

        <div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Auto-Reply WA
          </p>
          <p className="mt-0.5 text-sm font-bold">
            {initialConfig.autoReplyEnabled ? "Aktif" : "Nonaktif"}
          </p>
          <Link
            href="/settings/ai"
            className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#007aff] dark:text-[#0a84ff]"
          >
            <span>Atur</span>
          </Link>
        </div>
      </div>

      <div className="rp-no-scrollbar flex w-full gap-1.5 overflow-x-auto border-b border-zinc-200/90 pb-3 dark:border-zinc-800/90">
        <Button
          type="button"
          onPress={() => setActiveTab("knowledge")}
          className={
            activeTab === "knowledge"
              ? "inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
              : "inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl bg-zinc-200/75 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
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
              ? "inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
              : "inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl bg-zinc-200/75 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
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
              ? "inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
              : "inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl bg-zinc-200/75 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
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
