import { ArrowLeft, ExternalLink, MapPin, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/public/json-ld";
import { ModelCatalogGrid } from "@/components/public/model-card-list";
import { PublicShell } from "@/components/public/public-shell";
import { formatRupiah } from "@/lib/format";
import {
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  buildLocalBusinessJsonLd,
  buildWhatsAppOrderUrl,
} from "@/lib/seo";
import {
  findPublicBranchBySlug,
  getPublicSiteData,
} from "@/services/public-site.service";

export const dynamic = "force-dynamic";

interface BranchDetailPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: BranchDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const site = await getPublicSiteData();
  const branch = findPublicBranchBySlug(site, slug);
  if (!branch) {
    return { title: `Lokasi Tidak Ditemukan — ${site.business.name}` };
  }

  const title = `Sewa iPhone & HP ${branch.city} (${branch.name}) — ${site.business.name}`;
  const description = `Layanan sewa iPhone dan HP di ${branch.city} (${branch.name}). Alamat: ${branch.address}. ${branch.availableUnitCount} unit ready, booking cepat via WhatsApp.`;
  const canonical = buildCanonicalUrl(
    site.business.publicBaseUrl,
    `/lokasi/${branch.slug}`
  );

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical, type: "website" },
  };
}

export default async function PublicBranchDetailPage({
  params,
}: BranchDetailPageProps) {
  const { slug } = await params;
  const site = await getPublicSiteData();
  const branch = findPublicBranchBySlug(site, slug);
  if (!branch) {
    notFound();
  }

  const branchModels = site.models.filter((model) =>
    model.branchIds.includes(branch.id)
  );
  const displayedModels = branchModels.length > 0 ? branchModels : site.models;
  const canonical = buildCanonicalUrl(
    site.business.publicBaseUrl,
    `/lokasi/${branch.slug}`
  );
  const waHref = buildWhatsAppOrderUrl(
    branch.phone || site.business.phone,
    `Halo ${site.business.name}, saya mau sewa HP di ${branch.name} (${branch.city}). Bisa info unit yang ready?`
  );

  const jsonLd = [
    buildBreadcrumbJsonLd([
      {
        name: "Beranda",
        url: buildCanonicalUrl(site.business.publicBaseUrl, "/"),
      },
      {
        name: "Lokasi",
        url: buildCanonicalUrl(site.business.publicBaseUrl, "/lokasi"),
      },
      { name: branch.name, url: canonical },
    ]),
    buildLocalBusinessJsonLd({
      name: `${site.business.name} — ${branch.name}`,
      description: `Sewa iPhone & HP area ${branch.city} dengan jadwal transparan dan invoice digital.`,
      url: canonical,
      telephone: branch.phone || site.business.phone,
      address: branch.address,
      city: branch.city,
      priceRange: site.lowestStartingPrice
        ? `Mulai ${formatRupiah(site.lowestStartingPrice)}`
        : null,
    }),
  ];

  return (
    <PublicShell site={site} activeNav="lokasi">
      <JsonLd data={jsonLd} />

      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <Link
          href="/lokasi"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Semua Lokasi</span>
        </Link>

        <div className="mt-6 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#141416] sm:p-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="space-y-3">
              <p className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-[#f5f5f7] px-3 py-1 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:bg-black dark:text-zinc-300">
                <MapPin className="h-3.5 w-3.5 text-[#007aff] dark:text-[#0a84ff]" />
                <span>
                  {branch.city} · {branch.availableUnitCount} unit ready
                </span>
              </p>
              <h1 className="text-3xl font-semibold tracking-tight text-zinc-950 dark:text-white sm:text-4xl">
                Sewa iPhone &amp; HP {branch.city} — {branch.name}
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                {branch.address}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {branch.mapsUrl && (
                <a
                  href={branch.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 px-4 py-2.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800 sm:text-sm"
                >
                  <span>Buka Google Maps</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#007aff] px-5 py-2.5 text-xs font-medium text-white hover:opacity-90 dark:bg-[#0a84ff] sm:text-sm"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Booking {branch.city}</span>
              </a>
            </div>
          </div>
        </div>

        <div className="mt-10 space-y-4">
          <h2 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-white">
            Unit Tersedia di {branch.name}
          </h2>
          <ModelCatalogGrid
            models={displayedModels}
            businessName={site.business.name}
            businessPhone={branch.phone || site.business.phone}
            branchName={branch.name}
          />
        </div>
      </section>
    </PublicShell>
  );
}
