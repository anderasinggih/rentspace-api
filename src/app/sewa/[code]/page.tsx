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
      ? ` Tarif mulai ${formatRupiah(site.lowestStartingPrice)}.`
      : "";
  const title = `Sewa iPhone untuk ${purpose.label}${citySuffix} — ${site.business.name}`;
  const description = `Rekomendasi sewa iPhone & HP untuk keperluan ${purpose.label}${citySuffix}.${priceHint} Booking cepat via WhatsApp dengan jadwal fleksibel.`;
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

      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Kembali ke Beranda</span>
        </Link>

        <div className="mt-6 mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-2">
            <h1 className="text-3xl font-semibold tracking-tight text-zinc-950 dark:text-white sm:text-4xl">
              Sewa iPhone untuk {purpose.label}
              {citySuffix}
            </h1>
            <p className="max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
              Unit baterai sehat dan kamera jernih siap dipakai untuk{" "}
              {purpose.label.toLowerCase()}. Pilih durasi sesuai jadwal acaramu
              dengan DP minimal {site.business.minDpPercent}% atau bayar saat
              pengambilan.
            </p>
          </div>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#007aff] px-5 py-2.5 text-xs font-medium text-white hover:opacity-90 dark:bg-[#0a84ff] sm:text-sm"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Konsultasi Unit via WA</span>
          </a>
        </div>

        <ModelCatalogGrid
          models={site.models}
          businessName={site.business.name}
          businessPhone={site.business.phone}
          purposeLabel={purpose.label}
        />

        {otherPurposes.length > 0 && (
          <div className="mt-12 border-t border-zinc-200 pt-8 dark:border-zinc-800">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Kebutuhan Sewa Lainnya
            </h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {otherPurposes.map((item) => (
                <Link
                  key={item.code}
                  href={`/sewa/${item.code}`}
                  className="rounded-full border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#141416] dark:text-zinc-300 dark:hover:border-zinc-600"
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
