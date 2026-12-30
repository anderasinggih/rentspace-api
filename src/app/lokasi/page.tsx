import { ArrowRight, ExternalLink, MapPin, MessageCircle } from "lucide-react";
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

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="mb-8">
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-950 dark:text-white sm:text-4xl">
            Lokasi &amp; Cabang Aktif
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
            Pilih lokasi pengambilan terdekat untuk melihat daftar unit yang
            ready dan arah Google Maps.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {site.branches.map((branch) => {
            const branchWa = buildWhatsAppOrderUrl(
              branch.phone || site.business.phone,
              `Halo ${site.business.name}, saya mau tanya ketersediaan sewa HP di ${branch.name}.`
            );
            return (
              <article
                key={branch.id}
                className="flex flex-col justify-between gap-5 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#141416]"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/lokasi/${branch.slug}`}
                      className="text-lg font-semibold text-zinc-950 hover:text-[#007aff] dark:text-white dark:hover:text-[#0a84ff]"
                    >
                      {branch.name}
                    </Link>
                    <span className="rounded-md border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      {branch.availableUnitCount} unit ready
                    </span>
                  </div>
                  <p className="flex items-start gap-2 text-sm text-zinc-600 dark:text-zinc-400">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
                    <span>{branch.address}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/lokasi/${branch.slug}`}
                    className="inline-flex items-center gap-1 rounded-xl border border-zinc-300 px-3.5 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    <span>Lihat Unit {branch.city}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  {branch.mapsUrl && (
                    <a
                      href={branch.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl border border-zinc-300 px-3.5 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      <span>Google Maps</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  <a
                    href={branchWa}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#007aff] px-3.5 py-2 text-xs font-medium text-white hover:opacity-90 dark:bg-[#0a84ff]"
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
