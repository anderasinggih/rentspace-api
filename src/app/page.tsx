import { ArrowRight, ExternalLink, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/public/json-ld";
import { ModelCatalogGrid } from "@/components/public/model-card-list";
import { PublicShell } from "@/components/public/public-shell";
import { formatRupiah } from "@/lib/format";
import {
  buildCanonicalUrl,
  buildFaqJsonLd,
  buildLocalBusinessJsonLd,
  buildWhatsAppOrderUrl,
  formatDurationLabelId,
} from "@/lib/seo";
import { getPublicSiteData } from "@/services/public-site.service";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const site = await getPublicSiteData();
  const citySuffix = site.primaryCity ? ` di ${site.primaryCity}` : "";
  const title = `Sewa iPhone${citySuffix} — ${site.business.name}`;
  const priceNote = site.lowestStartingPrice
    ? ` Mulai ${formatRupiah(site.lowestStartingPrice)}.`
    : "";
  const description = `${site.business.tagline || `Sewa iPhone & HP${citySuffix}`}.${priceNote} Booking langsung lewat WhatsApp, harga jelas, ambil di cabang.`;
  const canonical = buildCanonicalUrl(site.business.publicBaseUrl, "/");

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: site.business.name,
      locale: "id_ID",
      type: "website",
    },
  };
}

