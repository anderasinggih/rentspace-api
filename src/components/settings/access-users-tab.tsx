"use client";

import { Building2, Pencil, Plus, Trash2 } from "lucide-react";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import type { BranchScopeMode } from "@/lib/branch-scope";
import type {
  AccessBranchOptionView,
  RoleSummaryView,
  UserAccountSummaryView,
} from "@/services/access-control.service";

interface AccessUsersTabProps {
  users: UserAccountSummaryView[];
  roles: RoleSummaryView[];
  branches: AccessBranchOptionView[];
  currentUserId: number;
  onUpdated: (next: UserAccountSummaryView[]) => void;
  onNotify: (type: "ok" | "error", text: string) => void;
}

export function AccessUsersTab({
  users,
  roles,
  branches,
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
  const [branchScope, setBranchScope] = useState<BranchScopeMode>("assigned");
  const [selectedBranchIds, setSelectedBranchIds] = useState<number[]>([]);
  const [password, setPassword] = useState("");
  const [isActive, setIsActive] = useState(true);

  function openCreate() {
    setEditingId(null);
    setUsername("");
    setDisplayName("");
    setPassword("");
    const staffRole = roles.find((r) => r.code === "staff") ?? roles[0];
    setRoleId(staffRole ? String(staffRole.id) : "");
    const firstActiveBranch = branches.find((b) => b.isActive) ?? branches[0];
    if (staffRole && (staffRole.code === "owner" || staffRole.code === "admin")) {
      setBranchScope("all");
      setSelectedBranchIds([]);
    } else if (firstActiveBranch) {
      setBranchScope("assigned");
      setSelectedBranchIds([firstActiveBranch.id]);
    } else {
      setBranchScope("all");
      setSelectedBranchIds([]);
    }
    setIsActive(true);
    setSheetOpen(true);
  }

  function openEdit(item: UserAccountSummaryView) {
    setEditingId(item.id);
    setUsername(item.username);
    setDisplayName(item.displayName);
    setRoleId(String(item.roleId));
    setBranchScope(item.branchScope);
    setSelectedBranchIds(item.branchIds);
    setPassword("");
    setIsActive(item.isActive);
    setSheetOpen(true);
  }

  function toggleBranchSelection(branchId: number) {
    setSelectedBranchIds((prev) =>
      prev.includes(branchId)
        ? prev.filter((id) => id !== branchId)
        : [...prev, branchId]
    );
  }

  function handleRoleChange(nextRoleId: string) {
    setRoleId(nextRoleId);
    const chosen = roles.find((r) => String(r.id) === nextRoleId);
    if (chosen && (chosen.code === "owner" || chosen.code === "admin")) {
      setBranchScope("all");
      setSelectedBranchIds([]);
    }
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (branchScope === "assigned" && selectedBranchIds.length === 0) {
      onNotify("error", "Pilih minimal 1 cabang tugas untuk akun ini.");
      return;
    }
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
                branchScope,
                branchIds: branchScope === "assigned" ? selectedBranchIds : [],
                isActive,
                newPassword: password || undefined,
              }
            : {
                username,
                displayName,
                password,
                roleId: Number(roleId),
                branchScope,
                branchIds: branchScope === "assigned" ? selectedBranchIds : [],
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
            Atur akun Owner, Kepala Cabang, Staff / Kasir, CS WhatsApp, Finance,
            dan batasi akses cabang tiap akun.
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
              <div className="min-w-0 space-y-1">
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
                  <span className="inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-300">
                    <Building2 className="inline h-3 w-3" />
                    {item.branchScope === "all"
                      ? "Semua Cabang"
                      : item.branchNames.length > 0
                        ? item.branchNames.join(", ")
                        : "Belum ada cabang"}
                  </span>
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
                  className="cursor-pointer rounded-lg bg-zinc-200 p-1.5 text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                {item.id !== currentUserId && (
                  <Button
                    type="button"
                    isDisabled={saving}
                    onPress={() => void handleDelete(item)}
                    aria-label={`Hapus akun ${item.username}`}
                    className="cursor-pointer rounded-lg bg-red-600 p-1.5 text-white transition-colors hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600"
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
        subtitle="Atur role akses, cakupan cabang tugas, dan status aktif."
      >
        <form onSubmit={handleSave} className="space-y-3.5">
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
                placeholder="mis. staff_pwt"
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
              placeholder="mis. Budi (Staff Purwokerto)"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs text-zinc-500">Role Akses</label>
            <select
              required
              value={roleId}
              onChange={(event) => handleRoleChange(event.target.value)}
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            >
              {roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name} ({role.code})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2 rounded-xl border border-zinc-200 bg-[#f5f5f7] p-3 dark:border-zinc-800 dark:bg-black/60">
            <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Cakupan Akses Cabang
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setBranchScope("all")}
                className={
                  branchScope === "all"
                    ? "cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "cursor-pointer rounded-lg bg-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                }
              >
                Semua Cabang
              </button>
              <button
                type="button"
                onClick={() => setBranchScope("assigned")}
                className={
                  branchScope === "assigned"
                    ? "cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "cursor-pointer rounded-lg bg-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                }
              >
                Cabang Tertentu
              </button>
            </div>

            {branchScope === "assigned" && (
              <div className="space-y-1.5 pt-1">
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Akun ini hanya bisa melihat dan memproses data pada cabang
                  yang dicentang:
                </p>
                <div className="max-h-36 space-y-1 overflow-y-auto">
                  {branches.map((branch) => {
                    const checked = selectedBranchIds.includes(branch.id);
                    return (
                      <label
                        key={branch.id}
                        className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-[#1c1c1e]"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleBranchSelection(branch.id)}
                          />
                          <span className="font-medium">{branch.name}</span>
                          <span className="font-mono text-[10px] text-zinc-500">
                            {branch.code}
                          </span>
                        </span>
                        {!branch.isActive && (
                          <span className="text-[10px] text-zinc-400">
                            Nonaktif
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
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
              className="cursor-pointer rounded-xl bg-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              Batal
            </Button>
            <Button
              type="submit"
              isDisabled={saving}
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff]"
            >
              {saving ? "Menyimpan..." : "Simpan Akun"}
            </Button>
          </div>
        </form>
      </FormSheet>
    </>
  );
}
