import { SettingsGroupPage } from "@/components/settings/settings-page-layout";

export const dynamic = "force-dynamic";

export default function SettingsRentalPage() {
  return (
    <SettingsGroupPage
      group="rental_rules"
      title="Pengaturan"
      subtitle="Kode booking, DP, denda, & S&K."
    />
  );
}
