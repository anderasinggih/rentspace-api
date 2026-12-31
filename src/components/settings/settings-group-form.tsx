"use client";

import { Pencil } from "lucide-react";
import { FormEvent, useState } from "react";
import { Button, Switch } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import type { SettingItemView } from "@/lib/settings";

interface SettingsGroupFormProps {
  items: SettingItemView[];
  canWrite?: boolean;
}

function formatDisplayValue(item: SettingItemView, val: string): string {
  if (item.inputMode === "switch") {
    return val === "1" ? "Aktif" : "Nonaktif";
  }
  if (item.inputMode === "select" && item.options) {
    return item.options.find((opt) => opt.value === val)?.label ?? (val || "—");
  }
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : "—";
}

export function SettingsGroupForm({
  items,
  canWrite = true,
}: SettingsGroupFormProps) {
  const [savedValues, setSavedValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(items.map((item) => [item.settingKey, item.value]))
  );
  const [draftValues, setDraftValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(items.map((item) => [item.settingKey, item.value]))
  );
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function openEditModal() {
    setDraftValues({ ...savedValues });
    setError(null);
    setEditOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFeedback(null);
    setSaving(true);

    try {
      const entries = items.map((item) => ({
        settingKey: item.settingKey,
        value: draftValues[item.settingKey] ?? "",
      }));

      const response = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries }),
      });

      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Gagal menyimpan pengaturan.");
        return;
      }

      setSavedValues({ ...draftValues });
      setEditOpen(false);
      setFeedback("Pengaturan berhasil disimpan.");
    } catch {
      setError("Gagal menghubungi server.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          Konfigurasi Aktif ({items.length})
        </p>
        {canWrite && items.length > 0 && (
          <Button
            type="button"
            onPress={openEditModal}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl bg-[#007aff] px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff]"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>Ubah Pengaturan</span>
          </Button>
        )}
      </div>

      {feedback && (
        <p className="rounded-xl bg-emerald-500/12 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          {feedback}
        </p>
      )}

      <div className="divide-y divide-zinc-200/90 border-y border-zinc-200/90 dark:divide-zinc-800/90 dark:border-zinc-800/90">
        {items.map((item) => {
          const val = savedValues[item.settingKey] ?? "";
          const isSwitch = item.inputMode === "switch";
          const display = formatDisplayValue(item, val);

          return (
            <div
              key={item.settingKey}
              className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6"
            >
              <div className="min-w-0 sm:w-72 sm:shrink-0">
                <p className="text-xs font-semibold text-zinc-950 dark:text-white sm:text-sm">
                  {item.label}
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                  {item.description}
                </p>
              </div>

              <p
                className={`min-w-0 whitespace-pre-wrap break-words text-xs sm:text-right sm:text-sm ${
                  isSwitch
                    ? val === "1"
                      ? "font-semibold text-emerald-600 dark:text-emerald-400"
                      : "font-semibold text-zinc-500 dark:text-zinc-400"
                    : "font-medium tabular-nums text-zinc-800 dark:text-zinc-200"
                }`}
              >
                {display}
              </p>
            </div>
          );
        })}
      </div>

      <FormSheet
        isOpen={editOpen}
        onOpenChange={setEditOpen}
        title="Ubah Pengaturan"
        subtitle="Sesuaikan nilai lalu simpan perubahan."
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <p className="rounded-xl bg-red-500/12 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {items.map((item) => {
              const val = draftValues[item.settingKey] ?? "";
              return (
                <div key={item.settingKey} className="space-y-1.5 py-3 first:pt-0">
                  <label className="block text-xs font-semibold text-zinc-950 dark:text-white">
                    {item.label}
                  </label>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {item.description}
                  </p>

                  {item.inputMode === "switch" ? (
                    <Switch
                      isSelected={val === "1"}
                      onChange={(selected) =>
                        setDraftValues((prev) => ({
                          ...prev,
                          [item.settingKey]: selected ? "1" : "0",
                        }))
                      }
                      className="group inline-flex cursor-pointer items-center gap-3 pt-1 text-xs font-semibold"
                    >
                      <div className="flex h-6 w-11 items-center rounded-full bg-zinc-300 p-0.5 transition-colors group-data-[selected]:bg-[#007aff] dark:bg-zinc-700 dark:group-data-[selected]:bg-[#0a84ff]">
                        <span className="h-5 w-5 rounded-full bg-white shadow transition-transform group-data-[selected]:translate-x-5" />
                      </div>
                      <span>{val === "1" ? "Aktif" : "Nonaktif"}</span>
                    </Switch>
                  ) : item.inputMode === "select" && item.options ? (
                    <select
                      value={val}
                      onChange={(event) =>
                        setDraftValues((prev) => ({
                          ...prev,
                          [item.settingKey]: event.target.value,
                        }))
                      }
                      className="h-9 w-full rounded-xl bg-zinc-200/75 px-3 text-xs text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
                    >
                      {item.options.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  ) : item.inputMode === "textarea" ? (
                    <textarea
                      rows={3}
                      required
                      value={val}
                      onChange={(event) =>
                        setDraftValues((prev) => ({
                          ...prev,
                          [item.settingKey]: event.target.value,
                        }))
                      }
                      className="w-full rounded-xl bg-zinc-200/75 px-3 py-2 text-xs text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
                    />
                  ) : (
                    <input
                      type={item.inputMode === "number" ? "number" : "text"}
                      min={item.inputMode === "number" ? 0 : undefined}
                      required={
                        item.settingKey !== "public_app_url" &&
                        item.settingKey !== "notification_group_jid"
                      }
                      value={val}
                      onChange={(event) =>
                        setDraftValues((prev) => ({
                          ...prev,
                          [item.settingKey]: event.target.value,
                        }))
                      }
                      className="h-9 w-full rounded-xl bg-zinc-200/75 px-3 text-xs tabular-nums text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
                    />
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex justify-end gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
            <Button
              type="button"
              onPress={() => setEditOpen(false)}
              className="cursor-pointer rounded-xl bg-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
            >
              Batal
            </Button>
            <Button
              type="submit"
              isDisabled={saving}
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-semibold text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              {saving ? "Menyimpan..." : "Simpan Perubahan"}
            </Button>
          </div>
        </form>
      </FormSheet>
    </div>
  );
}
