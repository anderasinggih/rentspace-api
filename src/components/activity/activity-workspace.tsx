"use client";

import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "react-aria-components";
import {
  FilterDateInput,
  FilterSearchInput,
  FilterSelect,
} from "@/components/ui/filter-controls";
import {
  ACTIVITY_MODULES,
  getActivityModuleMeta,
  groupActivitiesByDate,
  type ActivityFeedItem,
} from "@/lib/activity";
import { CRM_STATUS_TONE_BADGE } from "@/lib/crm-level";
import type { ActivityFeedResponse } from "@/services/activity.service";

interface ActivityWorkspaceProps {
  initialData: ActivityFeedResponse;
}

const ACTOR_LABEL: Record<ActivityFeedItem["actorType"], string> = {
  admin: "Admin",
  ai: "Gemini AI",
  system: "Sistem",
};

function formatTimeHm(iso: string, timeZone: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) {
    return "--:--";
  }
  return new Intl.DateTimeFormat("id-ID", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(dt);
}

export function ActivityWorkspace({ initialData }: ActivityWorkspaceProps) {
  const [data, setData] = useState<ActivityFeedResponse>(initialData);
  const [items, setItems] = useState<ActivityFeedItem[]>(initialData.items);
  const [moduleFilter, setModuleFilter] = useState("all");
  const [actorFilter, setActorFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});
  const [errorText, setErrorText] = useState<string | null>(null);

  async function fetchActivities(
    next: {
      module?: string;
      actorType?: string;
      search?: string;
      startDate?: string;
      endDate?: string;
      page?: number;
    },
    append = false
  ) {
    if (append) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }
    setErrorText(null);
    try {
      const qs = new URLSearchParams();
      const mod = next.module ?? moduleFilter;
      const act = next.actorType ?? actorFilter;
      const q = next.search ?? search;
      const sd = next.startDate ?? startDate;
      const ed = next.endDate ?? endDate;
      const pg = next.page ?? 1;

      if (mod !== "all") {
        qs.set("module", mod);
      }
      if (act !== "all") {
        qs.set("actorType", act);
      }
      if (q.trim()) {
        qs.set("search", q.trim());
      }
      if (sd) {
        qs.set("startDate", sd);
      }
      if (ed) {
        qs.set("endDate", ed);
      }
      qs.set("page", String(pg));
      qs.set("limit", "40");

      const response = await fetch(`/api/activity?${qs.toString()}`, {
        cache: "no-store",
      });
      const payload = (await response.json()) as ActivityFeedResponse & {
        error?: string;
      };
      if (!response.ok) {
        setErrorText(payload.error ?? "Gagal memuat riwayat aktivitas.");
        return;
      }
      setData(payload);
      setItems((prev) => (append ? [...prev, ...payload.items] : payload.items));
    } catch {
      setErrorText("Koneksi terputus saat memuat aktivitas.");
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }

  function toggleExpand(id: number) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function handleResetFilters() {
    setModuleFilter("all");
    setActorFilter("all");
    setSearch("");
    setStartDate("");
    setEndDate("");
    void fetchActivities({
      module: "all",
      actorType: "all",
      search: "",
      startDate: "",
      endDate: "",
      page: 1,
    });
  }

  const hasActiveFilter =
    moduleFilter !== "all" ||
    actorFilter !== "all" ||
    search.trim().length > 0 ||
    startDate.length > 0 ||
    endDate.length > 0;

  const grouped = groupActivitiesByDate(items, data.timeZone);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-x-6 gap-y-3 border-b border-zinc-200/90 pb-4 dark:border-zinc-800/90 lg:grid-cols-4">
        <div className="min-w-0">
          <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
            Total Log
          </p>
          <p className="mt-0.5 truncate text-xl font-bold tabular-nums">
            {data.summary.totalFiltered}
          </p>
        </div>
        <div className="min-w-0">
          <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
            Hari Ini
          </p>
          <p className="mt-0.5 truncate text-xl font-bold tabular-nums text-[#007aff] dark:text-[#0a84ff]">
            {data.summary.todayCount}
          </p>
        </div>
        <div className="min-w-0">
          <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
            Admin
          </p>
          <p className="mt-0.5 truncate text-xl font-bold tabular-nums">
            {data.summary.adminCount}
          </p>
        </div>
        <div className="min-w-0">
          <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
            AI & Sistem
          </p>
          <p className="mt-0.5 truncate text-xl font-bold tabular-nums">
            {data.summary.aiSystemCount}
          </p>
        </div>
      </div>

      {errorText && (
        <p className="rounded-xl bg-red-500/12 px-3.5 py-2.5 text-xs font-medium text-red-600 dark:text-red-400">
          {errorText}
        </p>
      )}

      <div className="space-y-4">
        <div className="space-y-2.5 border-b border-zinc-200/90 pb-4 dark:border-zinc-800/90">
          <div className="flex items-center gap-2">
            <FilterSearchInput
              value={search}
              onChange={(event) => {
                const value = event.target.value;
                setSearch(value);
                void fetchActivities({ search: value, page: 1 });
              }}
              placeholder="Cari aktivitas..."
              className="min-w-0 flex-1 sm:max-w-xs"
            />
            <Button
              type="button"
              isDisabled={loading}
              onPress={() => {
                void fetchActivities({ page: 1 });
              }}
              className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-zinc-900 px-3 text-xs font-semibold text-white transition-opacity hover:opacity-90 data-[disabled]:opacity-50 dark:bg-zinc-100 dark:text-zinc-950"
            >
              <RefreshCw
                className={loading ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"}
              />
              <span>Refresh</span>
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-end">
            <FilterSelect
              aria-label="Filter modul aktivitas"
              value={moduleFilter}
              onChange={(event) => {
                const value = event.target.value;
                setModuleFilter(value);
                void fetchActivities({ module: value, page: 1 });
              }}
            >
              <option value="all">Semua Modul</option>
              {ACTIVITY_MODULES.map((mod) => (
                <option key={mod.code} value={mod.code}>
                  {mod.label}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect
              aria-label="Filter pelaku aktivitas"
              value={actorFilter}
              onChange={(event) => {
                const value = event.target.value;
                setActorFilter(value);
                void fetchActivities({ actorType: value, page: 1 });
              }}
            >
              <option value="all">Semua Pelaku</option>
              <option value="admin">Admin</option>
              <option value="ai">Gemini AI</option>
              <option value="system">Sistem</option>
            </FilterSelect>

            <div className="flex min-w-0 flex-col gap-1">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Dari
              </label>
              <FilterDateInput
                aria-label="Tanggal mulai"
                value={startDate}
                className="w-full min-w-0 sm:w-auto"
                onChange={(event) => {
                  const value = event.target.value;
                  setStartDate(value);
                  void fetchActivities({ startDate: value, page: 1 });
                }}
              />
            </div>

            <div className="flex min-w-0 flex-col gap-1">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Sampai
              </label>
              <FilterDateInput
                aria-label="Tanggal selesai"
                value={endDate}
                className="w-full min-w-0 sm:w-auto"
                onChange={(event) => {
                  const value = event.target.value;
                  setEndDate(value);
                  void fetchActivities({ endDate: value, page: 1 });
                }}
              />
            </div>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="col-span-2 h-8 cursor-pointer rounded-xl bg-zinc-200 px-3 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700 sm:col-span-1"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {grouped.length === 0 ? (
          <p className="px-4 py-12 text-center text-xs text-zinc-500 dark:text-zinc-400">
            Belum ada riwayat aktivitas yang sesuai filter.
          </p>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {grouped.map((group) => (
              <section key={group.dateKey}>
                <div className="flex items-center justify-between bg-[#f5f5f7] px-4 py-2 text-[11px] font-semibold text-zinc-500 dark:bg-black/60 dark:text-zinc-400">
                  <span>{group.dateLabel}</span>
                  <span className="tabular-nums">{group.items.length}</span>
                </div>

                <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
                  {group.items.map((item) => {
                    const modMeta = getActivityModuleMeta(item.module);
                    const isExpanded = Boolean(expandedIds[item.id]);
                    return (
                      <div key={item.id} className="px-4 py-3 text-xs">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-[11px] tabular-nums text-zinc-400">
                                {formatTimeHm(item.createdAt, data.timeZone)}
                              </span>
                              <span
                                className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${CRM_STATUS_TONE_BADGE[modMeta.tone]}`}
                              >
                                {modMeta.label}
                              </span>
                              <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                                {ACTOR_LABEL[item.actorType]} · {item.actorName}
                              </span>
                            </div>

                            <p className="text-xs leading-relaxed text-zinc-900 dark:text-zinc-100">
                              {item.summary}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            {item.entityHref && (
                              <Link
                                href={item.entityHref}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#007aff] px-2.5 py-1 text-[11px] font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff]"
                              >
                                <span className="max-w-[140px] truncate">
                                  {item.entityLabel ?? "Buka"}
                                </span>
                                <ExternalLink className="h-3 w-3 shrink-0" />
                              </Link>
                            )}

                            {item.changes.length > 0 && (
                              <button
                                type="button"
                                onClick={() => toggleExpand(item.id)}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-zinc-200 px-2.5 py-1 text-[11px] font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                              >
                                <span>Detail ({item.changes.length})</span>
                                {isExpanded ? (
                                  <ChevronUp className="h-3 w-3" />
                                ) : (
                                  <ChevronDown className="h-3 w-3" />
                                )}
                              </button>
                            )}
                          </div>
                        </div>

                        {isExpanded && item.changes.length > 0 && (
                          <div className="mt-2.5 space-y-1.5 rounded-xl bg-[#f5f5f7] p-2.5 text-[11px] dark:bg-black">
                            {item.changes.map((chg) => (
                              <div
                                key={chg.field}
                                className="flex flex-wrap items-center gap-1.5"
                              >
                                <span className="font-medium text-zinc-600 dark:text-zinc-400">
                                  {chg.label}:
                                </span>
                                <span className="rounded bg-zinc-200/80 px-1.5 py-0.5 text-zinc-600 line-through dark:bg-zinc-800 dark:text-zinc-400">
                                  {chg.before}
                                </span>
                                <ArrowRight className="h-3 w-3 shrink-0 text-zinc-400" />
                                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-medium text-emerald-700 dark:text-emerald-300">
                                  {chg.after}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}

        {data.hasMore && (
          <div className="border-t border-zinc-200 p-3 text-center dark:border-zinc-800">
            <Button
              type="button"
              isDisabled={loadingMore}
              onPress={() => {
                void fetchActivities({ page: data.page + 1 }, true);
              }}
              className="cursor-pointer rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 data-[disabled]:opacity-50 dark:bg-zinc-100 dark:text-zinc-950"
            >
              {loadingMore ? "Memuat..." : "Muat Lebih Banyak"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
