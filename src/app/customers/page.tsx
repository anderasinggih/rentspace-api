import { ModuleStage } from "@/components/module-stage";

export const dynamic = "force-dynamic";

export default function CustomersPage() {
  return (
    <ModuleStage
      title="CRM Penyewa"
      subtitle="Data identitas penyewa terverifikasi dan riwayat penyewaan."
      phaseLabel="Disiapkan untuk Fase 4"
      summary="Database pelanggan terpusat yang terhubung ke transaksi dan percakapan WhatsApp."
      highlights={[
        "Validasi ketat: Nama lengkap sesuai KTP, Alamat lengkap, Email valid, dan No HP wajib 08...",
        "Penandaan status penyewa aktif, VIP, atau daftar hitam.",
        "Menampilkan riwayat seluruh transaksi dan penggunaan promo per penyewa.",
      ]}
    />
  );
}
