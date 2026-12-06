import { SettingsGroupPage } from "@/components/settings/settings-page-layout";

export const dynamic = "force-dynamic";

export default function SettingsRentalPage() {
  return (
    <SettingsGroupPage
      group="rental_rules"
      title="Pengaturan — Aturan Sewa & Kode"
      subtitle="Prefix kode booking/invoice, batas DP, toleransi keterlambatan, dan syarat sewa."
    />
  );
}
