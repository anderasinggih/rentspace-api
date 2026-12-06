import Image from "next/image";
import Link from "next/link";
import { requireAdminSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await requireAdminSession();

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 py-12">
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <Image
            src="/images/logo/LOGO RENTAL PLUS WHITE.png"
            alt="RentalPlus"
            width={150}
            height={40}
            priority
          />
          <span className="text-xs font-mono text-zinc-400">
            Admin: {session.displayName}
          </span>
        </div>

        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
            Fondasi Sistem Siap
          </h1>
          <p className="text-sm text-zinc-400">
            Skema MySQL relasional (28 tabel) dan autentikasi admin tunggal aktif.
            Lengkapi konfigurasi dinamis atau lanjutkan ke Fase 2 untuk UI shell
            lengkap.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/pengaturan"
            className="rounded-xl bg-zinc-100 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-zinc-200"
          >
            Buka Pengaturan Dinamis
          </Link>
        </div>
      </section>
    </main>
  );
}
