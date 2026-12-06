import { SettingsGroupPage } from "@/components/settings/settings-page-layout";

export const dynamic = "force-dynamic";

export default function SettingsRemindersPage() {
  return (
    <SettingsGroupPage
      group="reminders"
      title="Pengaturan"
      subtitle="Jadwal & template pengingat WA."
    />
  );
}
