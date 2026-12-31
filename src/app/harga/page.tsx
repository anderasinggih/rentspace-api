import { MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/public/json-ld";
import { PublicShell } from "@/components/public/public-shell";
import { formatRupiah } from "@/lib/format";
import {
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  buildWhatsAppOrderUrl,
  formatDurationLabelId,
} from "@/lib/seo";
import { getPublicSiteData } from "@/services/public-site.service";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const site = await getPublicSiteData();
  const citySuffix = site.primaryCity ? ` di ${site.primaryCity}` : "";
  const title = `Daftar Harga Sewa iPhone & HP${citySuffix} — ${site.business.name}`;
  const description = `Daftar harga sewa iPhone dan HP${citySuffix} berdasarkan durasi di ${site.business.name}.`;
  const canonical = buildCanonicalUrl(site.business.publicBaseUrl, "/harga");

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical, type: "website" },
  };
}

export default async function PublicPricingPage() {
  const site = await getPublicSiteData();
  const citySuffix = site.primaryCity ? ` di ${site.primaryCity}` : "";
  const waHref = buildWhatsAppOrderUrl(
    site.business.phone,
    `Halo ${site.business.name}, saya mau tanya daftar harga dan ketersediaan unit.`
  );

  const uniqueDurations = Array.from(
    new Set(
      site.models.flatMap((model) => model.tiers.map((t) => t.durationHours))
    )
  ).sort((a, b) => a - b);

  const breadcrumb = buildBreadcrumbJsonLd([
    { name: "Beranda", url: buildCanonicalUrl(site.business.publicBaseUrl, "/") },
    {
      name: "Daftar Harga",
      url: buildCanonicalUrl(site.business.publicBaseUrl, "/harga"),
    },
  ]);

  return (
    <PublicShell site={site} activeNav="harga">
      <JsonLd data={breadcrumb} />

      <section className="mx-auto max-w-5xl px-4 py-8 pb-16 sm:px-6 sm:py-12">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-3xl font-bold tracking-tight text-zinc-950 sm:text-4xl">
              Daftar Harga{citySuffix}
            </h1>
            <p className="text-sm text-zinc-600">
              Minimal DP {site.business.minDpPercent}% · Toleransi telat{" "}
              {site.business.lateToleranceMinutes} menit
              {site.business.lateFeePerHour > 0
                ? ` · Denda ${formatRupiah(site.business.lateFeePerHour)}/jam`
                : ""}
            </p>
          </div>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#007aff] px-5 text-xs font-semibold text-white transition-opacity hover:opacity-90 sm:text-sm"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Booking WA</span>
          </a>
        </div>

        <div className="overflow-x-auto border-y border-zinc-200">
          <table className="w-full min-w-[540px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-xs font-semibold text-zinc-500">
                <th className="py-3 pr-4">Unit</th>
                <th className="px-3 py-3">Storage</th>
                {uniqueDurations.map((hours) => (
                  <th key={hours} className="px-3 py-3 text-right">
                    {formatDurationLabelId(hours)}
                  </th>
                ))}
                <th className="py-3 pl-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {site.models.map((model) => {
                const modelWa = buildWhatsAppOrderUrl(
                  site.business.phone,
                  `Halo ${site.business.name}, saya mau booking ${model.name} (${model.storageSpec}).`
                );
                return (
                  <tr key={model.id}>
                    <td className="py-3.5 pr-4 font-bold text-zinc-950">
                      <Link
                        href={`/katalog/${model.slug}`}
                        className="hover:text-[#007aff]"
                      >
                        {model.name}
                      </Link>
                    </td>
                    <td className="px-3 py-3.5 text-zinc-600">
                      {model.storageSpec}
                    </td>
                    {uniqueDurations.map((hours) => {
                      const matched = model.tiers.find(
                        (t) => t.durationHours === hours
                      );
                      return (
                        <td
                          key={hours}
                          className="px-3 py-3.5 text-right font-semibold tabular-nums text-zinc-950"
                        >
                          {matched ? formatRupiah(matched.price) : "—"}
                        </td>
                      );
                    })}
                    <td className="py-3.5 pl-4 text-right">
                      <a
                        href={modelWa}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex rounded-xl bg-[#007aff] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                      >
                        Pesan
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {site.promos.length > 0 && (
          <div className="mt-10 space-y-3">
            <h2 className="text-lg font-bold tracking-tight text-zinc-950">
              Promo Aktif
            </h2>
            <div className="divide-y divide-zinc-200 border-y border-zinc-200">
              {site.promos.map((promo) => (
                <div
                  key={promo.code}
                  className="flex items-center justify-between gap-4 py-4"
                >
                  <div>
                    <p className="text-sm font-bold text-zinc-950">
                      {promo.name}
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      Diskon{" "}
                      {promo.discountType === "percent"
                        ? `${promo.discountValue}%`
                        : formatRupiah(promo.discountValue)}{" "}
                      · Min. {formatDurationLabelId(promo.minDurationHours)} ·
                      Min. {formatRupiah(promo.minOrderAmount)}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-lg bg-zinc-950 px-3 py-1 font-mono text-xs font-semibold text-white">
                    {promo.code}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </PublicShell>
  );
}
