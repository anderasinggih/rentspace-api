"use client";

import type { ReactNode } from "react";
import { SettingsTabsNav } from "@/components/settings/settings-tabs-nav";
import { useAdminSession } from "@/lib/admin-session-context";

export default function SettingsLayout({ children }: { children: ReactNode }) {
  const user = useAdminSession();

  return (
    <>
      <SettingsTabsNav permissions={user.permissions} />
      {children}
    </>
  );
}
