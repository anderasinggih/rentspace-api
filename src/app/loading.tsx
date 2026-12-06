import { IosSpinner } from "@/components/ui/ios-spinner";

export default function GlobalLoading() {
  return (
    <div className="rp-safe-top flex min-h-screen flex-1 flex-col items-center justify-center gap-3 bg-[#f5f5f7] text-zinc-500 dark:bg-black dark:text-zinc-400">
      <IosSpinner size="lg" label="Memuat halaman" />
      <p className="text-xs font-medium tracking-tight">Memuat...</p>
    </div>
  );
}
