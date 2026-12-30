"use client";

import { Shield, Users } from "lucide-react";
import { useState } from "react";
import type {
  AccessBranchOptionView,
  RoleSummaryView,
  UserAccountSummaryView,
} from "@/services/access-control.service";
import { AccessRolesTab } from "./access-roles-tab";
import { AccessUsersTab } from "./access-users-tab";

interface AccessControlPanelProps {
  initialRoles: RoleSummaryView[];
  initialUsers: UserAccountSummaryView[];
  branches: AccessBranchOptionView[];
  currentUserId: number;
  canManageRoles: boolean;
  canManageUsers: boolean;
}

export function AccessControlPanel({
  initialRoles,
  initialUsers,
  branches,
  currentUserId,
  canManageRoles,
  canManageUsers,
}: AccessControlPanelProps) {
  const [activeTab, setActiveTab] = useState<"users" | "roles">(
    canManageUsers ? "users" : "roles"
  );
  const [roles, setRoles] = useState<RoleSummaryView[]>(initialRoles);
  const [users, setUsers] = useState<UserAccountSummaryView[]>(initialUsers);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  function notify(type: "ok" | "error", text: string) {
    setFeedback({ type, text });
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
        <AccessUsersTab
          users={users}
          roles={roles}
          branches={branches}
          currentUserId={currentUserId}
          onUpdated={setUsers}
          onNotify={notify}
        />
      )}

      {activeTab === "roles" && canManageRoles && (
        <AccessRolesTab
          roles={roles}
          onUpdated={setRoles}
          onNotify={notify}
        />
      )}
    </div>
  );
}
