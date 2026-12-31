import { CrmSettingsPanel } from "@/components/settings/crm-settings-panel";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import {
  listCrmLevels,
  listCrmStatuses,
  listRentalPurposes,
} from "@/services/crm-config.service";

export const dynamic = "force-dynamic";

export default async function SettingsCrmPage() {
  const { user, allowed } = await requirePagePermission("settings.view");

  if (!allowed) {
    return <AccessDeniedView />;
  }

  const [statuses, levels, purposes] = await Promise.all([
    listCrmStatuses(true),
    listCrmLevels(),
    listRentalPurposes(true),
  ]);

  return (
    <CrmSettingsPanel
      initialStatuses={statuses}
      initialLevels={levels}
      initialPurposes={purposes}
      canWrite={hasPermission(user.permissions, "settings.write")}
    />
  );
}
