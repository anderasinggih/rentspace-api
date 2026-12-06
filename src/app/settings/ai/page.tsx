import { SettingsGroupPage } from "@/components/settings/settings-page-layout";

export const dynamic = "force-dynamic";

export default function SettingsAiPage() {
  return (
    <SettingsGroupPage
      group="ai"
      title="Pengaturan — AI & Tampilan"
      subtitle="Model Gemini AI manual, jeda ambil alih admin, dan tema bawaan aplikasi."
    />
  );
}
