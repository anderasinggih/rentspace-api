import { ArrowLeft, MessageCircle } from "lucide-react";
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
  buildWhatsAppOrderUrl,
} from "@/lib/seo";
import {
  findPublicPurposeByCode,
  getPublicSiteData,
} from "@/services/public-site.service";

export const dynamic = "force-dynamic";

interface PurposeSeoPageProps {
  params: Promise<{ code: string }>;
}

export async function generateMetadata({
  params,
}: PurposeSeoPageProps): Promise<Metadata> {
  const { code } = await params;
  const site = await getPublicSiteData();
  const purpose = findPublicPurposeByCode(site, code);
  if (!purpose) {
    return { title: `Halaman Tidak Ditemukan — ${site.business.name}` };
  }

  const citySuffix = site.primaryCity ? ` di ${site.primaryCity}` : "";
  const priceHint =
    site.lowestStartingPrice !== null
      ? ` Mulai ${formatRupiah(site.lowestStartingPrice)}.`
      : "";
  const title = `Sewa iPhone untuk ${purpose.label}${citySuffix} — ${site.business.name}`;
  const description = `Sewa iPhone & HP untuk ${purpose.label}${citySuffix}.${priceHint} Booking cepat via WhatsApp.`;
  const canonical = buildCanonicalUrl(
    site.business.publicBaseUrl,
    `/sewa/${purpose.code}`
  );

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical, type: "website" },
  };
}

export default async function PublicPurposeSeoPage({
  params,
}: PurposeSeoPageProps) {
  const { code } = await params;
  const site = await getPublicSiteData();
  const purpose = findPublicPurposeByCode(site, code);
  if (!purpose) {
    notFound();
  }

  const citySuffix = site.primaryCity ? ` di ${site.primaryCity}` : "";
  const canonical = buildCanonicalUrl(
    site.business.publicBaseUrl,
    `/sewa/${purpose.code}`
  );
  const waHref = buildWhatsAppOrderUrl(
    site.business.phone,
    `Halo ${site.business.name}, saya mau sewa HP untuk keperluan ${purpose.label}. Boleh dibantu rekomendasi unitnya?`
  );

  const otherPurposes = site.purposes.filter(
    (item) => item.code !== purpose.code
  );

  const breadcrumb = buildBreadcrumbJsonLd([
    { name: "Beranda", url: buildCanonicalUrl(site.business.publicBaseUrl, "/") },
    { name: `Sewa untuk ${purpose.label}`, url: canonical },
  ]);

  return (
    <PublicShell site={site} activeNav="sewa">
      <JsonLd data={breadcrumb} />

      <section className="mx-auto max-w-5xl px-4 py-8 pb-16 sm:px-6 sm:py-12">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-500 hover:text-zinc-950"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Beranda</span>
        </Link>

        <div className="mt-6 mb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl">
              Sewa iPhone untuk {purpose.label}
              {citySuffix}
            </h1>
            <p className="text-sm text-zinc-600">
              DP minimal {site.business.minDpPercent}% atau bayar saat ambil
              unit.
            </p>
          </div>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#007aff] px-5 text-xs font-semibold text-white hover:opacity-90 sm:text-sm"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Tanya via WA</span>
          </a>
        </div>

        <ModelCatalogGrid
          models={site.models}
          businessName={site.business.name}
          businessPhone={site.business.phone}
          purposeLabel={purpose.label}
        />

        {otherPurposes.length > 0 && (
          <div className="mt-10 space-y-3">
            <h2 className="text-sm font-bold text-zinc-950">
              Keperluan Lainnya
            </h2>
            <div className="flex flex-wrap gap-2">
              {otherPurposes.map((item) => (
                <Link
                  key={item.code}
                  href={`/sewa/${item.code}`}
                  className="rounded-full bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-900 hover:bg-zinc-200"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>
    </PublicShell>
  );
}
