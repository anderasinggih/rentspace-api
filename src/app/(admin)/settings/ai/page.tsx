import { AiKeysPanel } from "@/components/settings/ai-keys-panel";
import { SettingsGroupForm } from "@/components/settings/settings-group-form";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { listSettingsByGroup } from "@/lib/settings";
import { listAiApiKeySlots } from "@/services/ai-keys.service";

export const dynamic = "force-dynamic";

export default async function SettingsAiPage() {
  const { user, allowed } = await requirePagePermission("settings.view");

  if (!allowed) {
    return <AccessDeniedView />;
  }

  const canViewAi = hasPermission(user.permissions, "ai.view");
  const [items, slots] = await Promise.all([
    listSettingsByGroup("ai"),
    canViewAi ? listAiApiKeySlots() : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-8 pb-8">
      <SettingsGroupForm
        items={items}
        canWrite={hasPermission(user.permissions, "settings.write")}
      />
      {canViewAi && <AiKeysPanel initialSlots={slots} />}
    </div>
  );
}
