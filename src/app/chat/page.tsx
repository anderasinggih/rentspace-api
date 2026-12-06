import { ModuleStage } from "@/components/module-stage";

export const dynamic = "force-dynamic";

export default function ChatPage() {
  return (
    <ModuleStage
      title="Live Chat WhatsApp"
      subtitle="Balas percakapan customer langsung dari web atau kelola mode AI."
      phaseLabel="Disiapkan untuk Fase 8"
      summary="Menu Live Chat dua arah seperti WhatsApp Web, terhubung ke service WhatsApp Bot self-hosted untuk pembalasan manual dan ambil alih dari AI."
      highlights={[
        "Menampilkan daftar percakapan masuk beserta mode AI Auto atau Ambil Alih Admin.",
        "Admin dapat membalas teks dan mengirim ulang invoice langsung dari chat.",
        "Dilengkapi status koneksi dan QR pairing WhatsApp Bot.",
      ]}
    />
  );
}
