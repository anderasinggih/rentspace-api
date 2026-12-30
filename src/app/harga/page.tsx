import { MessageCircle, Tag } from "lucide-react";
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
  const description = `Tabel lengkap harga sewa iPhone dan HP${citySuffix} berdasarkan durasi (12 jam, 24 jam, multi-hari) serta kode promo aktif di ${site.business.name}.`;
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

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-zinc-950 dark:text-white sm:text-4xl">
              Daftar Harga Sewa HP{citySuffix}
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
              Tarif resmi langsung dari database. Minimal DP{" "}
              {site.business.minDpPercent}%, toleransi telat{" "}
              {site.business.lateToleranceMinutes} menit
              {site.business.lateFeePerHour > 0
                ? `, denda keterlambatan ${formatRupiah(site.business.lateFeePerHour)}/jam.`
                : "."}
            </p>
          </div>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#007aff] px-5 py-2.5 text-xs font-medium text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff] sm:text-sm"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Booking via WA</span>
          </a>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#141416]">
          <table className="w-full min-w-[600px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-[#f5f5f7] text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:border-zinc-800 dark:bg-black/60 dark:text-zinc-400">
                <th className="px-5 py-3.5">Model Unit</th>
                <th className="px-4 py-3.5">Storage</th>
                {uniqueDurations.map((hours) => (
                  <th key={hours} className="px-4 py-3.5 text-right">
                    {formatDurationLabelId(hours)}
                  </th>
                ))}
                <th className="px-5 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800/80">
              {site.models.map((model) => {
                const modelWa = buildWhatsAppOrderUrl(
                  site.business.phone,
                  `Halo ${site.business.name}, saya mau booking ${model.name} (${model.storageSpec}).`
                );
                return (
                  <tr
                    key={model.id}
                    className="transition-colors hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40"
                  >
                    <td className="px-5 py-4 font-semibold text-zinc-950 dark:text-white">
                      <Link
                        href={`/katalog/${model.slug}`}
                        className="hover:text-[#007aff] dark:hover:text-[#0a84ff]"
                      >
                        {model.name}
                      </Link>
                    </td>
                    <td className="px-4 py-4 text-zinc-600 dark:text-zinc-400">
                      {model.storageSpec}
                    </td>
                    {uniqueDurations.map((hours) => {
                      const matched = model.tiers.find(
                        (t) => t.durationHours === hours
                      );
                      return (
                        <td
                          key={hours}
                          className="px-4 py-4 text-right font-medium tabular-nums text-zinc-900 dark:text-zinc-100"
                        >
                          {matched ? formatRupiah(matched.price) : "—"}
                        </td>
                      );
                    })}
                    <td className="px-5 py-4 text-right">
                      <a
                        href={modelWa}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#007aff] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 dark:bg-[#0a84ff]"
                      >
                        <span>Pesan</span>
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {site.promos.length > 0 && (
          <div className="mt-12 space-y-4">
            <h2 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-white">
              Voucher Promo Aktif
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              {site.promos.map((promo) => (
                <div
                  key={promo.code}
                  className="flex items-start justify-between gap-4 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#141416]"
                >
                  <div>
                    <p className="text-base font-semibold text-zinc-950 dark:text-white">
                      {promo.name}
                    </p>
                    <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                      Potongan{" "}
                      {promo.discountType === "percent"
                        ? `${promo.discountValue}%`
                        : formatRupiah(promo.discountValue)}{" "}
                      · Min. durasi {formatDurationLabelId(promo.minDurationHours)}{" "}
                      · Min. transaksi {formatRupiah(promo.minOrderAmount)}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 py-1 font-mono text-xs font-semibold text-zinc-900 dark:border-zinc-700 dark:bg-black dark:text-zinc-100">
                    <Tag className="h-3 w-3" />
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
