import { SettingsGroupPage } from "@/components/settings/settings-page-layout";

export const dynamic = "force-dynamic";

export default function SettingsGeneralPage() {
  return (
    <SettingsGroupPage
      group="general"
      title="Pengaturan"
      subtitle="Profil usaha, link publik, & sapaan WA."
    />
  );
}
