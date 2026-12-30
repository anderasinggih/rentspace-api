import {
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Tag,
} from "lucide-react";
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
  const description = `${site.business.tagline || `Layanan sewa iPhone dan HP terjadwal${citySuffix}`}.${priceNote} Unit terawat, booking cepat via WhatsApp, invoice digital, dan jadwal transparan.`;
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
      question: `Bagaimana cara booking sewa HP di ${site.business.name}?`,
      answer: `Cukup kirim pesan ke WhatsApp resmi kami (${site.business.phone}), pilih tipe unit, cabang, serta tanggal dan durasi sewa. Setelah jadwal terkonfirmasi, kamu akan langsung mendapatkan kode booking dan link invoice digital.`,
    },
    {
      question: "Apa syarat dan data yang diperlukan untuk menyewa?",
      answer:
        "Penyewa wajib melampirkan data lengkap sesuai KTP (Nama lengkap, alamat lengkap, email aktif, dan nomor WhatsApp aktif) serta menandatangani surat perjanjian sewa digital sebelum serah terima unit.",
    },
    {
      question: "Berapa minimal DP dan bagaimana metode pembayarannya?",
      answer: `Minimal DP booking adalah ${site.business.minDpPercent}% dari total biaya sewa. Pembayaran mendukung QRIS dinamis maupun pembayaran langsung saat pengambilan unit sesuai kesepakatan di WhatsApp.`,
    },
    {
      question: "Bagaimana ketentuan keterlambatan pengembalian unit?",
      answer: `Tersedia toleransi keterlambatan ${site.business.lateToleranceMinutes} menit.${site.business.lateFeePerHour > 0 ? ` Setelah melewati batas toleransi, berlaku biaya keterlambatan ${formatRupiah(site.business.lateFeePerHour)} per jam.` : ""}`,
    },
  ];

  const canonical = buildCanonicalUrl(site.business.publicBaseUrl, "/");
  const jsonLd = [
    buildLocalBusinessJsonLd({
      name: site.business.name,
      description:
        site.business.tagline || `Rental iPhone & HP terjadwal${citySuffix}`,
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

      <section className="border-b border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-black">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:py-24">
          <div className="grid items-start gap-12 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              {site.primaryCity && (
                <p className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-[#f5f5f7] px-3 py-1 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:bg-[#141416] dark:text-zinc-300">
                  <MapPin className="h-3.5 w-3.5 text-[#007aff] dark:text-[#0a84ff]" />
                  <span>
                    {site.branches.length > 1
                      ? `${site.branches.length} cabang aktif · ${site.primaryCity}`
                      : `Aktif melayani area ${site.primaryCity}`}
                  </span>
                </p>
              )}

              <h1 className="text-4xl font-semibold tracking-tight text-zinc-950 dark:text-white sm:text-5xl lg:text-[54px] lg:leading-[1.06]">
                Sewa iPhone{citySuffix}, cepat dan terjadwal.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-lg">
                {site.business.tagline ||
                  "Unit terawat dengan baterai sehat, tarif transparan per durasi, dan konfirmasi ketersediaan langsung melalui WhatsApp."}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href={mainWaHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-[#007aff] px-6 py-3 text-sm font-medium text-white transition-opacity hover:opacity-90 active:scale-[0.99] dark:bg-[#0a84ff]"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Pesan via WhatsApp</span>
                </a>
                <Link
                  href="/katalog"
                  className="inline-flex items-center gap-2 rounded-full border border-zinc-300 bg-white px-6 py-3 text-sm font-medium text-zinc-900 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-transparent dark:text-zinc-100 dark:hover:bg-zinc-900"
                >
                  <span>Lihat Katalog Unit</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              <dl className="grid grid-cols-3 gap-4 border-t border-zinc-200 pt-6 dark:border-zinc-800/80">
                <div>
                  <dt className="text-xs text-zinc-500 dark:text-zinc-400">
                    Tarif Mulai
                  </dt>
                  <dd className="mt-1 text-lg font-semibold tabular-nums text-zinc-950 dark:text-white sm:text-xl">
                    {site.lowestStartingPrice !== null
                      ? formatRupiah(site.lowestStartingPrice)
                      : "-"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500 dark:text-zinc-400">
                    Unit Ready
                  </dt>
                  <dd className="mt-1 text-lg font-semibold tabular-nums text-zinc-950 dark:text-white sm:text-xl">
                    {site.totalAvailableUnits} unit
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500 dark:text-zinc-400">
                    Minimal DP
                  </dt>
                  <dd className="mt-1 text-lg font-semibold tabular-nums text-zinc-950 dark:text-white sm:text-xl">
                    {site.business.minDpPercent}%
                  </dd>
                </div>
              </dl>
            </div>

            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-[#f5f5f7] dark:border-zinc-800 dark:bg-[#141416]">
                <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
                  <p className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                    Tarif Live Hari Ini
                  </p>
                  <Link
                    href="/harga"
                    className="text-xs font-medium text-[#007aff] hover:underline dark:text-[#0a84ff]"
                  >
                    Semua tarif
                  </Link>
                </div>
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800/80">
                  {site.models.slice(0, 5).map((model) => (
                    <Link
                      key={model.id}
                      href={`/katalog/${model.slug}`}
                      className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-white dark:hover:bg-zinc-900/60"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-zinc-950 dark:text-white">
                          {model.name}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          {model.storageSpec}
                          {model.maxBatteryHealth
                            ? ` · BH ${model.maxBatteryHealth}%`
                            : ""}
                          {model.availableCount > 0
                            ? ` · ${model.availableCount} ready`
                            : ""}
                        </p>
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        <p className="text-sm font-semibold text-zinc-950 dark:text-white">
                          {model.price24h !== null
                            ? formatRupiah(model.price24h)
                            : "-"}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {model.tiers.some((t) => t.durationHours === 24)
                            ? "/ 24 jam"
                            : "mulai"}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
        <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
              Katalog Unit &amp; Harga Sewa
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Seluruh tipe HP, kapasitas penyimpanan, kondisi baterai, dan tarif
              diperbarui langsung dari sistem.
            </p>
          </div>
          <Link
            href="/katalog"
            className="inline-flex items-center gap-1 text-sm font-medium text-[#007aff] hover:underline dark:text-[#0a84ff]"
          >
            <span>Lihat semua katalog</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <ModelCatalogGrid
          models={site.models}
          businessName={site.business.name}
          businessPhone={site.business.phone}
        />
      </section>

      <section className="border-y border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#0b0b0c]">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <h2 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
            Alur Sewa Ringkas &amp; Transparan
          </h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            <div className="space-y-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
              <p className="font-mono text-xs text-zinc-500">01</p>
              <h3 className="text-base font-semibold text-zinc-950 dark:text-white">
                Cek Jadwal via WhatsApp
              </h3>
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                Sebutkan tipe HP, tanggal mulai, dan durasi. Ketersediaan dicek
                real-time tanpa bentrok jadwal.
              </p>
            </div>
            <div className="space-y-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
              <p className="font-mono text-xs text-zinc-500">02</p>
              <h3 className="text-base font-semibold text-zinc-950 dark:text-white">
                Invoice Digital &amp; Pembayaran Fleksibel
              </h3>
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                Terima link invoice resmi beserta QRIS dinamis (DP minimal{" "}
                {site.business.minDpPercent}%) atau bayar langsung saat
                pengambilan unit.
              </p>
            </div>
            <div className="space-y-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
              <p className="font-mono text-xs text-zinc-500">03</p>
              <h3 className="text-base font-semibold text-zinc-950 dark:text-white">
                Ambil Unit &amp; Cek Kondisi Bersama
              </h3>
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                Unit diserahkan dalam kondisi terawat dengan checklist fisik
                resmi serta toleransi pengembalian{" "}
                {site.business.lateToleranceMinutes} menit.
              </p>
            </div>
          </div>
        </div>
      </section>

      {site.purposes.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <div className="mb-6">
            <h2 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
              Sewa Sesuai Kebutuhan Acara
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Pilih keperluan sewa untuk melihat rekomendasi unit dan estimasi
              biaya paling pas.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {site.purposes.map((purpose) => (
              <Link
                key={purpose.code}
                href={`/sewa/${purpose.code}`}
                className="group flex items-center justify-between rounded-2xl border border-zinc-200 bg-white px-4 py-3.5 transition-colors hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#141416] dark:hover:border-zinc-600"
              >
                <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  {purpose.label}
                </span>
                <ArrowRight className="h-4 w-4 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-zinc-900 dark:group-hover:text-white" />
              </Link>
            ))}
          </div>
        </section>
      )}

      {site.promos.length > 0 && (
        <section className="border-y border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#0b0b0c]">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                  Promo Aktif Saat Ini
                </h2>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                  Sebutkan kode voucher berikut saat booking melalui WhatsApp.
                </p>
              </div>
              <Link
                href="/harga"
                className="text-sm font-medium text-[#007aff] hover:underline dark:text-[#0a84ff]"
              >
                Detail harga
              </Link>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {site.promos.map((promo) => (
                <div
                  key={promo.code}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-zinc-200 bg-[#f5f5f7] p-5 dark:border-zinc-800 dark:bg-[#141416]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-base font-semibold text-zinc-950 dark:text-white">
                        {promo.name}
                      </p>
                      <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                        Min. sewa {formatDurationLabelId(promo.minDurationHours)}{" "}
                        · Min. transaksi {formatRupiah(promo.minOrderAmount)}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1 font-mono text-xs font-semibold text-zinc-900 dark:border-zinc-700 dark:bg-black dark:text-zinc-100">
                      <Tag className="h-3 w-3" />
                      {promo.code}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {site.branches.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <div className="mb-6 flex items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                Lokasi Pengambilan Unit
              </h2>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                Datang langsung sesuai jadwal booking di cabang aktif kami.
              </p>
            </div>
            <Link
              href="/lokasi"
              className="text-sm font-medium text-[#007aff] hover:underline dark:text-[#0a84ff]"
            >
              Semua lokasi
            </Link>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {site.branches.map((branch) => (
              <div
                key={branch.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#141416]"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/lokasi/${branch.slug}`}
                      className="text-base font-semibold text-zinc-950 hover:text-[#007aff] dark:text-white dark:hover:text-[#0a84ff]"
                    >
                      {branch.name}
                    </Link>
                    <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                      {branch.city}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {branch.address}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Link
                    href={`/lokasi/${branch.slug}`}
                    className="inline-flex items-center gap-1 rounded-xl border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    <span>Unit di {branch.city}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  {branch.mapsUrl && (
                    <a
                      href={branch.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      <span>Google Maps</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="border-t border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#0b0b0c]">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-4">
              <h2 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                Pertanyaan Umum
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                Informasi singkat mengenai syarat, DP, jadwal, dan pengembalian
                unit.
              </p>
              <div className="space-y-2 pt-2 text-xs text-zinc-500 dark:text-zinc-400">
                <p className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
                  <span>Perjanjian sewa &amp; invoice digital resmi</span>
                </p>
                <p className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
                  <span>
                    Toleransi kembali {site.business.lateToleranceMinutes} menit
                  </span>
                </p>
                <p className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
                  <span>Cek ketersediaan real-time di WhatsApp</span>
                </p>
              </div>
            </div>

            <div className="divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800 lg:col-span-8">
              {faqItems.map((item) => (
                <div key={item.question} className="py-4">
                  <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                    {item.question}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {item.answer}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
