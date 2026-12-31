"use client";

import { useState } from "react";
import { Tab, TabList, TabPanel, Tabs } from "react-aria-components";
import { BranchesTab } from "./branches-tab";
import { MaintenancesTab } from "./maintenances-tab";
import { ModelsTiersTab } from "./models-tiers-tab";
import type { UnitsOverviewDto } from "./types";
import { UnitsInventoryTab } from "./units-inventory-tab";

interface UnitsWorkspaceProps {
  initialData: UnitsOverviewDto;
}

export function UnitsWorkspace({ initialData }: UnitsWorkspaceProps) {
  const [overrideData, setOverrideData] = useState<{
    base: UnitsOverviewDto;
    value: UnitsOverviewDto;
  } | null>(null);
  const data =
    overrideData && overrideData.base === initialData
      ? overrideData.value
      : initialData;
  const setData = (next: UnitsOverviewDto) =>
    setOverrideData({ base: initialData, value: next });
  const [message, setMessage] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  async function refreshOverview() {
    const response = await fetch("/api/units/overview");
    if (!response.ok) {
      return;
    }
    const fresh = (await response.json()) as UnitsOverviewDto;
    setData(fresh);
  }

  function handleNotify(type: "ok" | "error", text: string) {
    setMessage({ type, text });
  }

  return (
    <div className="space-y-5">
      {message && (
        <p
          className={
            message.type === "error"
              ? "rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
              : "rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
          }
        >
          {message.text}
        </p>
      )}

      <Tabs defaultSelectedKey="inventory" className="space-y-4">
        <TabList
          aria-label="Manajemen unit dan cabang"
          className="flex w-full gap-1 overflow-x-auto rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:inline-flex sm:w-auto"
        >
          <Tab
            id="inventory"
            className="shrink-0 cursor-pointer whitespace-nowrap rounded-lg px-3 py-1.5 text-[11px] font-medium text-zinc-600 outline-none transition-colors data-[selected]:bg-zinc-900 data-[selected]:text-white dark:text-zinc-300 dark:data-[selected]:bg-zinc-100 dark:data-[selected]:text-zinc-950 sm:text-xs"
          >
            Unit ({data.units.length})
          </Tab>
          <Tab
            id="models"
            className="shrink-0 cursor-pointer whitespace-nowrap rounded-lg px-3 py-1.5 text-[11px] font-medium text-zinc-600 outline-none transition-colors data-[selected]:bg-zinc-900 data-[selected]:text-white dark:text-zinc-300 dark:data-[selected]:bg-zinc-100 dark:data-[selected]:text-zinc-950 sm:text-xs"
          >
            Model & Tarif ({data.models.length})
          </Tab>
          <Tab
            id="branches"
            className="shrink-0 cursor-pointer whitespace-nowrap rounded-lg px-3 py-1.5 text-[11px] font-medium text-zinc-600 outline-none transition-colors data-[selected]:bg-zinc-900 data-[selected]:text-white dark:text-zinc-300 dark:data-[selected]:bg-zinc-100 dark:data-[selected]:text-zinc-950 sm:text-xs"
          >
            Cabang ({data.branches.length})
          </Tab>
          <Tab
            id="maintenances"
            className="shrink-0 cursor-pointer whitespace-nowrap rounded-lg px-3 py-1.5 text-[11px] font-medium text-zinc-600 outline-none transition-colors data-[selected]:bg-zinc-900 data-[selected]:text-white dark:text-zinc-300 dark:data-[selected]:bg-zinc-100 dark:data-[selected]:text-zinc-950 sm:text-xs"
          >
            Servis ({data.maintenances.length})
          </Tab>
        </TabList>

        <TabPanel id="inventory" className="outline-none">
          <UnitsInventoryTab
            units={data.units}
            branches={data.branches}
            models={data.models}
            onRefresh={refreshOverview}
            onNotify={handleNotify}
          />
        </TabPanel>

        <TabPanel id="models" className="outline-none">
          <ModelsTiersTab
            categories={data.categories}
            models={data.models}
            branches={data.branches}
            onRefresh={refreshOverview}
            onNotify={handleNotify}
          />
        </TabPanel>

        <TabPanel id="branches" className="outline-none">
          <BranchesTab
            branches={data.branches}
            onRefresh={refreshOverview}
            onNotify={handleNotify}
          />
        </TabPanel>

        <TabPanel id="maintenances" className="outline-none">
          <MaintenancesTab
            units={data.units}
            maintenances={data.maintenances}
            onRefresh={refreshOverview}
            onNotify={handleNotify}
          />
        </TabPanel>
      </Tabs>
    </div>
  );
}
