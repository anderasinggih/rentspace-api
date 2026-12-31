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
              ? "rounded-xl bg-red-500/12 px-4 py-2.5 text-xs font-medium text-red-600 dark:text-red-400"
              : "rounded-xl bg-emerald-500/12 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-400"
          }
        >
          {message.text}
        </p>
      )}

      <Tabs defaultSelectedKey="inventory" className="space-y-4">
        <TabList
          aria-label="Manajemen unit dan cabang"
          className="rp-no-scrollbar flex w-full gap-1.5 overflow-x-auto border-b border-zinc-200/90 pb-3 dark:border-zinc-800/90"
        >
          <Tab
            id="inventory"
            className="shrink-0 cursor-pointer whitespace-nowrap rounded-xl bg-zinc-200/75 px-3 py-1.5 text-xs font-semibold text-zinc-700 outline-none transition-colors data-[selected]:bg-zinc-900 data-[selected]:text-white dark:bg-zinc-900 dark:text-zinc-300 dark:data-[selected]:bg-zinc-100 dark:data-[selected]:text-zinc-950"
          >
            Unit ({data.units.length})
          </Tab>
          <Tab
            id="models"
            className="shrink-0 cursor-pointer whitespace-nowrap rounded-xl bg-zinc-200/75 px-3 py-1.5 text-xs font-semibold text-zinc-700 outline-none transition-colors data-[selected]:bg-zinc-900 data-[selected]:text-white dark:bg-zinc-900 dark:text-zinc-300 dark:data-[selected]:bg-zinc-100 dark:data-[selected]:text-zinc-950"
          >
            Model & Tarif ({data.models.length})
          </Tab>
          <Tab
            id="branches"
            className="shrink-0 cursor-pointer whitespace-nowrap rounded-xl bg-zinc-200/75 px-3 py-1.5 text-xs font-semibold text-zinc-700 outline-none transition-colors data-[selected]:bg-zinc-900 data-[selected]:text-white dark:bg-zinc-900 dark:text-zinc-300 dark:data-[selected]:bg-zinc-100 dark:data-[selected]:text-zinc-950"
          >
            Cabang ({data.branches.length})
          </Tab>
          <Tab
            id="maintenances"
            className="shrink-0 cursor-pointer whitespace-nowrap rounded-xl bg-zinc-200/75 px-3 py-1.5 text-xs font-semibold text-zinc-700 outline-none transition-colors data-[selected]:bg-zinc-900 data-[selected]:text-white dark:bg-zinc-900 dark:text-zinc-300 dark:data-[selected]:bg-zinc-100 dark:data-[selected]:text-zinc-950"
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
