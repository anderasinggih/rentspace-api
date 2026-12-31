import { ArrowLeft, ArrowRight, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/public/json-ld";
import { PublicShell } from "@/components/public/public-shell";
import { formatRupiah } from "@/lib/format";
import {
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  buildProductJsonLd,
  buildWhatsAppOrderUrl,
  formatDurationLabelId,
} from "@/lib/seo";
import {
  findPublicModelBySlug,
  getPublicSiteData,
} from "@/services/public-site.service";

export const dynamic = "force-dynamic";

interface ModelDetailPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: ModelDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const site = await getPublicSiteData();
  const model = findPublicModelBySlug(site, slug);
  if (!model) {
    return { title: `Unit Tidak Ditemukan — ${site.business.name}` };
  }

  const citySuffix = site.primaryCity ? ` di ${site.primaryCity}` : "";
  const priceText =
    model.lowestPrice !== null
      ? ` mulai ${formatRupiah(model.lowestPrice)}`
      : "";
  const title = `Sewa ${model.name} (${model.storageSpec})${citySuffix} — ${site.business.name}`;
  const description = `Sewa ${model.name} ${model.storageSpec}${citySuffix}${priceText}. Pesan cepat lewat WhatsApp ${site.business.name}.`;
  const canonical = buildCanonicalUrl(
    site.business.publicBaseUrl,
    `/katalog/${model.slug}`
  );

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical, type: "website" },
  };
}

export default async function PublicModelDetailPage({
  params,
}: ModelDetailPageProps) {
  const { slug } = await params;
  const site = await getPublicSiteData();
  const model = findPublicModelBySlug(site, slug);

  if (!model) {
    notFound();
  }

  const citySuffix = site.primaryCity ? ` di ${site.primaryCity}` : "";
  const canonical = buildCanonicalUrl(
    site.business.publicBaseUrl,
    `/katalog/${model.slug}`
  );
  const waHref = buildWhatsAppOrderUrl(
    site.business.phone,
    `Halo ${site.business.name}, saya mau booking sewa ${model.name} (${model.storageSpec}). Apakah unit ready?`
  );

  const modelBranches = site.branches.filter((branch) =>
    model.branchIds.includes(branch.id)
  );
  const otherModels = site.models.filter((item) => item.id !== model.id);

  const jsonLd: Array<Record<string, unknown>> = [
    buildBreadcrumbJsonLd([
      {
        name: "Beranda",
        url: buildCanonicalUrl(site.business.publicBaseUrl, "/"),
      },
      {
        name: "Katalog",
        url: buildCanonicalUrl(site.business.publicBaseUrl, "/katalog"),
      },
      { name: model.name, url: canonical },
    ]),
  ];

  if (model.lowestPrice !== null && model.highestPrice !== null) {
    jsonLd.push(
      buildProductJsonLd({
        name: `Sewa ${model.name} ${model.storageSpec}`,
        brand: model.brand,
        description: `Layanan sewa ${model.name} (${model.storageSpec})${citySuffix} dari ${site.business.name}.`,
        url: canonical,
        lowPrice: model.lowestPrice,
        highPrice: model.highestPrice,
        offerCount: Math.max(1, model.tiers.length),
        available: model.availableCount > 0,
      })
    );
  }

  const batteryText =
    model.minBatteryHealth !== null && model.maxBatteryHealth !== null
      ? model.minBatteryHealth === model.maxBatteryHealth
        ? `${model.minBatteryHealth}%`
        : `${model.minBatteryHealth}% – ${model.maxBatteryHealth}%`
      : "Terawat";

  return (
    <PublicShell site={site} activeNav="katalog">
      <JsonLd data={jsonLd} />

      <section className="mx-auto max-w-5xl px-4 py-8 pb-16 sm:px-6 sm:py-12">
        <Link
          href="/katalog"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-500 hover:text-zinc-950"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Kembali ke Katalog</span>
        </Link>

        <div className="mt-6 space-y-8">
          <div className="flex flex-col justify-between gap-4 border-b border-zinc-200 pb-6 sm:flex-row sm:items-end">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-emerald-600">
                {model.availableCount > 0
                  ? `${model.availableCount} unit ready`
                  : "Tanya jadwal di WA"}
              </p>
              <h1 className="text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl">
                Sewa {model.name} ({model.storageSpec}){citySuffix}
              </h1>
              <p className="text-sm text-zinc-600">
                {model.brand} · Battery Health {batteryText}
                {model.colors.length > 0
                  ? ` · Warna: ${model.colors.join(", ")}`
                  : ""}
              </p>
            </div>

            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 w-fit shrink-0 items-center gap-2 rounded-full bg-[#007aff] px-6 text-sm font-semibold text-white transition-opacity hover:opacity-90"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Booking via WA</span>
            </a>
          </div>

          <div className="space-y-3">
            <h2 className="text-lg font-bold text-zinc-950">Harga Sewa</h2>
            <div className="divide-y divide-zinc-200 border-y border-zinc-200">
              {model.tiers.length === 0 ? (
                <p className="py-5 text-sm text-zinc-500">
                  Hubungi WhatsApp untuk informasi tarif.
                </p>
              ) : (
                model.tiers.map((tier, idx) => (
                  <div
                    key={`${tier.durationHours}-${tier.branchId ?? "all"}-${idx}`}
                    className="flex items-center justify-between py-3.5 text-sm"
                  >
                    <div>
                      <span className="font-semibold text-zinc-950">
                        {formatDurationLabelId(tier.durationHours)}
                      </span>
                      {tier.branchName && (
                        <span className="ml-2 text-xs text-zinc-500">
                          {tier.branchName}
                        </span>
                      )}
                    </div>
                    <p className="text-base font-bold tabular-nums text-zinc-950">
                      {formatRupiah(tier.price)}
                    </p>
                  </div>
                ))
              )}
            </div>
            <p className="text-xs text-zinc-500">
              DP minimal {site.business.minDpPercent}% atau bayar saat ambil
              unit.
            </p>
          </div>

          {modelBranches.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-lg font-bold text-zinc-950">
                Tersedia di Cabang
              </h2>
              <div className="divide-y divide-zinc-200 border-y border-zinc-200">
                {modelBranches.map((branch) => (
                  <Link
                    key={branch.id}
                    href={`/lokasi/${branch.slug}`}
                    className="flex items-center justify-between gap-4 py-3.5 hover:text-[#007aff]"
                  >
                    <div>
                      <p className="text-sm font-bold text-zinc-950">
                        {branch.name}
                      </p>
                      <p className="text-xs text-zinc-500">{branch.address}</p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-zinc-400" />
                  </Link>
                ))}
              </div>
            </div>
          )}

          {otherModels.length > 0 && (
            <div className="space-y-3 pt-2">
              <h2 className="text-lg font-bold text-zinc-950">Unit Lainnya</h2>
              <div className="divide-y divide-zinc-200 border-y border-zinc-200">
                {otherModels.map((item) => (
                  <Link
                    key={item.id}
                    href={`/katalog/${item.slug}`}
                    className="flex items-center justify-between gap-4 py-3.5"
                  >
                    <div>
                      <p className="text-sm font-bold text-zinc-950 hover:text-[#007aff]">
                        {item.name} ({item.storageSpec})
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-sm font-semibold tabular-nums text-zinc-900">
                      {item.lowestPrice !== null && (
                        <span>{formatRupiah(item.lowestPrice)}</span>
                      )}
                      <ArrowRight className="h-4 w-4 text-zinc-400" />
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </PublicShell>
  );
}
