"use client";

import { FormEvent, useState } from "react";
import { Button, Switch } from "react-aria-components";
import type { SettingItemView } from "@/lib/settings";

interface SettingsGroupFormProps {
  items: SettingItemView[];
}

export function SettingsGroupForm({ items }: SettingsGroupFormProps) {
  const [draftValues, setDraftValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(items.map((item) => [item.settingKey, item.value]))
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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

      setFeedback("Perubahan disimpan.");
    } catch {
      setError("Gagal menghubungi server.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
          {error}
        </p>
      )}
      {feedback && (
        <p className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
          {feedback}
        </p>
      )}

      <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:rounded-2xl">
        {items.map((item) => {
          const val = draftValues[item.settingKey] ?? "";
          return (
            <div
              key={item.settingKey}
              className="flex flex-col gap-2 p-3.5 md:flex-row md:items-start md:justify-between md:gap-4 sm:p-4"
            >
              <div className="md:w-72">
                <p className="text-xs font-medium sm:text-sm">{item.label}</p>
                <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                  {item.description}
                </p>
              </div>

              <div className="flex-1 md:max-w-md">
                {item.inputMode === "switch" ? (
                  <Switch
                    isSelected={val === "1"}
                    onChange={(selected) =>
                      setDraftValues((prev) => ({
                        ...prev,
                        [item.settingKey]: selected ? "1" : "0",
                      }))
                    }
                    className="group inline-flex cursor-pointer items-center gap-3 text-xs font-medium"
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
                    className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2.5 text-sm focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black dark:focus:border-[#0a84ff]"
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
                    className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black dark:focus:border-[#0a84ff] sm:text-sm"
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
                    className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs tabular-nums focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black dark:focus:border-[#0a84ff] sm:text-sm"
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex justify-end">
        <Button
          type="submit"
          isDisabled={saving}
          className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white data-[hovered]:opacity-90 data-[disabled]:opacity-50 dark:bg-[#0a84ff] focus:outline-none sm:text-sm"
        >
          {saving ? "Menyimpan..." : "Simpan"}
        </Button>
      </div>
    </form>
  );
}
