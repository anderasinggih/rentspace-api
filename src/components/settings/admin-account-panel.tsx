"use client";

import { KeyRound } from "lucide-react";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";

interface AdminAccountPanelProps {
  initialUsername: string;
  initialDisplayName: string;
}

export function AdminAccountPanel({
  initialUsername,
  initialDisplayName,
}: AdminAccountPanelProps) {
  const [username, setUsername] = useState(initialUsername);
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFeedback(null);
    setSaving(true);
    try {
      const response = await fetch("/api/admin/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          displayName,
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        username?: string;
        displayName?: string;
        passwordChanged?: boolean;
      };
      if (!response.ok) {
        setError(data.error ?? "Gagal memperbarui akun admin.");
        return;
      }
      if (data.username) {
        setUsername(data.username);
      }
      if (data.displayName) {
        setDisplayName(data.displayName);
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setFeedback(
        data.passwordChanged
          ? "Username, nama tampilan, & kata sandi admin diperbarui."
          : "Profil akun admin diperbarui."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-4 space-y-4 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:p-5"
    >
      <div className="flex items-start gap-3 border-b border-zinc-200 pb-3.5 dark:border-zinc-800">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
          <KeyRound className="h-4 w-4" />
        </div>
        <div>
          <h2 className="text-sm font-semibold">Keamanan Akun Admin</h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Ubah username, nama tampilan, atau kata sandi login dashboard.
          </p>
        </div>
      </div>

      {error && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
          {error}
        </p>
      )}
      {feedback && (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
          {feedback}
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label
            htmlFor="admin-username"
            className="text-xs text-zinc-500 dark:text-zinc-400"
          >
            Username Login
          </label>
          <input
            id="admin-username"
            type="text"
            required
            autoCapitalize="none"
            autoCorrect="off"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black"
          />
        </div>
        <div className="space-y-1">
          <label
            htmlFor="admin-display-name"
            className="text-xs text-zinc-500 dark:text-zinc-400"
          >
            Nama Tampilan
          </label>
          <input
            id="admin-display-name"
            type="text"
            required
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <label
            htmlFor="admin-current-password"
            className="text-xs text-zinc-500 dark:text-zinc-400"
          >
            Kata Sandi Saat Ini (Wajib)
          </label>
          <input
            id="admin-current-password"
            type="password"
            required
            autoComplete="current-password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black"
          />
        </div>
        <div className="space-y-1">
          <label
            htmlFor="admin-new-password"
            className="text-xs text-zinc-500 dark:text-zinc-400"
          >
            Kata Sandi Baru (Opsional)
          </label>
          <input
            id="admin-new-password"
            type="password"
            minLength={8}
            autoComplete="new-password"
            placeholder="Minimal 8 karakter"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black"
          />
        </div>
        <div className="space-y-1">
          <label
            htmlFor="admin-confirm-password"
            className="text-xs text-zinc-500 dark:text-zinc-400"
          >
            Konfirmasi Kata Sandi Baru
          </label>
          <input
            id="admin-confirm-password"
            type="password"
            minLength={8}
            autoComplete="new-password"
            placeholder="Ulangi kata sandi baru"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black"
          />
        </div>
      </div>

      <div className="flex justify-end">
        <Button
          type="submit"
          isDisabled={saving}
          className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
        >
          {saving ? "Menyimpan..." : "Simpan Akun Admin"}
        </Button>
      </div>
    </form>
  );
}
