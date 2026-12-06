import { SettingsGroupPage } from "@/components/settings/settings-page-layout";

export const dynamic = "force-dynamic";

export default function SettingsRemindersPage() {
  return (
    <SettingsGroupPage
      group="reminders"
      title="Pengaturan — Pengingat WhatsApp"
      subtitle="Jadwal pengingat sebelum selesai sewa, keterlambatan, dan template pesan."
    />
  );
}
