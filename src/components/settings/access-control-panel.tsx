"use client";

import { Pencil, Plus, Shield, Trash2, Users } from "lucide-react";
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
  MENU_ACCESS_MODULES,
  type MenuAccessModule,
  type PermissionKey,
} from "@/lib/rbac";
import type {
  RoleSummaryView,
  UserAccountSummaryView,
} from "@/services/access-control.service";

interface AccessControlPanelProps {
  initialRoles: RoleSummaryView[];
  initialUsers: UserAccountSummaryView[];
  currentUserId: number;
  canManageRoles: boolean;
  canManageUsers: boolean;
}

const READ_ONLY_KEYS: PermissionKey[] = ALL_PERMISSION_KEYS.filter((key) =>
  key.endsWith(".view")
);

const STAFF_DEFAULT_KEYS: PermissionKey[] =
  DEFAULT_ROLE_TEMPLATES.find((t) => t.code === "staff")?.permissions ?? [];

export function AccessControlPanel({
  initialRoles,
  initialUsers,
  currentUserId,
  canManageRoles,
  canManageUsers,
}: AccessControlPanelProps) {
  const [activeTab, setActiveTab] = useState<"users" | "roles">(
    canManageUsers ? "users" : "roles"
  );
  const [roles, setRoles] = useState<RoleSummaryView[]>(initialRoles);
  const [users, setUsers] = useState<UserAccountSummaryView[]>(initialUsers);
  const [selectedRoleId, setSelectedRoleId] = useState<number>(
    initialRoles[0]?.id ?? 0
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  const selectedRole =
    roles.find((r) => r.id === selectedRoleId) ?? roles[0] ?? null;

  const [roleNameDraft, setRoleNameDraft] = useState(selectedRole?.name ?? "");
  const [roleDescDraft, setRoleDescDraft] = useState(
    selectedRole?.description ?? ""
  );
  const [rolePermsDraft, setRolePermsDraft] = useState<PermissionKey[]>(
    selectedRole?.permissions ?? []
  );

  const [newRoleSheetOpen, setNewRoleSheetOpen] = useState(false);
  const [newRoleCode, setNewRoleCode] = useState("");
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleDesc, setNewRoleDesc] = useState("");
  const [newRolePreset, setNewRolePreset] = useState<
    "readonly" | "staff" | "empty"
  >("readonly");

  const [userSheetOpen, setUserSheetOpen] = useState(false);
  const [editingUserId, setEditingUserId] = useState<number | null>(null);
  const [userUsername, setUserUsername] = useState("");
  const [userDisplayName, setUserDisplayName] = useState("");
  const [userRoleId, setUserRoleId] = useState<string>(
    initialRoles.find((r) => r.code === "staff")?.id
      ? String(initialRoles.find((r) => r.code === "staff")!.id)
      : initialRoles[0]
        ? String(initialRoles[0].id)
        : ""
  );
  const [userPassword, setUserPassword] = useState("");
  const [userIsActive, setUserIsActive] = useState(true);

  function selectRole(role: RoleSummaryView) {
    setSelectedRoleId(role.id);
    setRoleNameDraft(role.name);
    setRoleDescDraft(role.description ?? "");
    setRolePermsDraft(role.permissions);
    setFeedback(null);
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
    setFeedback(null);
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
        setFeedback({
          type: "error",
          text: data.error ?? "Gagal memperbarui role.",
        });
        return;
      }
      setRoles(data.items);
      const refreshed = data.items.find((r) => r.id === selectedRole.id);
      if (refreshed) {
        setRoleNameDraft(refreshed.name);
        setRoleDescDraft(refreshed.description ?? "");
        setRolePermsDraft(refreshed.permissions);
      }
      setFeedback({
        type: "ok",
        text: `Privilege untuk role "${roleNameDraft}" berhasil disimpan dan langsung berlaku.`,
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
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
        setFeedback({
          type: "error",
          text: data.error ?? "Gagal membuat role baru.",
        });
        return;
      }
      setRoles(data.items);
      setNewRoleSheetOpen(false);
      setNewRoleCode("");
      setNewRoleName("");
      setNewRoleDesc("");
      const created = data.items.find((r) => r.id === data.id);
      if (created) {
        selectRole(created);
      }
      setFeedback({ type: "ok", text: "Role baru berhasil dibuat." });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteRole(role: RoleSummaryView) {
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/access/roles?id=${role.id}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as {
        error?: string;
        items?: RoleSummaryView[];
      };
      if (!response.ok || !data.items) {
        setFeedback({
          type: "error",
          text: data.error ?? "Gagal menghapus role.",
        });
        return;
      }
      setRoles(data.items);
      if (data.items[0]) {
        selectRole(data.items[0]);
      }
      setFeedback({ type: "ok", text: `Role "${role.name}" dihapus.` });
    } finally {
      setSaving(false);
    }
  }

  function openNewUser() {
    setEditingUserId(null);
    setUserUsername("");
    setUserDisplayName("");
    setUserPassword("");
    const staffRole = roles.find((r) => r.code === "staff") ?? roles[0];
    setUserRoleId(staffRole ? String(staffRole.id) : "");
    setUserIsActive(true);
    setUserSheetOpen(true);
  }

  function openEditUser(item: UserAccountSummaryView) {
    setEditingUserId(item.id);
    setUserUsername(item.username);
    setUserDisplayName(item.displayName);
    setUserRoleId(String(item.roleId));
    setUserPassword("");
    setUserIsActive(item.isActive);
    setUserSheetOpen(true);
  }

  async function handleSaveUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/access/users", {
        method: editingUserId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingUserId
            ? {
                id: editingUserId,
                displayName: userDisplayName,
                roleId: Number(userRoleId),
                isActive: userIsActive,
                newPassword: userPassword || undefined,
              }
            : {
                username: userUsername,
                displayName: userDisplayName,
                password: userPassword,
                roleId: Number(userRoleId),
              }
        ),
      });
      const data = (await response.json()) as {
        error?: string;
        items?: UserAccountSummaryView[];
      };
      if (!response.ok || !data.items) {
        setFeedback({
          type: "error",
          text: data.error ?? "Gagal menyimpan akun pengguna.",
        });
        return;
      }
      setUsers(data.items);
      setUserSheetOpen(false);
      setFeedback({
        type: "ok",
        text: editingUserId
          ? "Data akun pengguna diperbarui."
          : "Akun pengguna baru berhasil dibuat.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteUser(item: UserAccountSummaryView) {
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/access/users?id=${item.id}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as {
        error?: string;
        items?: UserAccountSummaryView[];
      };
      if (!response.ok || !data.items) {
        setFeedback({
          type: "error",
          text: data.error ?? "Gagal menghapus akun pengguna.",
        });
        return;
      }
      setUsers(data.items);
      setFeedback({ type: "ok", text: `Akun "${item.username}" dihapus.` });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {feedback && (
        <p
          className={
            feedback.type === "error"
              ? "rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
              : "rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
          }
        >
          {feedback.text}
        </p>
      )}

      <div className="inline-flex rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-[#1c1c1e]">
        {canManageUsers && (
          <button
            type="button"
            onClick={() => setActiveTab("users")}
            className={
              activeTab === "users"
                ? "inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
                : "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400"
            }
          >
            <Users className="h-3.5 w-3.5" />
            <span>Akun Pengguna ({users.length})</span>
          </button>
        )}
        {canManageRoles && (
          <button
            type="button"
            onClick={() => setActiveTab("roles")}
            className={
              activeTab === "roles"
                ? "inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
                : "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400"
            }
          >
            <Shield className="h-3.5 w-3.5" />
            <span>Role & Privilege ({roles.length})</span>
          </button>
        )}
      </div>

      {activeTab === "users" && canManageUsers && (
        <div className="rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#1c1c1e]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 p-4 dark:border-zinc-800">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Buat akun Admin, Staff Operasional, Read-Only, atau role custom.
            </p>
            <Button
              type="button"
              onPress={openNewUser}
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
                    Role: <strong className="text-zinc-800 dark:text-zinc-200">{item.roleName}</strong>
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
                    onPress={() => openEditUser(item)}
                    aria-label={`Edit akun ${item.username}`}
                    className="cursor-pointer rounded-lg border border-zinc-300 p-1.5 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  {item.id !== currentUserId && (
                    <Button
                      type="button"
                      isDisabled={saving}
                      onPress={() => void handleDeleteUser(item)}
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
      )}

      {activeTab === "roles" && canManageRoles && (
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
                    Edit Role · <span className="font-mono">{selectedRole.code}</span>
                  </h3>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Perubahan privilege berlaku instan untuk seluruh akun dengan role ini.
                  </p>
                </div>

                {!selectedRole.isSystem && (
                  <Button
                    type="button"
                    isDisabled={saving}
                    onPress={() => void handleDeleteRole(selectedRole)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-red-300/70 px-2.5 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50 dark:border-red-900/70 dark:text-red-400"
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
                      Belum ada menu utama yang diizinkan (hanya halaman Preferensi Akun).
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
                    className="cursor-pointer rounded-lg border border-zinc-300 px-2.5 py-1 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                  >
                    Semua Menu & Aksi
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setRolePermsDraft(
                        selectedRole.code === "admin"
                          ? Array.from(
                              new Set([
                                ...STAFF_DEFAULT_KEYS,
                                ...ADMIN_LOCKED_PERMISSIONS,
                              ])
                            )
                          : [...STAFF_DEFAULT_KEYS]
                      )
                    }
                    className="cursor-pointer rounded-lg border border-zinc-300 px-2.5 py-1 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                  >
                    Preset Staff
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setRolePermsDraft(
                        selectedRole.code === "admin"
                          ? Array.from(
                              new Set([
                                ...READ_ONLY_KEYS,
                                ...ADMIN_LOCKED_PERMISSIONS,
                              ])
                            )
                          : [...READ_ONLY_KEYS]
                      )
                    }
                    className="cursor-pointer rounded-lg border border-zinc-300 px-2.5 py-1 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                  >
                    Hanya Baca
                  </button>
                  {selectedRole.code !== "admin" && (
                    <button
                      type="button"
                      onClick={() => setRolePermsDraft([])}
                      className="cursor-pointer rounded-lg border border-zinc-300 px-2.5 py-1 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                    >
                      Tutup Semua
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {MENU_ACCESS_MODULES.map((mod) => {
                  const menuEnabled = rolePermsDraft.includes(
                    mod.viewPermission
                  );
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
                              selectedRole.code === "admin" &&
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
      )}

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
              <option value="readonly">Hanya Baca (Semua Menu Read-Only)</option>
              <option value="staff">Staff Operasional (Transaksi, Chat, CRM)</option>
              <option value="empty">Kosong (Pilih Menu Sendiri)</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              onPress={() => setNewRoleSheetOpen(false)}
              className="cursor-pointer rounded-xl border border-zinc-300 px-4 py-2 text-xs dark:border-zinc-700"
            >
              Batal
            </Button>
            <Button
              type="submit"
              isDisabled={saving}
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white dark:bg-[#0a84ff]"
            >
              {saving ? "Menyimpan..." : "Buat Role"}
            </Button>
          </div>
        </form>
      </FormSheet>

      <FormSheet
        isOpen={userSheetOpen}
        onOpenChange={setUserSheetOpen}
        title={editingUserId ? "Edit Akun Pengguna" : "Tambah Akun Pengguna"}
        subtitle="Atur role akses dan status aktif untuk akun tim."
      >
        <form onSubmit={handleSaveUser} className="space-y-3">
          {!editingUserId && (
            <div className="space-y-1">
              <label className="text-xs text-zinc-500">Username</label>
              <input
                type="text"
                required
                autoCapitalize="none"
                autoCorrect="off"
                value={userUsername}
                onChange={(event) => setUserUsername(event.target.value)}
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
              value={userDisplayName}
              onChange={(event) => setUserDisplayName(event.target.value)}
              placeholder="mis. Budi (Staff)"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs text-zinc-500">Role Akses</label>
            <select
              required
              value={userRoleId}
              onChange={(event) => setUserRoleId(event.target.value)}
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
              {editingUserId
                ? "Reset Kata Sandi (Opsional, min. 8 karakter)"
                : "Kata Sandi Awal (Min. 8 karakter)"}
            </label>
            <input
              type="password"
              required={!editingUserId}
              minLength={8}
              value={userPassword}
              onChange={(event) => setUserPassword(event.target.value)}
              placeholder="Minimal 8 karakter"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            />
          </div>

          {editingUserId && (
            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={userIsActive}
                onChange={(event) => setUserIsActive(event.target.checked)}
              />
              <span>Akun aktif (bisa login dan mengakses sistem)</span>
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              onPress={() => setUserSheetOpen(false)}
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
    </div>
  );
}
