import type { ReactNode } from "react";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { listSettingsByGroup, type SettingGroup } from "@/lib/settings";
import { SettingsGroupForm } from "./settings-group-form";

interface SettingsGroupPageProps {
  group: SettingGroup;
  extraContent?: ReactNode;
}

export async function SettingsGroupPage({
  group,
  extraContent,
}: SettingsGroupPageProps) {
  const { user, allowed } = await requirePagePermission("settings.view");

  if (!allowed) {
    return <AccessDeniedView />;
  }

  const items = await listSettingsByGroup(group);

  return (
    <div className="space-y-6 pb-8">
      <SettingsGroupForm
        items={items}
        canWrite={hasPermission(user.permissions, "settings.write")}
      />
      {extraContent}
    </div>
  );
}
