import { ModuleStage } from "@/components/module-stage";

export const dynamic = "force-dynamic";

export default function OrdersPage() {
  return (
    <ModuleStage
      title="Transaksi & Order"
      subtitle="Daftar pesanan WhatsApp, edit transaksi, dan status sewa."
      phaseLabel="Disiapkan untuk Fase 5"
      summary="Modul ini menampung seluruh order masuk dari WhatsApp maupun input admin, lengkap dengan edit jadwal, ubah unit, penerapan promo, denda, dan pengiriman invoice."
      highlights={[
        "Menggunakan 5 status default: pending, paid, rent, completed, cancel.",
        "Kode booking dan nomor invoice menyatu memakai prefix dari Pengaturan.",
        "Setiap perubahan transaksi tercatat otomatis di riwayat audit.",
      ]}
    />
  );
}
