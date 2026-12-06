import { ModuleStage } from "@/components/module-stage";

export const dynamic = "force-dynamic";

export default function UnitsPage() {
  return (
    <ModuleStage
      title="Unit & Cabang"
      subtitle="Kelola cabang, lokasi cabang, model HP, tier harga, dan stok fisik."
      phaseLabel="Disiapkan untuk Fase 3"
      summary="Pusat pengelolaan inventaris perangkat dan cabang operasional RentalPlus dengan tarif durasi yang sepenuhnya dapat dikustomisasi."
      highlights={[
        "Manajemen cabang beserta alamat, link peta, koordinat, dan jam operasional.",
        "Kategori, model perangkat, serta paket harga durasi per model atau per cabang.",
        "Data unit fisik (kode unit, IMEI, kondisi baterai) dan blokir jadwal maintenance.",
      ]}
    />
  );
}
