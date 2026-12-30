"use client";

import { FormEvent, useState } from "react";
import { FormSheet } from "@/components/ui/form-sheet";
import { IosSpinner } from "@/components/ui/ios-spinner";
import { DAY_NAMES_ID, DAY_ORDER_MON_FIRST } from "@/lib/attendance";
import type {
  AttendanceBranchOption,
  AttendanceWorkspaceData,
  EmployeeScheduleDirectoryItem,
} from "@/services/attendance.service";

interface ScheduleEditorSheetProps {
  employee: EmployeeScheduleDirectoryItem | null;
  branches: AttendanceBranchOption[];
  monthKey: string;
  selectedBranchId: number | null;
  onClose: () => void;
  onSaved: (nextData: AttendanceWorkspaceData) => void;
}

interface DayDraft {
  dayOfWeek: number;
  branchId: number;
  startTime: string;
  endTime: string;
  isOff: boolean;
  toleranceMinutes: number;
}

function buildInitialDrafts(
  employee: EmployeeScheduleDirectoryItem,
  allowedBranches: AttendanceBranchOption[]
): DayDraft[] {
  const existingMap = new Map(
    employee.schedules.map((item) => [item.dayOfWeek, item])
  );
  const fallbackBranchId = allowedBranches[0]?.id ?? 0;

  return DAY_ORDER_MON_FIRST.map((dayOfWeek) => {
    const found = existingMap.get(dayOfWeek);
    if (found) {
      return {
        dayOfWeek,
        branchId: found.branchId,
        startTime: found.startTime,
        endTime: found.endTime,
        isOff: found.isOff,
        toleranceMinutes: found.toleranceMinutes,
      };
    }
    return {
      dayOfWeek,
      branchId: fallbackBranchId,
      startTime: "09:00",
      endTime: "17:00",
      isOff: dayOfWeek === 0,
      toleranceMinutes: 15,
    };
  });
}

