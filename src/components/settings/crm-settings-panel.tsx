"use client";

import { useState } from "react";
import type { CrmLevelRule, CrmStatusItem } from "@/lib/crm-level";
import type { RentalPurposeItem } from "@/lib/rental-purpose";
import { CrmLevelsTab } from "./crm-levels-tab";
import { CrmPurposesTab } from "./crm-purposes-tab";
import { CrmStatusesTab } from "./crm-statuses-tab";

interface CrmSettingsPanelProps {
  initialStatuses: CrmStatusItem[];
  initialLevels: Array<CrmLevelRule & { id: number }>;
  initialPurposes: RentalPurposeItem[];
  canWrite: boolean;
}

export function CrmSettingsPanel({
  initialStatuses,
  initialLevels,
  initialPurposes,
  canWrite,
}: CrmSettingsPanelProps) {
  const [activeTab, setActiveTab] = useState<
    "levels" | "statuses" | "purposes"
  >("levels");
  const [statuses, setStatuses] = useState(initialStatuses);
  const [levels, setLevels] = useState(initialLevels);
  const [purposes, setPurposes] = useState(initialPurposes);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  function notify(type: "ok" | "error", text: string) {
    setFeedback({ type, text });
  }

  return (
    <div className="space-y-4">
      {feedback && (
        <p
          className={
            feedback.type === "error"
              ? "rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
              : "rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
          }
        >
          {feedback.text}
        </p>
      )}

      <div className="inline-flex rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-[#1c1c1e]">
        <button
          type="button"
          onClick={() => setActiveTab("levels")}
          className={
            activeTab === "levels"
              ? "cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
              : "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400"
          }
        >
          Peringkat Level ({levels.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("statuses")}
          className={
            activeTab === "statuses"
              ? "cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
              : "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400"
          }
        >
          Status CRM ({statuses.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("purposes")}
          className={
            activeTab === "purposes"
              ? "cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
              : "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400"
          }
        >
          Tujuan Sewa ({purposes.length})
        </button>
      </div>

      {activeTab === "levels" && (
        <CrmLevelsTab
          levels={levels}
          canWrite={canWrite}
          onUpdated={setLevels}
          onNotify={notify}
        />
      )}

      {activeTab === "statuses" && (
        <CrmStatusesTab
          statuses={statuses}
          canWrite={canWrite}
          onUpdated={setStatuses}
          onNotify={notify}
        />
      )}

      {activeTab === "purposes" && (
        <CrmPurposesTab
          purposes={purposes}
          canWrite={canWrite}
          onUpdated={setPurposes}
          onNotify={notify}
        />
      )}
    </div>
  );
}
