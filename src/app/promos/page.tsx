import { ModuleStage } from "@/components/module-stage";

export const dynamic = "force-dynamic";

export default function PromosPage() {
  return (
    <ModuleStage
      title="Setting Promo"
      subtitle="Atur kode promo, syarat durasi, kuota, dan cakupan cabang/model."
      phaseLabel="Disiapkan untuk Fase 4"
      summary="Pengaturan aturan diskon dan kode promo yang berlaku otomatis di WhatsApp order maupun saat edit transaksi oleh admin."
      highlights={[
        "Mendukung potongan persentase atau nominal rupiah tetap.",
        "Pembatasan minimum nominal, minimum durasi sewa, periode aktif, dan kuota pemakaian.",
        "Cakupan promo fleksibel untuk semua cabang atau cabang/model tertentu.",
      ]}
    />
  );
}