function ScheduleEditorForm({
  employee,
  branches,
  monthKey,
  selectedBranchId,
  onClose,
  onSaved,
}: {
  employee: EmployeeScheduleDirectoryItem;
  branches: AttendanceBranchOption[];
  monthKey: string;
  selectedBranchId: number | null;
  onClose: () => void;
  onSaved: (nextData: AttendanceWorkspaceData) => void;
}) {
  const allowedBranches =
    employee.branchScope === "assigned"
      ? branches.filter((b) => employee.assignedBranchIds.includes(b.id))
      : branches;

  const [days, setDays] = useState<DayDraft[]>(() =>
    buildInitialDrafts(employee, allowedBranches)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function updateDay(dayOfWeek: number, patch: Partial<DayDraft>) {
    setDays((prev) =>
      prev.map((row) =>
        row.dayOfWeek === dayOfWeek ? { ...row, ...patch } : row
      )
    );
  }

  function applyMondayToWeekdays() {
    const monday = days.find((d) => d.dayOfWeek === 1);
    if (!monday) {
      return;
    }
    setDays((prev) =>
      prev.map((row) => {
        if (row.dayOfWeek >= 1 && row.dayOfWeek <= 6) {
          return {
            ...row,
            branchId: monday.branchId,
            startTime: monday.startTime,
            endTime: monday.endTime,
            isOff: monday.isOff,
            toleranceMinutes: monday.toleranceMinutes,
          };
        }
        return row;
      })
    );
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (allowedBranches.length === 0) {
      setError("Karyawan belum memiliki cabang tugas di menu Hak Akses.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/attendance/schedules", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUserId: employee.userId,
          days,
          monthKey,
          branchId: selectedBranchId,
        }),
      });
      const payload = (await response.json()) as AttendanceWorkspaceData & {
        error?: string;
      };
      if (!response.ok) {
        throw new Error(payload.error || "Gagal menyimpan jadwal shift.");
      }
      onSaved(payload);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menyimpan jadwal shift."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800">
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          {employee.roleName} ·{" "}
          {employee.branchScope === "all"
            ? "Semua Cabang"
            : employee.assignedBranchCodes.join(", ") || "Belum ada cabang"}
        </p>
        <button
          type="button"
          onClick={applyMondayToWeekdays}
          className="cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90 dark:bg-zinc-100 dark:text-zinc-950"
        >
          Samakan Senin ke Sen–Sab
        </button>
      </div>

      {error && (
        <p className="rounded-lg bg-red-600/10 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {days.map((row) => (
          <div
            key={row.dayOfWeek}
            className="grid grid-cols-1 gap-2 py-2.5 sm:grid-cols-[88px_72px_1fr_92px_92px_68px] sm:items-center"
          >
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              {DAY_NAMES_ID[row.dayOfWeek]}
            </span>

            <button
              type="button"
              onClick={() => updateDay(row.dayOfWeek, { isOff: !row.isOff })}
              className={
                row.isOff
                  ? "cursor-pointer rounded-lg bg-zinc-200 px-2.5 py-1.5 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                  : "cursor-pointer rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white"
              }
            >
              {row.isOff ? "Libur" : "Masuk"}
            </button>

            <select
              aria-label={`Cabang ${DAY_NAMES_ID[row.dayOfWeek]}`}
              value={row.branchId}
              disabled={row.isOff || allowedBranches.length === 0}
              onChange={(event) =>
                updateDay(row.dayOfWeek, {
                  branchId: Number(event.target.value),
                })
              }
              className="h-8 w-full rounded-lg border border-zinc-300 bg-white px-2 text-xs text-zinc-900 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            >
              {allowedBranches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.code} · {branch.name}
                </option>
              ))}
            </select>

            <input
              type="time"
              aria-label={`Jam masuk ${DAY_NAMES_ID[row.dayOfWeek]}`}
              value={row.startTime}
              disabled={row.isOff}
              onChange={(event) =>
                updateDay(row.dayOfWeek, { startTime: event.target.value })
              }
              className="h-8 rounded-lg border border-zinc-300 bg-white px-2 text-xs tabular-nums text-zinc-900 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />

            <input
              type="time"
              aria-label={`Jam pulang ${DAY_NAMES_ID[row.dayOfWeek]}`}
              value={row.endTime}
              disabled={row.isOff}
              onChange={(event) =>
                updateDay(row.dayOfWeek, { endTime: event.target.value })
              }
              className="h-8 rounded-lg border border-zinc-300 bg-white px-2 text-xs tabular-nums text-zinc-900 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />

            <input
              type="number"
              min={0}
              max={180}
              aria-label={`Toleransi menit ${DAY_NAMES_ID[row.dayOfWeek]}`}
              value={row.toleranceMinutes}
              disabled={row.isOff}
              onChange={(event) =>
                updateDay(row.dayOfWeek, {
                  toleranceMinutes: Math.max(
                    0,
                    Math.min(180, Number(event.target.value) || 0)
                  ),
                })
              }
              title="Toleransi telat (menit)"
              className="h-8 rounded-lg border border-zinc-300 bg-white px-2 text-xs tabular-nums text-zinc-900 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>
        ))}
      </div>

      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
        Kolom paling kanan adalah toleransi telat dalam menit.
      </p>

      <div className="flex items-center justify-end gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className="cursor-pointer rounded-lg bg-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
        >
          Batal
        </button>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#007aff] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0066d6] disabled:opacity-60"
        >
          {saving && <IosSpinner size="sm" />}
          <span>Simpan Jadwal</span>
        </button>
      </div>
    </form>
  );
}

export function ScheduleEditorSheet({
  employee,
  branches,
  monthKey,
  selectedBranchId,
  onClose,
  onSaved,
}: ScheduleEditorSheetProps) {
  return (
    <FormSheet
      isOpen={employee !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      title={employee ? `Atur Jadwal · ${employee.displayName}` : "Atur Jadwal"}
      subtitle="Atur hari kerja, cabang tugas, jam masuk-pulang, dan toleransi telat."
      size="lg"
    >
      {employee && (
        <ScheduleEditorForm
          key={employee.userId}
          employee={employee}
          branches={branches}
          monthKey={monthKey}
          selectedBranchId={selectedBranchId}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
    </FormSheet>
  );
}
