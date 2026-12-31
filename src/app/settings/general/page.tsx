import { BrandLogoCard } from "@/components/settings/brand-logo-card";
import { SettingsGroupPage } from "@/components/settings/settings-page-layout";
import { requirePagePermission } from "@/lib/auth";
import { getBrandCustomStatus } from "@/lib/brand-assets";
import { hasPermission } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function SettingsGeneralPage() {
  const { user } = await requirePagePermission("settings.view");
  const brandStatus = getBrandCustomStatus();

  return (
    <SettingsGroupPage
      group="general"
      title="Pengaturan"
      subtitle="Profil usaha, logo, ikon aplikasi, & sapaan WA."
      extraContent={
        <BrandLogoCard
          initialStatus={brandStatus}
          canWrite={hasPermission(user.permissions, "settings.write")}
        />
      }
    />
  );
}
