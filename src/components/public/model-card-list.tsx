import { ArrowRight, MessageCircle } from "lucide-react";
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
      <p className="py-10 text-center text-sm text-zinc-500">
        Belum ada unit tersedia saat ini.
      </p>
    );
  }

  return (
    <div className="divide-y divide-zinc-200 border-y border-zinc-200">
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
            className="flex flex-col justify-between gap-4 py-5 sm:flex-row sm:items-center"
          >
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-baseline gap-2">
                <Link
                  href={`/katalog/${model.slug}`}
                  className="text-base font-bold tracking-tight text-zinc-950 hover:text-[#007aff] sm:text-lg"
                >
                  {model.name}
                </Link>
                <span className="text-xs font-medium text-zinc-500">
                  {model.storageSpec}
                </span>
                <span
                  className={`text-xs font-semibold ${
                    model.availableCount > 0
                      ? "text-emerald-600"
                      : "text-zinc-400"
                  }`}
                >
                  {model.availableCount > 0
                    ? `${model.availableCount} ready`
                    : "Tanya jadwal"}
                </span>
              </div>

              {(batteryLabel || model.colors.length > 0) && (
                <p className="text-xs text-zinc-500">
                  {[
                    batteryLabel,
                    model.colors.length > 0 ? model.colors.join(", ") : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}

              {model.tiers.length > 0 && (
                <p className="text-xs tabular-nums text-zinc-600">
                  {model.tiers
                    .map(
                      (tier) =>
                        `${formatDurationLabelId(tier.durationHours)} ${formatRupiah(tier.price)}`
                    )
                    .join(" · ")}
                </p>
              )}
            </div>

            <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
              {model.lowestPrice !== null && (
                <div className="text-left sm:text-right">
                  <p className="text-[11px] text-zinc-500">Mulai</p>
                  <p className="text-base font-bold tabular-nums text-zinc-950 sm:text-lg">
                    {formatRupiah(model.lowestPrice)}
                  </p>
                </div>
              )}

              <div className="flex items-center gap-1.5">
                <Link
                  href={`/katalog/${model.slug}`}
                  className="inline-flex h-9 items-center gap-1 rounded-xl bg-zinc-100 px-3 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-200"
                >
                  <span>Detail</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#007aff] px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Sewa</span>
                </a>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
