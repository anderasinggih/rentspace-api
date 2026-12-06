import { ModuleStage } from "@/components/module-stage";

export const dynamic = "force-dynamic";

export default function FinancePage() {
  return (
    <ModuleStage
      title="Laporan Keuangan"
      subtitle="Arus kas pemasukan sewa, denda, pembayaran, dan pengeluaran cabang."
      phaseLabel="Disiapkan untuk Fase 6"
      summary="Rekapitulasi keuangan per cabang dan per periode yang terhubung otomatis dengan pencatatan pembayaran transaksi."
      highlights={[
        "Pencatatan DP, pelunasan, denda keterlambatan, dan refund.",
        "Input biaya operasional atau perawatan unit per cabang.",
        "Ringkasan laba bersih dan ekspor laporan CSV.",
      ]}
    />
  );
}
