"use client";

import { CalendarClock, CheckCircle2, LogIn, LogOut } from "lucide-react";
import { useState } from "react";
import { IosSpinner } from "@/components/ui/ios-spinner";
import {
  DAY_NAMES_ID,
  DAY_ORDER_MON_FIRST,
  formatMinutesCompact,
  type AttendanceStatus,
} from "@/lib/attendance";
import type {
  AttendanceWorkspaceData,
  EmployeeDayScheduleView,
  EmployeeScheduleDirectoryItem,
} from "@/services/attendance.service";
import { ScheduleEditorSheet } from "./schedule-editor-sheet";

interface AttendanceWorkspaceProps {
  initialData: AttendanceWorkspaceData;
  canManage: boolean;
}

type ActiveTab = "daily" | "recap" | "schedules";

function formatClockTime(iso: string | null, timeZone: string): string {
  if (!iso) {
    return "—";
  }
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) {
    return "—";
  }
  return new Intl.DateTimeFormat("id-ID", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(dt);
}

function formatWorkDate(workDate: string): string {
  const dt = new Date(`${workDate}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) {
    return workDate;
  }
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(dt);
}

function formatLongDate(workDate: string): string {
  const dt = new Date(`${workDate}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) {
    return workDate;
  }
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(dt);
}

function renderStatusLabel(status: AttendanceStatus, lateMinutes: number) {
  if (status === "on_time") {
    return (
      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
        Tepat Waktu
      </span>
    );
  }
  if (status === "late") {
    return (
      <span className="text-xs font-semibold text-red-600 dark:text-red-400">
        Telat {formatMinutesCompact(lateMinutes)}
      </span>
    );
  }
  if (status === "leave") {
    return (
      <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
        Izin
      </span>
    );
  }
  return (
    <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
      Di Luar Jadwal
    </span>
  );
}

function summarizeEmployeeSchedules(
  schedules: EmployeeDayScheduleView[]
): string {
  if (schedules.length === 0) {
    return "Belum diatur";
  }
  const map = new Map(schedules.map((s) => [s.dayOfWeek, s]));
  const working: string[] = [];
  const offDays: string[] = [];

  for (const day of DAY_ORDER_MON_FIRST) {
    const item = map.get(day);
    const shortName = DAY_NAMES_ID[day].slice(0, 3);
    if (!item || item.isOff) {
      offDays.push(shortName);
    } else {
      working.push(`${shortName} ${item.branchCode} ${item.startTime}–${item.endTime}`);
    }
  }

  if (working.length === 0) {
    return "Semua hari libur";
  }
  const firstPattern = map.get(
    DAY_ORDER_MON_FIRST.find((d) => {
      const s = map.get(d);
      return Boolean(s && !s.isOff);
    }) ?? 1
  );
  const allSameShift =
    firstPattern &&
    DAY_ORDER_MON_FIRST.every((d) => {
      const s = map.get(d);
      if (!s || s.isOff) {
        return true;
      }
      return (
        s.branchCode === firstPattern.branchCode &&
        s.startTime === firstPattern.startTime &&
        s.endTime === firstPattern.endTime
      );
    });

  if (allSameShift && firstPattern) {
    const offText =
      offDays.length > 0 ? ` · Libur ${offDays.join(", ")}` : "";
    return `${working.length} hari (${firstPattern.branchCode} ${firstPattern.startTime}–${firstPattern.endTime})${offText}`;
  }

  return working.join(" · ");
}

