import { ArrowRight, BatteryCharging, MessageCircle } from "lucide-react";
import Link from "next/link";
import { formatRupiah } from "@/lib/format";
import { buildWhatsAppOrderUrl, formatDurationLabelId } from "@/lib/seo";
import type { PublicUnitModelView } from "@/services/public-site.service";

interface ModelCatalogGridProps {
  models: PublicUnitModelView[];
  businessName: string;
  businessPhone: string;
  purposeLabel?: string | null;
  branchName?: string | null;
}

export function ModelCatalogGrid({
  models,
  businessName,
  businessPhone,
  purposeLabel,
  branchName,
}: ModelCatalogGridProps) {
  if (models.length === 0) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-[#141416] dark:text-zinc-400">
        Belum ada unit aktif yang tersedia untuk ditampilkan saat ini.
      </div>
    );
  }

  return (
    <div className="divide-y divide-zinc-200 overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800/80 dark:border-zinc-800 dark:bg-[#141416]">
      {models.map((model) => {
        const waParts = [
          `Halo ${businessName}, saya mau sewa ${model.name} (${model.storageSpec})`,
          branchName ? `di ${branchName}` : null,
          purposeLabel ? `untuk keperluan ${purposeLabel}` : null,
        ].filter(Boolean);
        const waHref = buildWhatsAppOrderUrl(
          businessPhone,
          `${waParts.join(" ")}. Apakah unit ready?`
        );

        const batteryLabel =
          model.minBatteryHealth !== null && model.maxBatteryHealth !== null
            ? model.minBatteryHealth === model.maxBatteryHealth
              ? `BH ${model.minBatteryHealth}%`
              : `BH ${model.minBatteryHealth}–${model.maxBatteryHealth}%`
            : null;

        return (
          <article
            key={model.id}
            className="flex flex-col justify-between gap-5 p-5 transition-colors hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40 sm:p-6 lg:flex-row lg:items-center"
          >
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/katalog/${model.slug}`}
                  className="text-lg font-semibold tracking-tight text-zinc-950 hover:text-[#007aff] dark:text-white dark:hover:text-[#0a84ff]"
                >
                  {model.name}
                </Link>
                <span className="rounded-md border border-zinc-200 bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                  {model.storageSpec}
                </span>
                <span
                  className={`rounded-md border px-2 py-0.5 text-xs font-medium ${
                    model.availableCount > 0
                      ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      : "border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400"
                  }`}
                >
                  {model.availableCount > 0
                    ? `${model.availableCount} unit ready`
                    : "Cek jadwal"}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                <span>{model.brand}</span>
                {model.colors.length > 0 && (
                  <span>Warna: {model.colors.join(", ")}</span>
                )}
                {batteryLabel && (
                  <span className="inline-flex items-center gap-1">
                    <BatteryCharging className="h-3.5 w-3.5" />
                    <span>{batteryLabel}</span>
                  </span>
                )}
              </div>

              {model.tiers.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {model.tiers.map((tier, idx) => (
                    <div
                      key={`${model.id}-${tier.durationHours}-${tier.branchId ?? "all"}-${idx}`}
                      className="rounded-lg border border-zinc-200 bg-[#f5f5f7] px-2.5 py-1 text-xs tabular-nums dark:border-zinc-800 dark:bg-black"
                    >
                      <span className="text-zinc-500 dark:text-zinc-400">
                        {formatDurationLabelId(tier.durationHours)}:{" "}
                      </span>
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {formatRupiah(tier.price)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2.5 lg:flex-col lg:items-end">
              {model.lowestPrice !== null && (
                <div className="mr-auto lg:mr-0 lg:text-right">
                  <p className="text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Mulai dari
                  </p>
                  <p className="text-xl font-semibold tracking-tight tabular-nums text-zinc-950 dark:text-white">
                    {formatRupiah(model.lowestPrice)}
                  </p>
                </div>
              )}

              <div className="flex items-center gap-2">
                <Link
                  href={`/katalog/${model.slug}`}
                  className="inline-flex items-center gap-1 rounded-xl border border-zinc-300 px-3.5 py-2 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <span>Detail</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#007aff] px-3.5 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 active:scale-[0.99] dark:bg-[#0a84ff]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Sewa WA</span>
                </a>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
