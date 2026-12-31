"use client";

import { createContext, type ReactNode, useContext } from "react";
import type { BranchScopeMode } from "@/lib/branch-scope";
import type { PermissionKey } from "@/lib/rbac";

export interface AdminUserPreferences {
  chatFontSize: "xs" | "sm" | "md" | "lg";
  themePreference: "system" | "dark" | "light";
  defaultDashboardTimeframe: "7d" | "30d" | "90d" | "mtd" | "1y";
  defaultBranchId: number | null;
  defaultLandingPath: string;
  tableDensity: "comfortable" | "compact";
}

export interface AdminClientSession {
  userId: number;
  username: string;
  displayName: string;
  roleId: number;
  roleCode: string;
  roleName: string;
  branchScope: BranchScopeMode;
  allowedBranchIds: number[] | null;
  permissions: PermissionKey[];
  preferences: AdminUserPreferences;
}

const AdminSessionContext = createContext<AdminClientSession | null>(null);

export function AdminSessionProvider({
  user,
  children,
}: {
  user: AdminClientSession;
  children: ReactNode;
}) {
  return (
    <AdminSessionContext.Provider value={user}>
      {children}
    </AdminSessionContext.Provider>
  );
}

export function useAdminSession(): AdminClientSession {
  const ctx = useContext(AdminSessionContext);
  if (!ctx) {
    throw new Error("AdminSessionProvider belum terpasang.");
  }
  return ctx;
}
