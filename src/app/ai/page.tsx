import { ModuleStage } from "@/components/module-stage";

export const dynamic = "force-dynamic";

export default function AiPage() {
  return (
    <ModuleStage
      title="Gemini AI & Knowledge .md"
      subtitle="Model manual, 10 API Key failover, serta import dan export rules .md."
      phaseLabel="Disiapkan untuk Fase 7"
      summary="Pengaturan otak AI untuk melayani pemesanan WhatsApp dan follow-up otomatis dengan ketahanan pool 10 kunci API Gemini."
      highlights={[
        "Nama model Gemini diketik manual dari halaman Pengaturan atau menu AI.",
        "Pool 10 API Key terenkripsi dengan rotasi failover seamless saat rate limit atau gangguan transien.",
        "Editor rules Markdown dengan fitur Import file .md dan Export file .md langsung.",
      ]}
    />
  );
}