export default async function HomeLandingPage() {
  const site = await getPublicSiteData();
  const citySuffix = site.primaryCity ? ` di ${site.primaryCity}` : "";
  const mainWaHref = buildWhatsAppOrderUrl(
    site.business.phone,
    `Halo ${site.business.name}, saya mau booking sewa HP${citySuffix}. Bisa info unit yang ready?`
  );

  const faqItems = [
    {
      question: "Bagaimana cara sewanya?",
      answer: `Chat WhatsApp kami (${site.business.phone}), pilih HP dan jadwal sewa, lalu ambil unit di cabang.`,
    },
    {
      question: "Apa syarat untuk menyewa?",
      answer:
        "Isi data diri sesuai KTP (nama, alamat, email, nomor HP) dan tanda tangan surat sewa digital.",
    },
    {
      question: "Apakah harus DP dulu?",
      answer: `DP minimal ${site.business.minDpPercent}% lewat QRIS atau bisa bayar saat ambil unit sesuai kesepakatan.`,
    },
    {
      question: "Bagaimana jika telat mengembalikan?",
      answer: `Ada toleransi ${site.business.lateToleranceMinutes} menit.${site.business.lateFeePerHour > 0 ? ` Lewat dari itu dikenakan ${formatRupiah(site.business.lateFeePerHour)}/jam.` : ""}`,
    },
  ];

  const canonical = buildCanonicalUrl(site.business.publicBaseUrl, "/");
  const jsonLd = [
    buildLocalBusinessJsonLd({
      name: site.business.name,
      description:
        site.business.tagline || `Rental iPhone & HP${citySuffix}`,
      url: canonical,
      telephone: site.business.phone,
      address: site.business.address,
      city: site.primaryCity || null,
      priceRange: site.lowestStartingPrice
        ? `Mulai ${formatRupiah(site.lowestStartingPrice)}`
        : null,
    }),
    buildFaqJsonLd(faqItems),
  ];

  return (
    <PublicShell site={site} activeNav="home">
      <JsonLd data={jsonLd} />

      <section className="mx-auto max-w-5xl px-4 pt-10 pb-12 sm:px-6 sm:pt-16 sm:pb-16">
        <div className="max-w-2xl space-y-5">
          {site.primaryCity && (
            <p className="text-xs font-semibold text-[#007aff] sm:text-sm">
              {site.branches.length > 1
                ? `${site.branches.length} Cabang · ${site.primaryCity}`
                : site.primaryCity}
            </p>
          )}

          <h1 className="text-4xl font-bold tracking-tight text-zinc-950 sm:text-5xl">
            Sewa iPhone{citySuffix}, cepat lewat WhatsApp.
          </h1>

          <p className="text-base leading-relaxed text-zinc-600 sm:text-lg">
            {site.business.tagline ||
              "Pilih HP yang kamu mau, cek harga langsung, pesan via WhatsApp, lalu ambil di cabang."}
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <a
              href={mainWaHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-[#007aff] px-6 text-sm font-semibold text-white transition-opacity hover:opacity-90"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Chat WhatsApp</span>
            </a>
            <Link
              href="/harga"
              className="inline-flex h-11 items-center gap-1.5 rounded-full bg-zinc-100 px-5 text-sm font-semibold text-zinc-900 transition-colors hover:bg-zinc-200"
            >
              <span>Lihat Harga</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <dl className="mt-10 grid max-w-xl grid-cols-3 gap-6 border-t border-zinc-200 pt-6">
          <div>
            <dt className="text-xs text-zinc-500">Mulai Dari</dt>
            <dd className="mt-0.5 text-lg font-bold tabular-nums text-zinc-950 sm:text-2xl">
              {site.lowestStartingPrice !== null
                ? formatRupiah(site.lowestStartingPrice)
                : "-"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500">Unit Ready</dt>
            <dd className="mt-0.5 text-lg font-bold tabular-nums text-emerald-600 sm:text-2xl">
              {site.totalAvailableUnits} unit
            </dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500">Minimal DP</dt>
            <dd className="mt-0.5 text-lg font-bold tabular-nums text-zinc-950 sm:text-2xl">
              {site.business.minDpPercent}%
            </dd>
          </div>
        </dl>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-12">
        <div className="mb-4 flex items-baseline justify-between gap-3">
          <h2 className="text-xl font-bold tracking-tight text-zinc-950 sm:text-2xl">
            Unit &amp; Harga
          </h2>
          <Link
            href="/katalog"
            className="text-xs font-semibold text-[#007aff] hover:underline sm:text-sm"
          >
            Semua unit
          </Link>
        </div>

        <ModelCatalogGrid
          models={site.models}
          businessName={site.business.name}
          businessPhone={site.business.phone}
        />
      </section>

      <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-12">
        <h2 className="text-xl font-bold tracking-tight text-zinc-950 sm:text-2xl">
          Cara Sewa
        </h2>
        <div className="mt-6 grid gap-6 border-t border-zinc-200 pt-6 sm:grid-cols-3">
          <div className="space-y-1">
            <p className="text-xs font-bold text-[#007aff]">01</p>
            <h3 className="text-sm font-bold text-zinc-950">Chat WhatsApp</h3>
            <p className="text-sm text-zinc-600">
              Pilih tipe HP, tanggal, dan lama sewa.
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-bold text-[#007aff]">02</p>
            <h3 className="text-sm font-bold text-zinc-950">Konfirmasi</h3>
            <p className="text-sm text-zinc-600">
              DP minimal {site.business.minDpPercent}% atau bayar saat ambil.
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-bold text-[#007aff]">03</p>
            <h3 className="text-sm font-bold text-zinc-950">Ambil Unit</h3>
            <p className="text-sm text-zinc-600">
              Datang ke cabang sesuai jadwal booking.
            </p>
          </div>
        </div>
      </section>

      {site.promos.length > 0 && (
        <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-12">
          <h2 className="mb-4 text-xl font-bold tracking-tight text-zinc-950 sm:text-2xl">
            Promo Aktif
          </h2>
          <div className="divide-y divide-zinc-200 border-y border-zinc-200">
            {site.promos.map((promo) => (
              <div
                key={promo.code}
                className="flex items-center justify-between gap-4 py-4"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-zinc-950">
                    {promo.name}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    Min. {formatDurationLabelId(promo.minDurationHours)} · Min.{" "}
                    {formatRupiah(promo.minOrderAmount)}
                  </p>
                </div>
                <span className="shrink-0 rounded-lg bg-zinc-950 px-3 py-1 font-mono text-xs font-semibold text-white">
                  {promo.code}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {site.branches.length > 0 && (
        <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-12">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 className="text-xl font-bold tracking-tight text-zinc-950 sm:text-2xl">
              Lokasi Cabang
            </h2>
            <Link
              href="/lokasi"
              className="text-xs font-semibold text-[#007aff] hover:underline sm:text-sm"
            >
              Semua lokasi
            </Link>
          </div>
          <div className="divide-y divide-zinc-200 border-y border-zinc-200">
            {site.branches.map((branch) => (
              <div
                key={branch.id}
                className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-0.5">
                  <Link
                    href={`/lokasi/${branch.slug}`}
                    className="text-sm font-bold text-zinc-950 hover:text-[#007aff] sm:text-base"
                  >
                    {branch.name}
                  </Link>
                  <p className="text-xs text-zinc-600">{branch.address}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Link
                    href={`/lokasi/${branch.slug}`}
                    className="inline-flex h-8 items-center gap-1 rounded-xl bg-zinc-100 px-3 text-xs font-semibold text-zinc-900 hover:bg-zinc-200"
                  >
                    <span>Unit</span>
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                  {branch.mapsUrl && (
                    <a
                      href={branch.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1 rounded-xl bg-zinc-950 px-3 text-xs font-semibold text-white hover:opacity-90"
                    >
                      <span>Maps</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {site.purposes.length > 0 && (
        <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-12">
          <h2 className="mb-4 text-xl font-bold tracking-tight text-zinc-950 sm:text-2xl">
            Cocok Untuk
          </h2>
          <div className="flex flex-wrap gap-2">
            {site.purposes.map((purpose) => (
              <Link
                key={purpose.code}
                href={`/sewa/${purpose.code}`}
                className="rounded-full bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-200 sm:text-sm"
              >
                {purpose.label}
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="mx-auto max-w-5xl px-4 py-10 pb-16 sm:px-6 sm:py-12">
        <h2 className="mb-4 text-xl font-bold tracking-tight text-zinc-950 sm:text-2xl">
          Tanya Jawab
        </h2>
        <div className="divide-y divide-zinc-200 border-y border-zinc-200">
          {faqItems.map((item) => (
            <div key={item.question} className="py-4">
              <h3 className="text-sm font-bold text-zinc-950">
                {item.question}
              </h3>
              <p className="mt-1 text-sm text-zinc-600">{item.answer}</p>
            </div>
          ))}
        </div>
      </section>
    </PublicShell>
  );
}
