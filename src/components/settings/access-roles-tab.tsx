"use client";

import { Plus, Trash2 } from "lucide-react";
import { FormEvent, useState } from "react";
import { Button, Switch } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import {
  ADMIN_LOCKED_PERMISSIONS,
  ALL_PERMISSION_KEYS,
  applyActionPermissionToggle,
  applyMenuAccessToggle,
  DEFAULT_ROLE_TEMPLATES,
  getPermissionDefinition,
  isFullAdminRoleCode,
  MENU_ACCESS_MODULES,
  type MenuAccessModule,
  type PermissionKey,
} from "@/lib/rbac";
import type { RoleSummaryView } from "@/services/access-control.service";

const READ_ONLY_KEYS: PermissionKey[] = ALL_PERMISSION_KEYS.filter((key) =>
  key.endsWith(".view")
);

const STAFF_DEFAULT_KEYS: PermissionKey[] =
  DEFAULT_ROLE_TEMPLATES.find((t) => t.code === "staff")?.permissions ?? [];

interface AccessRolesTabProps {
  roles: RoleSummaryView[];
  onUpdated: (next: RoleSummaryView[]) => void;
  onNotify: (type: "ok" | "error", text: string) => void;
}

export function AccessRolesTab({
  roles,
  onUpdated,
  onNotify,
}: AccessRolesTabProps) {
  const [selectedRoleId, setSelectedRoleId] = useState<number>(
    roles[0]?.id ?? 0
  );
  const selectedRole =
    roles.find((r) => r.id === selectedRoleId) ?? roles[0] ?? null;

  const [roleNameDraft, setRoleNameDraft] = useState(selectedRole?.name ?? "");
  const [roleDescDraft, setRoleDescDraft] = useState(
    selectedRole?.description ?? ""
  );
  const [rolePermsDraft, setRolePermsDraft] = useState<PermissionKey[]>(
    selectedRole?.permissions ?? []
  );
  const [saving, setSaving] = useState(false);

  const [newRoleSheetOpen, setNewRoleSheetOpen] = useState(false);
  const [newRoleCode, setNewRoleCode] = useState("");
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleDesc, setNewRoleDesc] = useState("");
  const [newRolePreset, setNewRolePreset] = useState<
    "readonly" | "staff" | "empty"
  >("readonly");

  function selectRole(role: RoleSummaryView) {
    setSelectedRoleId(role.id);
    setRoleNameDraft(role.name);
    setRoleDescDraft(role.description ?? "");
    setRolePermsDraft(role.permissions);
  }

  function handleToggleMenuAccess(
    moduleItem: MenuAccessModule,
    enabled: boolean
  ) {
    if (!selectedRole) {
      return;
    }
    setRolePermsDraft((prev) =>
      applyMenuAccessToggle(prev, moduleItem, enabled, selectedRole.code)
    );
  }

  function handleToggleActionPermission(
    moduleItem: MenuAccessModule,
    key: PermissionKey
  ) {
    if (!selectedRole) {
      return;
    }
    setRolePermsDraft((prev) =>
      applyActionPermissionToggle(prev, moduleItem, key, selectedRole.code)
    );
  }

  const enabledMenuModules = MENU_ACCESS_MODULES.filter((mod) =>
    rolePermsDraft.includes(mod.viewPermission)
  );

  async function handleSaveRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedRole) {
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/access/roles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedRole.id,
          name: roleNameDraft,
          description: roleDescDraft,
          permissions: rolePermsDraft,
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        items?: RoleSummaryView[];
      };
      if (!response.ok || !data.items) {
        onNotify("error", data.error ?? "Gagal memperbarui role.");
        return;
      }
      onUpdated(data.items);
      const refreshed = data.items.find((r) => r.id === selectedRole.id);
      if (refreshed) {
        setRoleNameDraft(refreshed.name);
        setRoleDescDraft(refreshed.description ?? "");
        setRolePermsDraft(refreshed.permissions);
      }
      onNotify(
        "ok",
        `Privilege untuk role "${roleNameDraft}" berhasil disimpan dan langsung berlaku.`
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch("/api/access/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: newRoleCode,
          name: newRoleName,
          description: newRoleDesc,
          permissions:
            newRolePreset === "readonly"
              ? READ_ONLY_KEYS
              : newRolePreset === "staff"
                ? STAFF_DEFAULT_KEYS
                : [],
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        id?: number;
        items?: RoleSummaryView[];
      };
      if (!response.ok || !data.items) {
        onNotify("error", data.error ?? "Gagal membuat role baru.");
        return;
      }
      onUpdated(data.items);
      setNewRoleSheetOpen(false);
      setNewRoleCode("");
      setNewRoleName("");
      setNewRoleDesc("");
      const created = data.items.find((r) => r.id === data.id);
      if (created) {
        selectRole(created);
      }
      onNotify("ok", "Role baru berhasil dibuat.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteRole(role: RoleSummaryView) {
    setSaving(true);
    try {
      const response = await fetch(`/api/access/roles?id=${role.id}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as {
        error?: string;
        items?: RoleSummaryView[];
      };
      if (!response.ok || !data.items) {
        onNotify("error", data.error ?? "Gagal menghapus role.");
        return;
      }
      onUpdated(data.items);
      if (data.items[0]) {
        selectRole(data.items[0]);
      }
      onNotify("ok", `Role "${role.name}" dihapus.`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#1c1c1e] lg:col-span-4">
          <div className="flex items-center justify-between gap-2 border-b border-zinc-200 p-3.5 dark:border-zinc-800">
            <p className="text-xs font-semibold">Daftar Role</p>
            <Button
              type="button"
              onPress={() => setNewRoleSheetOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#007aff] px-2.5 py-1 text-[11px] font-medium text-white dark:bg-[#0a84ff]"
            >
              <Plus className="h-3 w-3" />
              <span>Role Baru</span>
            </Button>
          </div>
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {roles.map((role) => {
              const active = selectedRole?.id === role.id;
              const roleMenuCount = MENU_ACCESS_MODULES.filter((mod) =>
                role.permissions.includes(mod.viewPermission)
              ).length;
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => selectRole(role)}
                  className={
                    active
                      ? "flex w-full cursor-pointer items-center justify-between gap-2 bg-zinc-100 px-3.5 py-3 text-left text-xs dark:bg-zinc-900"
                      : "flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-3 text-left text-xs hover:bg-zinc-50 dark:hover:bg-zinc-900/50"
                  }
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{role.name}</p>
                    <p className="font-mono text-[10px] text-zinc-500">
                      {role.code} · {roleMenuCount}/
                      {MENU_ACCESS_MODULES.length} menu · {role.userCount} akun
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {selectedRole && (
          <form
            onSubmit={handleSaveRole}
            className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#1c1c1e] lg:col-span-8"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <div>
                <h3 className="text-sm font-semibold">
                  Edit Role ·{" "}
                  <span className="font-mono">{selectedRole.code}</span>
                </h3>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Perubahan privilege berlaku instan untuk seluruh akun dengan
                  role ini.
                </p>
              </div>

              {!selectedRole.isSystem && (
                <Button
                  type="button"
                  isDisabled={saving}
                  onPress={() => void handleDeleteRole(selectedRole)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Hapus Role</span>
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs text-zinc-500">Nama Role</label>
                <input
                  type="text"
                  required
                  value={roleNameDraft}
                  onChange={(event) => setRoleNameDraft(event.target.value)}
                  className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-zinc-500">Deskripsi</label>
                <input
                  type="text"
                  value={roleDescDraft}
                  onChange={(event) => setRoleDescDraft(event.target.value)}
                  placeholder="Keterangan singkat peran"
                  className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
                />
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-zinc-200 bg-[#f5f5f7] p-3 dark:border-zinc-800 dark:bg-black/50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold">
                  Menu yang Bisa Dibuka ({enabledMenuModules.length}/
                  {MENU_ACCESS_MODULES.length})
                </p>
                <span className="text-[10px] text-zinc-500 dark:text-zinc-400">
                  Menu yang tidak aktif otomatis hilang dari navbar & terkunci
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {enabledMenuModules.map((mod) => (
                  <span
                    key={mod.id}
                    className="rounded-lg border border-zinc-300 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-800 dark:border-zinc-700 dark:bg-[#1c1c1e] dark:text-zinc-200"
                  >
                    {mod.label}
                  </span>
                ))}
                {enabledMenuModules.length === 0 && (
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Belum ada menu utama yang diizinkan (hanya halaman
                    Preferensi Akun).
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold">
                Akses Menu & Izin Aksi ({rolePermsDraft.length}/
                {ALL_PERMISSION_KEYS.length})
              </p>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setRolePermsDraft([...ALL_PERMISSION_KEYS])}
                  className="cursor-pointer rounded-lg bg-zinc-200 px-2.5 py-1 font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                >
                  Semua Menu & Aksi
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setRolePermsDraft(
                      isFullAdminRoleCode(selectedRole.code)
                        ? Array.from(
                            new Set([
                              ...STAFF_DEFAULT_KEYS,
                              ...ADMIN_LOCKED_PERMISSIONS,
                            ])
                          )
                        : [...STAFF_DEFAULT_KEYS]
                    )
                  }
                  className="cursor-pointer rounded-lg bg-zinc-200 px-2.5 py-1 font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                >
                  Preset Staff
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setRolePermsDraft(
                      isFullAdminRoleCode(selectedRole.code)
                        ? Array.from(
                            new Set([
                              ...READ_ONLY_KEYS,
                              ...ADMIN_LOCKED_PERMISSIONS,
                            ])
                          )
                        : [...READ_ONLY_KEYS]
                    )
                  }
                  className="cursor-pointer rounded-lg bg-zinc-200 px-2.5 py-1 font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                >
                  Hanya Baca
                </button>
                {!isFullAdminRoleCode(selectedRole.code) && (
                  <button
                    type="button"
                    onClick={() => setRolePermsDraft([])}
                    className="cursor-pointer rounded-lg bg-red-600 px-2.5 py-1 font-semibold text-white transition-colors hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600"
                  >
                    Tutup Semua
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {MENU_ACCESS_MODULES.map((mod) => {
                const menuEnabled = rolePermsDraft.includes(mod.viewPermission);
                const actionKeys = [
                  ...mod.dependentActionPermissions,
                  ...(mod.extraPermissions ?? []),
                ];
                return (
                  <div
                    key={mod.id}
                    className={
                      menuEnabled
                        ? "space-y-2.5 rounded-xl border border-zinc-300 bg-white p-3 dark:border-zinc-700 dark:bg-[#1c1c1e]"
                        : "space-y-2.5 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800/80 dark:bg-zinc-950/40"
                    }
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-xs font-semibold">
                            {mod.label}
                          </p>
                          <span className="font-mono text-[10px] text-zinc-400 dark:text-zinc-500">
                            {mod.route}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                          {mod.description}
                        </p>
                      </div>

                      <Switch
                        isSelected={menuEnabled}
                        onChange={(checked) =>
                          handleToggleMenuAccess(mod, checked)
                        }
                        aria-label={`Izinkan buka menu ${mod.label}`}
                        className="group flex shrink-0 cursor-pointer items-center gap-1.5 outline-none"
                      >
                        <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                          {menuEnabled ? "Buka" : "Terkunci"}
                        </span>
                        <span className="flex h-5 w-9 items-center rounded-full bg-zinc-300 p-0.5 transition-colors group-data-[selected]:bg-[#007aff] dark:bg-zinc-700 dark:group-data-[selected]:bg-[#0a84ff]">
                          <span className="h-4 w-4 rounded-full bg-white shadow-sm transition-transform group-data-[selected]:translate-x-4" />
                        </span>
                      </Switch>
                    </div>

                    {actionKeys.length > 0 && (
                      <div className="space-y-1.5 border-t border-zinc-200 pt-2 dark:border-zinc-800">
                        {actionKeys.map((permKey) => {
                          const perm = getPermissionDefinition(permKey);
                          const checked = rolePermsDraft.includes(permKey);
                          const locked =
                            isFullAdminRoleCode(selectedRole.code) &&
                            ADMIN_LOCKED_PERMISSIONS.includes(permKey);
                          return (
                            <label
                              key={permKey}
                              className="flex cursor-pointer items-start gap-2 text-xs"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={locked}
                                onChange={() =>
                                  handleToggleActionPermission(mod, permKey)
                                }
                                className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded accent-[#007aff]"
                              />
                              <span className="min-w-0">
                                <span className="block text-[11px] font-medium">
                                  {perm.label}
                                  {locked ? " (Wajib)" : ""}
                                </span>
                                <span className="block text-[10px] text-zinc-500 dark:text-zinc-400">
                                  {perm.description}
                                </span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <Button
                type="submit"
                isDisabled={saving}
                className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-semibold text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
              >
                {saving ? "Menyimpan..." : "Simpan Privilege"}
              </Button>
            </div>
          </form>
        )}
      </div>

      <FormSheet
        isOpen={newRoleSheetOpen}
        onOpenChange={setNewRoleSheetOpen}
        title="Buat Role Baru"
        subtitle="Tambahkan peran khusus (mis. kasir, cs_wa, auditor) lalu atur privilegenya."
      >
        <form onSubmit={handleCreateRole} className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs text-zinc-500">Kode Role</label>
            <input
              type="text"
              required
              value={newRoleCode}
              onChange={(event) => setNewRoleCode(event.target.value)}
              placeholder="mis. kasir"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 font-mono text-xs dark:border-zinc-700 dark:bg-black"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-zinc-500">Nama Role</label>
            <input
              type="text"
              required
              value={newRoleName}
              onChange={(event) => setNewRoleName(event.target.value)}
              placeholder="mis. Kasir Cabang"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-zinc-500">Deskripsi</label>
            <input
              type="text"
              value={newRoleDesc}
              onChange={(event) => setNewRoleDesc(event.target.value)}
              placeholder="Opsional"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-zinc-500">Template Awal</label>
            <select
              value={newRolePreset}
              onChange={(event) =>
                setNewRolePreset(
                  event.target.value as "readonly" | "staff" | "empty"
                )
              }
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            >
              <option value="readonly">
                Hanya Baca (Semua Menu Read-Only)
              </option>
              <option value="staff">
                Staff Operasional (Transaksi, Chat, CRM)
              </option>
              <option value="empty">Kosong (Pilih Menu Sendiri)</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              onPress={() => setNewRoleSheetOpen(false)}
              className="cursor-pointer rounded-xl bg-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              Batal
            </Button>
            <Button
              type="submit"
              isDisabled={saving}
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff]"
            >
              {saving ? "Menyimpan..." : "Buat Role"}
            </Button>
          </div>
        </form>
      </FormSheet>
    </>
  );
}
