import { SettingsGroupPage } from "@/components/settings/settings-page-layout";

export const dynamic = "force-dynamic";

export default function SettingsGeneralPage() {
  return (
    <SettingsGroupPage
      group="general"
      title="Pengaturan — Profil & Sapaan"
      subtitle="Identitas usaha, kontak admin, zona waktu, dan sapaan WhatsApp otomatis."
    />
  );
}
