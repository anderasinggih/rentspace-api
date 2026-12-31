import { ArrowLeft, ExternalLink, MessageCircle } from "lucide-react";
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
  const description = `Sewa iPhone dan HP di ${branch.city} (${branch.name}). Alamat: ${branch.address}. Booking cepat lewat WhatsApp.`;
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
      description: `Sewa iPhone & HP area ${branch.city}.`,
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

      <section className="mx-auto max-w-5xl px-4 py-8 pb-16 sm:px-6 sm:py-12">
        <Link
          href="/lokasi"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-500 hover:text-zinc-950"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Semua Lokasi</span>
        </Link>

        <div className="mt-6 flex flex-col justify-between gap-4 border-b border-zinc-200 pb-6 sm:flex-row sm:items-end">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-emerald-600">
              {branch.city} · {branch.availableUnitCount} unit ready
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl">
              {branch.name}
            </h1>
            <p className="text-sm text-zinc-600">{branch.address}</p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {branch.mapsUrl && (
              <a
                href={branch.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-zinc-950 px-4 text-xs font-semibold text-white hover:opacity-90 sm:text-sm"
              >
                <span>Google Maps</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#007aff] px-5 text-xs font-semibold text-white hover:opacity-90 sm:text-sm"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Booking {branch.city}</span>
            </a>
          </div>
        </div>

        <div className="mt-8 space-y-4">
          <h2 className="text-lg font-bold tracking-tight text-zinc-950">
            Unit di {branch.name}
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
