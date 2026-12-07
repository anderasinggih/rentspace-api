"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import type {
  RoleSummaryView,
  UserAccountSummaryView,
} from "@/services/access-control.service";

interface AccessUsersTabProps {
  users: UserAccountSummaryView[];
  roles: RoleSummaryView[];
  currentUserId: number;
  onUpdated: (next: UserAccountSummaryView[]) => void;
  onNotify: (type: "ok" | "error", text: string) => void;
}

export function AccessUsersTab({
  users,
  roles,
  currentUserId,
  onUpdated,
  onNotify,
}: AccessUsersTabProps) {
  const [saving, setSaving] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [roleId, setRoleId] = useState<string>(() => {
    const staff = roles.find((r) => r.code === "staff") ?? roles[0];
    return staff ? String(staff.id) : "";
  });
  const [password, setPassword] = useState("");
  const [isActive, setIsActive] = useState(true);

  function openCreate() {
    setEditingId(null);
    setUsername("");
    setDisplayName("");
    setPassword("");
    const staffRole = roles.find((r) => r.code === "staff") ?? roles[0];
    setRoleId(staffRole ? String(staffRole.id) : "");
    setIsActive(true);
    setSheetOpen(true);
  }

  function openEdit(item: UserAccountSummaryView) {
    setEditingId(item.id);
    setUsername(item.username);
    setDisplayName(item.displayName);
    setRoleId(String(item.roleId));
    setPassword("");
    setIsActive(item.isActive);
    setSheetOpen(true);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch("/api/access/users", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingId
            ? {
                id: editingId,
                displayName,
                roleId: Number(roleId),
                isActive,
                newPassword: password || undefined,
              }
            : {
                username,
                displayName,
                password,
                roleId: Number(roleId),
              }
        ),
      });
      const data = (await response.json()) as {
        error?: string;
        items?: UserAccountSummaryView[];
      };
      if (!response.ok || !data.items) {
        onNotify("error", data.error ?? "Gagal menyimpan akun pengguna.");
        return;
      }
      onUpdated(data.items);
      setSheetOpen(false);
      onNotify(
        "ok",
        editingId
          ? "Data akun pengguna diperbarui."
          : "Akun pengguna baru berhasil dibuat."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: UserAccountSummaryView) {
    setSaving(true);
    try {
      const response = await fetch(`/api/access/users?id=${item.id}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as {
        error?: string;
        items?: UserAccountSummaryView[];
      };
      if (!response.ok || !data.items) {
        onNotify("error", data.error ?? "Gagal menghapus akun pengguna.");
        return;
      }
      onUpdated(data.items);
      onNotify("ok", `Akun "${item.username}" dihapus.`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#1c1c1e]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 p-4 dark:border-zinc-800">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Buat akun Admin, Staff Operasional, Read-Only, atau role custom.
          </p>
          <Button
            type="button"
            onPress={openCreate}
            className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[#007aff] px-3 py-1.5 text-xs font-medium text-white dark:bg-[#0a84ff]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah Akun</span>
          </Button>
        </div>

        <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {users.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{item.displayName}</span>
                  <span className="font-mono text-[11px] text-zinc-500">
                    @{item.username}
                  </span>
                  {item.id === currentUserId && (
                    <span className="text-[11px] font-medium text-[#007aff] dark:text-[#0a84ff]">
                      Akun Anda
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Role:{" "}
                  <strong className="text-zinc-800 dark:text-zinc-200">
                    {item.roleName}
                  </strong>
                  {" · "}
                  <span
                    className={
                      item.isActive
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-red-600 dark:text-red-400"
                    }
                  >
                    {item.isActive ? "Aktif" : "Nonaktif"}
                  </span>
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  type="button"
                  onPress={() => openEdit(item)}
                  aria-label={`Edit akun ${item.username}`}
                  className="cursor-pointer rounded-lg border border-zinc-300 p-1.5 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                {item.id !== currentUserId && (
                  <Button
                    type="button"
                    isDisabled={saving}
                    onPress={() => void handleDelete(item)}
                    aria-label={`Hapus akun ${item.username}`}
                    className="cursor-pointer rounded-lg border border-zinc-300 p-1.5 text-red-600 hover:bg-red-50 dark:border-zinc-700 dark:text-red-400 dark:hover:bg-red-950/30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <FormSheet
        isOpen={sheetOpen}
        onOpenChange={setSheetOpen}
        title={editingId ? "Edit Akun Pengguna" : "Tambah Akun Pengguna"}
        subtitle="Atur role akses dan status aktif untuk akun tim."
      >
        <form onSubmit={handleSave} className="space-y-3">
          {!editingId && (
            <div className="space-y-1">
              <label className="text-xs text-zinc-500">Username</label>
              <input
                type="text"
                required
                autoCapitalize="none"
                autoCorrect="off"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="mis. staff_budi"
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 font-mono text-xs dark:border-zinc-700 dark:bg-black"
              />
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs text-zinc-500">Nama Tampilan</label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder="mis. Budi (Staff)"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs text-zinc-500">Role Akses</label>
            <select
              required
              value={roleId}
              onChange={(event) => setRoleId(event.target.value)}
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            >
              {roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name} ({role.code})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-zinc-500">
              {editingId
                ? "Reset Kata Sandi (Opsional, min. 8 karakter)"
                : "Kata Sandi Awal (Min. 8 karakter)"}
            </label>
            <input
              type="password"
              required={!editingId}
              minLength={8}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Minimal 8 karakter"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            />
          </div>

          {editingId && (
            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(event) => setIsActive(event.target.checked)}
              />
              <span>Akun aktif (bisa login dan mengakses sistem)</span>
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              onPress={() => setSheetOpen(false)}
              className="cursor-pointer rounded-xl border border-zinc-300 px-4 py-2 text-xs dark:border-zinc-700"
            >
              Batal
            </Button>
            <Button
              type="submit"
              isDisabled={saving}
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white dark:bg-[#0a84ff]"
            >
              {saving ? "Menyimpan..." : "Simpan Akun"}
            </Button>
          </div>
        </form>
      </FormSheet>
    </>
  );
}
