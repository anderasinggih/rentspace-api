"use client";

import { Check } from "lucide-react";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import {
  LANDING_PATH_OPTIONS,
  PERMISSION_GROUPS,
  type PermissionKey,
} from "@/lib/rbac";
import type {
  AdminUserPreferencesView,
  ChatFontSize,
  DefaultDashboardTimeframe,
  TableDensity,
  ThemePreference,
} from "@/services/admin-preference.service";

interface MyPreferencesPanelProps {
  initialPreferences: AdminUserPreferencesView;
  branches: Array<{ id: number; name: string }>;
  roleName: string;
  permissions: PermissionKey[];
}

const FONT_SIZE_OPTIONS: Array<{ id: ChatFontSize; label: string }> = [
  { id: "xs", label: "Kecil" },
  { id: "sm", label: "Standar" },
  { id: "md", label: "Besar" },
  { id: "lg", label: "Ekstra" },
];

const THEME_OPTIONS: Array<{ id: ThemePreference; label: string }> = [
  { id: "system", label: "Ikuti Default" },
  { id: "dark", label: "Mode Gelap" },
  { id: "light", label: "Mode Terang" },
];

const TIMEFRAME_OPTIONS: Array<{
  id: DefaultDashboardTimeframe;
  label: string;
}> = [
  { id: "7d", label: "7 Hari" },
  { id: "30d", label: "30 Hari" },
  { id: "90d", label: "90 Hari" },
  { id: "mtd", label: "Bulan Ini" },
  { id: "1y", label: "1 Tahun" },
];

const DENSITY_OPTIONS: Array<{ id: TableDensity; label: string }> = [
  { id: "comfortable", label: "Nyaman" },
  { id: "compact", label: "Ringkas" },
];

export function MyPreferencesPanel({
  initialPreferences,
  branches,
  roleName,
  permissions,
}: MyPreferencesPanelProps) {
  const [chatFontSize, setChatFontSize] = useState<ChatFontSize>(
    initialPreferences.chatFontSize
  );
  const [themePreference, setThemePreference] = useState<ThemePreference>(
    initialPreferences.themePreference
  );
  const [defaultDashboardTimeframe, setDefaultDashboardTimeframe] =
    useState<DefaultDashboardTimeframe>(
      initialPreferences.defaultDashboardTimeframe
    );
  const [defaultBranchId, setDefaultBranchId] = useState<string>(
    initialPreferences.defaultBranchId
      ? String(initialPreferences.defaultBranchId)
      : ""
  );
  const [defaultLandingPath, setDefaultLandingPath] = useState<string>(
    initialPreferences.defaultLandingPath
  );
  const [tableDensity, setTableDensity] = useState<TableDensity>(
    initialPreferences.tableDensity
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  const allowedLandingOptions = LANDING_PATH_OPTIONS.filter(
    (opt) => opt.permission === null || permissions.includes(opt.permission)
  );

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/admin/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chatFontSize,
          themePreference,
          defaultDashboardTimeframe,
          defaultBranchId: defaultBranchId ? Number(defaultBranchId) : null,
          defaultLandingPath,
          tableDensity,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setFeedback({
          type: "error",
          text: data.error ?? "Gagal menyimpan preferensi akun.",
        });
        return;
      }

      if (themePreference === "dark" || themePreference === "light") {
        document.documentElement.classList.remove("dark", "light");
        document.documentElement.classList.add(themePreference);
      }
      setFeedback({
        type: "ok",
        text: "Preferensi pribadi untuk akun ini berhasil disimpan.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleSave}
        className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:p-5"
      >
        <div className="border-b border-zinc-200 pb-3 dark:border-zinc-800">
          <h2 className="text-sm font-semibold">
            Preferensi Pribadi (Per Akun)
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Setelan ini tersimpan khusus untuk akun Anda dan tidak memengaruhi
            akun admin atau staff lain.
          </p>
        </div>

        {feedback && (
          <p
            className={
              feedback.type === "error"
                ? "rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
                : "rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
            }
          >
            {feedback.text}
          </p>
        )}

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-700 dark:text-zinc-200">
            Ukuran Teks Chat WhatsApp
          </label>
          <div className="grid grid-cols-4 gap-1.5 sm:max-w-md">
            {FONT_SIZE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setChatFontSize(opt.id)}
                className={
                  chatFontSize === opt.id
                    ? "cursor-pointer rounded-xl bg-zinc-900 px-3 py-2 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "cursor-pointer rounded-xl bg-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                }
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-700 dark:text-zinc-200">
            Tema Tampilan Akun
          </label>
          <div className="grid grid-cols-3 gap-1.5 sm:max-w-md">
            {THEME_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setThemePreference(opt.id)}
                className={
                  themePreference === opt.id
                    ? "cursor-pointer rounded-xl bg-zinc-900 px-3 py-2 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "cursor-pointer rounded-xl bg-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                }
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-200">
              Timeframe Default Dashboard
            </label>
            <select
              value={defaultDashboardTimeframe}
              onChange={(event) =>
                setDefaultDashboardTimeframe(
                  event.target.value as DefaultDashboardTimeframe
                )
              }
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            >
              {TIMEFRAME_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-200">
              Cabang Default (Dashboard, Monitoring, Keuangan)
            </label>
            <select
              value={defaultBranchId}
              onChange={(event) => setDefaultBranchId(event.target.value)}
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            >
              <option value="">Semua Cabang</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-200">
              Halaman Awal Setelah Login
            </label>
            <select
              value={defaultLandingPath}
              onChange={(event) => setDefaultLandingPath(event.target.value)}
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            >
              {allowedLandingOptions.map((opt) => (
                <option key={opt.path} value={opt.path}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-200">
              Kepadatan Daftar & Tabel
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {DENSITY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTableDensity(opt.id)}
                  className={
                    tableDensity === opt.id
                      ? "cursor-pointer rounded-xl bg-zinc-900 px-3 py-2 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                      : "cursor-pointer rounded-xl bg-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                  }
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex justify-end border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <Button
            type="submit"
            isDisabled={saving}
            className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-semibold text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
          >
            {saving ? "Menyimpan..." : "Simpan Preferensi"}
          </Button>
        </div>
      </form>

      <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:p-5">
        <div className="flex items-center justify-between gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800">
          <div>
            <h2 className="text-sm font-semibold">Hak Akses Role Anda</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Role aktif: <strong className="text-zinc-900 dark:text-zinc-100">{roleName}</strong>
            </p>
          </div>
          <span className="font-mono text-xs text-zinc-500 tabular-nums">
            {permissions.length} izin aktif
          </span>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {PERMISSION_GROUPS.map((group) => {
            const granted = group.permissions.filter((p) =>
              permissions.includes(p.key)
            );
            if (granted.length === 0) {
              return null;
            }
            return (
              <div
                key={group.id}
                className="rounded-xl bg-[#f5f5f7] p-3 text-xs dark:bg-black"
              >
                <p className="font-semibold text-zinc-800 dark:text-zinc-200">
                  {group.label}
                </p>
                <ul className="mt-1.5 space-y-1 text-[11px] text-zinc-600 dark:text-zinc-400">
                  {granted.map((perm) => (
                    <li key={perm.key} className="flex items-center gap-1.5">
                      <Check className="h-3 w-3 shrink-0 text-emerald-500" />
                      <span>{perm.label}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
