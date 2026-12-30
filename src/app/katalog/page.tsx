import { MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import { JsonLd } from "@/components/public/json-ld";
import { ModelCatalogGrid } from "@/components/public/model-card-list";
import { PublicShell } from "@/components/public/public-shell";
import {
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  buildWhatsAppOrderUrl,
} from "@/lib/seo";
import { getPublicSiteData } from "@/services/public-site.service";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const site = await getPublicSiteData();
  const citySuffix = site.primaryCity ? ` di ${site.primaryCity}` : "";
  const title = `Katalog Sewa iPhone & HP${citySuffix} — ${site.business.name}`;
  const description = `Daftar lengkap tipe iPhone & HP yang tersedia untuk disewa${citySuffix}. Cek kapasitas penyimpanan, kondisi baterai, dan harga sewa per durasi.`;
  const canonical = buildCanonicalUrl(site.business.publicBaseUrl, "/katalog");

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical, type: "website" },
  };
}

export default async function PublicCatalogPage() {
  const site = await getPublicSiteData();
  const citySuffix = site.primaryCity ? ` di ${site.primaryCity}` : "";
  const waHref = buildWhatsAppOrderUrl(
    site.business.phone,
    `Halo ${site.business.name}, saya lihat katalog web dan mau tanya ketersediaan unit.`
  );

  const breadcrumb = buildBreadcrumbJsonLd([
    { name: "Beranda", url: buildCanonicalUrl(site.business.publicBaseUrl, "/") },
    {
      name: "Katalog Unit",
      url: buildCanonicalUrl(site.business.publicBaseUrl, "/katalog"),
    },
  ]);

  return (
    <PublicShell site={site} activeNav="katalog">
      <JsonLd data={breadcrumb} />
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-zinc-950 dark:text-white sm:text-4xl">
              Katalog Sewa HP{citySuffix}
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
              Pilih tipe unit untuk melihat rincian tarif per durasi, warna yang
              tersedia, dan pesan langsung lewat WhatsApp.
            </p>
          </div>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#007aff] px-5 py-2.5 text-xs font-medium text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff] sm:text-sm"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Tanya Stok via WA</span>
          </a>
        </div>

        <ModelCatalogGrid
          models={site.models}
          businessName={site.business.name}
          businessPhone={site.business.phone}
        />
      </section>
    </PublicShell>
  );
}
