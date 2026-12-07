import Link from "next/link";
import { ShieldAlert } from "lucide-react";

interface AccessDeniedViewProps {
  message?: string;
}

export function AccessDeniedView({
  message = "Akun Anda tidak memiliki izin untuk membuka halaman ini.",
}: AccessDeniedViewProps) {
  return (
    <div className="mx-auto max-w-md rounded-2xl border border-zinc-200 bg-white p-6 text-center dark:border-zinc-800 dark:bg-[#1c1c1e]">
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
        <ShieldAlert className="h-5 w-5" />
      </div>
      <h2 className="mt-3 text-sm font-semibold">Akses Dibatasi</h2>
      <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
        {message}
      </p>
      <div className="mt-4 flex justify-center gap-2">
        <Link
          href="/settings/preferences"
          className="rounded-xl border border-zinc-300 px-3.5 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          Preferensi Saya
        </Link>
      </div>
    </div>
  );
}