export function AttendanceWorkspace({
  initialData,
  canManage,
}: AttendanceWorkspaceProps) {
  const [data, setData] = useState<AttendanceWorkspaceData>(initialData);
  const [activeTab, setActiveTab] = useState<ActiveTab>("daily");
  const [monthKey, setMonthKey] = useState(initialData.monthKey);
  const [branchFilter, setBranchFilter] = useState<string>(
    initialData.selectedBranchId ? String(initialData.selectedBranchId) : "all"
  );
  const [clockBranchId, setClockBranchId] = useState<string>(
    initialData.today.defaultBranchId
      ? String(initialData.today.defaultBranchId)
      : ""
  );
  const [clockNotes, setClockNotes] = useState("");
  const [loadingFilter, setLoadingFilter] = useState(false);
  const [submittingClock, setSubmittingClock] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [editingEmployee, setEditingEmployee] =
    useState<EmployeeScheduleDirectoryItem | null>(null);

  async function refreshData(nextMonth: string, nextBranch: string) {
    setLoadingFilter(true);
    setFeedback(null);
    try {
      const qs = new URLSearchParams();
      qs.set("month", nextMonth);
      if (nextBranch !== "all") {
        qs.set("branchId", nextBranch);
      }
      const res = await fetch(`/api/attendance?${qs.toString()}`);
      const payload = (await res.json()) as AttendanceWorkspaceData & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(payload.error || "Gagal memuat absensi.");
      }
      setData(payload);
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal memuat absensi.",
      });
    } finally {
      setLoadingFilter(false);
    }
  }

  async function handleClockAction(action: "clock_in" | "clock_out") {
    setSubmittingClock(true);
    setFeedback(null);
    try {
      const qs = new URLSearchParams();
      qs.set("month", monthKey);
      if (branchFilter !== "all") {
        qs.set("branchId", branchFilter);
      }
      const res = await fetch(`/api/attendance?${qs.toString()}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          branchId:
            action === "clock_in" && clockBranchId
              ? Number(clockBranchId)
              : undefined,
          notes: clockNotes.trim() || undefined,
        }),
      });
      const payload = (await res.json()) as AttendanceWorkspaceData & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(payload.error || "Gagal menyimpan absensi.");
      }
      setData(payload);
      setClockNotes("");
      setFeedback({
        type: "ok",
        text:
          action === "clock_in"
            ? "Absen masuk tercatat."
            : "Absen pulang tercatat.",
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal menyimpan absensi.",
      });
    } finally {
      setSubmittingClock(false);
    }
  }

  const totalPresent = data.records.filter((r) => r.status !== "leave").length;
  const totalOnTime = data.records.filter((r) => r.status === "on_time").length;
  const totalLate = data.records.filter((r) => r.status === "late").length;
  const totalWorkMinutes = data.records.reduce(
    (sum, r) => sum + r.workMinutes,
    0
  );

  const todayRec = data.today.record;
  const todaySched = data.today.schedule;
  const hasClockedIn = Boolean(todayRec?.clockInAt);
  const hasClockedOut = Boolean(todayRec?.clockOutAt);

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-col gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
            Absensi
          </h1>
          <p className="mt-0.5 text-sm text-zinc-500 dark:text-zinc-400">
            {formatLongDate(data.today.workDate)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            aria-label="Filter bulan"
            value={monthKey}
            onChange={(event) => {
              const next = event.target.value;
              setMonthKey(next);
              if (next) {
                void refreshData(next, branchFilter);
              }
            }}
            className="h-9 rounded-lg border border-zinc-300 bg-white px-3 text-xs font-medium text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />

          {data.branches.length > 1 && (
            <select
              aria-label="Filter cabang"
              value={branchFilter}
              onChange={(event) => {
                const next = event.target.value;
                setBranchFilter(next);
                void refreshData(monthKey, next);
              }}
              className="h-9 rounded-lg border border-zinc-300 bg-white px-3 text-xs font-medium text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            >
              <option value="all">Semua Cabang</option>
              {data.branches.map((branch) => (
                <option key={branch.id} value={String(branch.id)}>
                  {branch.code} · {branch.name}
                </option>
              ))}
            </select>
          )}

          {loadingFilter && <IosSpinner size="sm" />}
        </div>
      </header>

      <section className="flex flex-col gap-4 border-b border-zinc-200 pb-6 dark:border-zinc-800 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            Absen Hari Ini
          </p>
          <div className="flex flex-wrap items-baseline gap-2.5">
            {todaySched && !todaySched.isOff ? (
              <p className="text-lg font-bold tracking-tight text-zinc-950 dark:text-white">
                {todaySched.branchCode} · {todaySched.startTime} –{" "}
                {todaySched.endTime}
              </p>
            ) : todaySched?.isOff ? (
              <p className="text-lg font-bold tracking-tight text-zinc-700 dark:text-zinc-300">
                Jadwal Libur
              </p>
            ) : (
              <p className="text-lg font-bold tracking-tight text-zinc-700 dark:text-zinc-300">
                Belum Ada Jadwal Shift
              </p>
            )}
            {todaySched && !todaySched.isOff && (
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Toleransi {todaySched.toleranceMinutes}m
              </span>
            )}
          </div>

          {todayRec && (
            <div className="flex flex-wrap items-center gap-3 text-sm tabular-nums">
              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                {todayRec.branchCode}
              </span>
              <span className="text-zinc-600 dark:text-zinc-300">
                Masuk {formatClockTime(todayRec.clockInAt, data.timeZone)}
              </span>
              {todayRec.clockOutAt && (
                <span className="text-zinc-600 dark:text-zinc-300">
                  Pulang {formatClockTime(todayRec.clockOutAt, data.timeZone)} ·{" "}
                  {formatMinutesCompact(todayRec.workMinutes)}
                </span>
              )}
              {renderStatusLabel(todayRec.status, todayRec.lateMinutes)}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {!hasClockedIn && (
            <>
              {data.branches.length > 1 && (
                <select
                  aria-label="Cabang absen masuk"
                  value={clockBranchId}
                  onChange={(event) => setClockBranchId(event.target.value)}
                  className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-xs font-medium text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                >
                  {data.branches.map((branch) => (
                    <option key={branch.id} value={String(branch.id)}>
                      {branch.code} · {branch.name}
                    </option>
                  ))}
                </select>
              )}
              <input
                type="text"
                placeholder="Catatan (opsional)"
                value={clockNotes}
                onChange={(event) => setClockNotes(event.target.value)}
                maxLength={240}
                className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-xs text-zinc-900 placeholder:text-zinc-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 sm:w-48"
              />
              <button
                type="button"
                disabled={submittingClock || data.branches.length === 0}
                onClick={() => void handleClockAction("clock_in")}
                className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
              >
                {submittingClock ? (
                  <IosSpinner size="sm" />
                ) : (
                  <LogIn className="h-4 w-4" />
                )}
                <span>Absen Masuk</span>
              </button>
            </>
          )}

          {hasClockedIn && !hasClockedOut && (
            <>
              <input
                type="text"
                placeholder="Catatan pulang (opsional)"
                value={clockNotes}
                onChange={(event) => setClockNotes(event.target.value)}
                maxLength={240}
                className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-xs text-zinc-900 placeholder:text-zinc-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 sm:w-48"
              />
              <button
                type="button"
                disabled={submittingClock}
                onClick={() => void handleClockAction("clock_out")}
                className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#007aff] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0066d6] disabled:opacity-50"
              >
                {submittingClock ? (
                  <IosSpinner size="sm" />
                ) : (
                  <LogOut className="h-4 w-4" />
                )}
                <span>Absen Pulang</span>
              </button>
            </>
          )}

          {hasClockedIn && hasClockedOut && todayRec && (
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              <span>
                Selesai · {formatMinutesCompact(todayRec.workMinutes)}
              </span>
            </div>
          )}
        </div>
      </section>

      {feedback && (
        <p
          className={
            feedback.type === "ok"
              ? "text-xs font-semibold text-emerald-600 dark:text-emerald-400"
              : "text-xs font-semibold text-red-600 dark:text-red-400"
          }
        >
          {feedback.text}
        </p>
      )}

      <section className="grid grid-cols-2 gap-6 border-b border-zinc-200 pb-6 dark:border-zinc-800 sm:grid-cols-4">
        <div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Hadir</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-zinc-950 dark:text-white">
            {totalPresent}
          </p>
        </div>
        <div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Tepat Waktu
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {totalOnTime}
          </p>
        </div>
        <div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Terlambat</p>
          <p
            className={
              totalLate > 0
                ? "mt-1 text-2xl font-bold tabular-nums text-red-600 dark:text-red-400"
                : "mt-1 text-2xl font-bold tabular-nums text-zinc-950 dark:text-white"
            }
          >
            {totalLate}
          </p>
        </div>
        <div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Jam Kerja</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-zinc-950 dark:text-white">
            {formatMinutesCompact(totalWorkMinutes)}
          </p>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("daily")}
          className={
            activeTab === "daily"
              ? "cursor-pointer rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white dark:bg-white dark:text-zinc-950"
              : "cursor-pointer rounded-lg bg-zinc-200 px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
          }
        >
          Riwayat Harian ({data.records.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("recap")}
          className={
            activeTab === "recap"
              ? "cursor-pointer rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white dark:bg-white dark:text-zinc-950"
              : "cursor-pointer rounded-lg bg-zinc-200 px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
          }
        >
          Rekap Bulanan ({data.monthlySummary.length})
        </button>

        {canManage && (
          <button
            type="button"
            onClick={() => setActiveTab("schedules")}
            className={
              activeTab === "schedules"
                ? "cursor-pointer rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white dark:bg-white dark:text-zinc-950"
                : "cursor-pointer rounded-lg bg-zinc-200 px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
            }
          >
            Jadwal Karyawan ({data.employees.length})
          </button>
        )}
      </div>

      {activeTab === "daily" && (
        <section>
          {data.records.length === 0 ? (
            <p className="py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
              Belum ada catatan absensi pada periode ini.
            </p>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {data.records.map((rec) => (
                <div
                  key={rec.id}
                  className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-zinc-950 dark:text-white">
                        {rec.userName}
                      </span>
                      <span className="text-xs font-bold tracking-wide text-zinc-600 dark:text-zinc-300">
                        {rec.branchCode}
                      </span>
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        {formatWorkDate(rec.workDate)}
                      </span>
                    </div>
                    {rec.notes && (
                      <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                        {rec.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
                    <span className="font-medium text-zinc-800 dark:text-zinc-200">
                      {formatClockTime(rec.clockInAt, data.timeZone)} –{" "}
                      {formatClockTime(rec.clockOutAt, data.timeZone)}
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400">
                      {rec.clockOutAt
                        ? formatMinutesCompact(rec.workMinutes)
                        : "Aktif"}
                    </span>
                    {renderStatusLabel(rec.status, rec.lateMinutes)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === "recap" && (
        <section className="overflow-x-auto">
          {data.monthlySummary.length === 0 ? (
            <p className="py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
              Belum ada data rekap untuk bulan ini.
            </p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="py-2.5 pr-4 font-semibold">Karyawan</th>
                  <th className="px-3 py-2.5 font-semibold">Hadir</th>
                  <th className="px-3 py-2.5 font-semibold">Tepat Waktu</th>
                  <th className="px-3 py-2.5 font-semibold">Telat</th>
                  <th className="px-3 py-2.5 font-semibold">Total Telat</th>
                  <th className="py-2.5 pl-3 text-right font-semibold">
                    Jam Kerja
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {data.monthlySummary.map((row) => (
                  <tr key={row.userId}>
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-zinc-950 dark:text-white">
                        {row.userName}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {row.roleName}
                      </p>
                    </td>
                    <td className="px-3 py-3 font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                      {row.presentDays}
                    </td>
                    <td className="px-3 py-3 font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {row.onTimeDays}
                    </td>
                    <td
                      className={
                        row.lateDays > 0
                          ? "px-3 py-3 font-semibold tabular-nums text-red-600 dark:text-red-400"
                          : "px-3 py-3 tabular-nums text-zinc-500"
                      }
                    >
                      {row.lateDays}
                    </td>
                    <td
                      className={
                        row.totalLateMinutes > 0
                          ? "px-3 py-3 font-semibold tabular-nums text-red-600 dark:text-red-400"
                          : "px-3 py-3 tabular-nums text-zinc-500"
                      }
                    >
                      {row.totalLateMinutes > 0
                        ? formatMinutesCompact(row.totalLateMinutes)
                        : "—"}
                    </td>
                    <td className="py-3 pl-3 text-right font-semibold tabular-nums text-zinc-950 dark:text-white">
                      {formatMinutesCompact(row.totalWorkMinutes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {activeTab === "schedules" && canManage && (
        <section>
          {data.employees.length === 0 ? (
            <p className="py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
              Tidak ada karyawan dalam cakupan cabang Anda.
            </p>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {data.employees.map((emp) => (
                <div
                  key={emp.userId}
                  className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-zinc-950 dark:text-white">
                        {emp.displayName}
                      </span>
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        {emp.roleName}
                      </span>
                      <span className="text-xs font-bold tracking-wide text-zinc-700 dark:text-zinc-300">
                        {emp.branchScope === "all"
                          ? "ALL"
                          : emp.assignedBranchCodes.join(", ") || "—"}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {summarizeEmployeeSchedules(emp.schedules)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setEditingEmployee(emp)}
                    className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#007aff] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0066d6]"
                  >
                    <CalendarClock className="h-3.5 w-3.5" />
                    <span>Atur Jadwal</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <ScheduleEditorSheet
        employee={editingEmployee}
        branches={data.branches}
        monthKey={monthKey}
        selectedBranchId={data.selectedBranchId}
        onClose={() => setEditingEmployee(null)}
        onSaved={(nextData) => {
          setData(nextData);
          setFeedback({ type: "ok", text: "Jadwal shift berhasil disimpan." });
        }}
      />
    </div>
  );
}
