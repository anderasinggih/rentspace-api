import { ArrowRight, ExternalLink, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/public/json-ld";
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
  const title = `Lokasi & Cabang Sewa HP — ${site.business.name}`;
  const description = `Daftar cabang aktif ${site.business.name} lengkap dengan alamat, link Google Maps, dan ketersediaan unit sewa HP.`;
  const canonical = buildCanonicalUrl(site.business.publicBaseUrl, "/lokasi");

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical, type: "website" },
  };
}

export default async function PublicLocationsPage() {
  const site = await getPublicSiteData();
  const breadcrumb = buildBreadcrumbJsonLd([
    { name: "Beranda", url: buildCanonicalUrl(site.business.publicBaseUrl, "/") },
    {
      name: "Lokasi Cabang",
      url: buildCanonicalUrl(site.business.publicBaseUrl, "/lokasi"),
    },
  ]);

  return (
    <PublicShell site={site} activeNav="lokasi">
      <JsonLd data={breadcrumb} />

      <section className="mx-auto max-w-5xl px-4 py-8 pb-16 sm:px-6 sm:py-12">
        <div className="mb-6 space-y-1">
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl">
            Lokasi Cabang
          </h1>
          <p className="text-sm text-zinc-600">
            Pilih cabang terdekat untuk cek unit atau buka Google Maps.
          </p>
        </div>

        <div className="divide-y divide-zinc-200 border-y border-zinc-200">
          {site.branches.map((branch) => {
            const branchWa = buildWhatsAppOrderUrl(
              branch.phone || site.business.phone,
              `Halo ${site.business.name}, saya mau tanya ketersediaan sewa HP di ${branch.name}.`
            );
            return (
              <article
                key={branch.id}
                className="flex flex-col justify-between gap-4 py-5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <Link
                      href={`/lokasi/${branch.slug}`}
                      className="text-base font-bold text-zinc-950 hover:text-[#007aff]"
                    >
                      {branch.name}
                    </Link>
                    <span className="text-xs font-semibold text-emerald-600">
                      {branch.availableUnitCount} unit ready
                    </span>
                  </div>
                  <p className="text-sm text-zinc-600">{branch.address}</p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Link
                    href={`/lokasi/${branch.slug}`}
                    className="inline-flex h-9 items-center gap-1 rounded-xl bg-zinc-100 px-3 text-xs font-semibold text-zinc-900 hover:bg-zinc-200"
                  >
                    <span>Lihat Unit</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  {branch.mapsUrl && (
                    <a
                      href={branch.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 items-center gap-1 rounded-xl bg-zinc-950 px-3 text-xs font-semibold text-white hover:opacity-90"
                    >
                      <span>Maps</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  <a
                    href={branchWa}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#007aff] px-3.5 text-xs font-semibold text-white hover:opacity-90"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>WhatsApp</span>
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </PublicShell>
  );
}
