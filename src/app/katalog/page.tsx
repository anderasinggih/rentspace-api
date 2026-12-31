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
  const description = `Daftar lengkap iPhone & HP yang tersedia untuk disewa${citySuffix} lengkap dengan harga dan stok.`;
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
      <section className="mx-auto max-w-5xl px-4 py-8 pb-16 sm:px-6 sm:py-12">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl">
              Katalog HP{citySuffix}
            </h1>
            <p className="text-sm text-zinc-600">
              Pilih unit lalu klik Sewa untuk pesan lewat WhatsApp.
            </p>
          </div>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#007aff] px-5 text-xs font-semibold text-white transition-opacity hover:opacity-90 sm:text-sm"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Tanya Stok</span>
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
