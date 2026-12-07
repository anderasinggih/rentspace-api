import { IosSpinner } from "@/components/ui/ios-spinner";

export default function GlobalLoading() {
  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-transparent">
      <div className="flex items-center gap-2.5 rounded-full border border-zinc-200/80 bg-white/85 px-4 py-2 text-zinc-600 shadow-sm dark:border-zinc-800/80 dark:bg-zinc-900/85 dark:text-zinc-300">
        <IosSpinner size="sm" label="Memuat halaman" />
        <span className="text-xs font-medium tracking-tight">Memuat...</span>
      </div>
    </div>
  );
}
