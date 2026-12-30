import {
  ArrowLeft,
  ArrowRight,
  BatteryCharging,
  MapPin,
  MessageCircle,
  Smartphone,
} from "lucide-react";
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
  const description = `Sewa ${model.name} ${model.storageSpec}${citySuffix}${priceText}. ${model.availableCount > 0 ? `${model.availableCount} unit ready` : "Cek jadwal real-time"} via WhatsApp ${site.business.name}.`;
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

  return (
    <PublicShell site={site} activeNav="katalog">
      <JsonLd data={jsonLd} />

      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <Link
          href="/katalog"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Kembali ke Katalog</span>
        </Link>

        <div className="mt-6 grid gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md border border-zinc-200 bg-white px-2.5 py-0.5 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:bg-[#141416] dark:text-zinc-300">
                  {model.brand} · {model.categoryName}
                </span>
                <span
                  className={`rounded-md border px-2.5 py-0.5 text-xs font-medium ${
                    model.availableCount > 0
                      ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      : "border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400"
                  }`}
                >
                  {model.availableCount > 0
                    ? `${model.availableCount} unit ready`
                    : "Cek jadwal di WA"}
                </span>
              </div>

              <h1 className="text-3xl font-semibold tracking-tight text-zinc-950 dark:text-white sm:text-4xl">
                Sewa {model.name} ({model.storageSpec}){citySuffix}
              </h1>

              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-base">
                Unit {model.name} berkapasitas {model.storageSpec} siap dipakai
                untuk konser, konten foto-video, wisuda, maupun kebutuhan harian
                dengan booking terjadwal dan invoice digital.
              </p>
            </div>

            <dl className="grid grid-cols-2 gap-4 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#141416] sm:grid-cols-3">
              <div>
                <dt className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                  <Smartphone className="h-3.5 w-3.5" />
                  <span>Penyimpanan</span>
                </dt>
                <dd className="mt-1 text-sm font-semibold text-zinc-950 dark:text-white">
                  {model.storageSpec}
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                  <BatteryCharging className="h-3.5 w-3.5" />
                  <span>Battery Health</span>
                </dt>
                <dd className="mt-1 text-sm font-semibold tabular-nums text-zinc-950 dark:text-white">
                  {model.minBatteryHealth !== null &&
                  model.maxBatteryHealth !== null
                    ? model.minBatteryHealth === model.maxBatteryHealth
                      ? `${model.minBatteryHealth}%`
                      : `${model.minBatteryHealth}% – ${model.maxBatteryHealth}%`
                    : "Terawat"}
                </dd>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <dt className="text-xs text-zinc-500 dark:text-zinc-400">
                  Pilihan Warna
                </dt>
                <dd className="mt-1 text-sm font-semibold text-zinc-950 dark:text-white">
                  {model.colors.length > 0 ? model.colors.join(", ") : "-"}
                </dd>
              </div>
            </dl>

            {modelBranches.length > 0 && (
              <div className="space-y-3">
                <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
                  Tersedia di Cabang
                </h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {modelBranches.map((branch) => (
                    <Link
                      key={branch.id}
                      href={`/lokasi/${branch.slug}`}
                      className="rounded-2xl border border-zinc-200 bg-white p-4 transition-colors hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#141416] dark:hover:border-zinc-600"
                    >
                      <p className="flex items-center gap-1.5 text-sm font-semibold text-zinc-950 dark:text-white">
                        <MapPin className="h-3.5 w-3.5 text-[#007aff] dark:text-[#0a84ff]" />
                        <span>{branch.name}</span>
                      </p>
                      <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                        {branch.address}
                      </p>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-5">
            <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#141416]">
              <div className="border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
                <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
                  Daftar Tarif Sewa {model.name}
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  DP minimal {site.business.minDpPercent}% atau bayar saat
                  pengambilan unit.
                </p>
              </div>

              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {model.tiers.length === 0 ? (
                  <p className="px-5 py-6 text-sm text-zinc-500 dark:text-zinc-400">
                    Hubungi WhatsApp kami untuk penawaran tarif durasi khusus.
                  </p>
                ) : (
                  model.tiers.map((tier, idx) => (
                    <div
                      key={`${tier.durationHours}-${tier.branchId ?? "all"}-${idx}`}
                      className="flex items-center justify-between px-5 py-3.5 text-sm"
                    >
                      <div>
                        <p className="font-medium text-zinc-900 dark:text-zinc-100">
                          {formatDurationLabelId(tier.durationHours)}
                        </p>
                        {tier.branchName && (
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            {tier.branchName}
                          </p>
                        )}
                      </div>
                      <p className="font-semibold tabular-nums text-zinc-950 dark:text-white">
                        {formatRupiah(tier.price)}
                      </p>
                    </div>
                  ))
                )}
              </div>

              <div className="border-t border-zinc-200 bg-[#f5f5f7] p-5 dark:border-zinc-800 dark:bg-black/60">
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#007aff] px-5 py-3 text-sm font-medium text-white transition-opacity hover:opacity-90 active:scale-[0.99] dark:bg-[#0a84ff]"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Booking {model.name} via WhatsApp</span>
                </a>
              </div>
            </div>
          </div>
        </div>

        {otherModels.length > 0 && (
          <div className="mt-14 border-t border-zinc-200 pt-10 dark:border-zinc-800">
            <h2 className="text-lg font-semibold text-zinc-950 dark:text-white">
              Pilihan Unit Lainnya
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {otherModels.map((item) => (
                <Link
                  key={item.id}
                  href={`/katalog/${item.slug}`}
                  className="flex items-center justify-between rounded-2xl border border-zinc-200 bg-white px-4 py-3.5 transition-colors hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#141416] dark:hover:border-zinc-600"
                >
                  <div>
                    <p className="text-sm font-semibold text-zinc-950 dark:text-white">
                      {item.name}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {item.storageSpec}
                      {item.lowestPrice !== null
                        ? ` · Mulai ${formatRupiah(item.lowestPrice)}`
                        : ""}
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-zinc-400" />
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>
    </PublicShell>
  );
}
