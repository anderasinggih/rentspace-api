import Image from "next/image";

export default function Home() {
  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <div className="flex flex-col items-center gap-4 text-center">
        <Image
          src="/images/logo/LOGO RENTAL PLUS WHITE.png"
          alt="RentalPlus"
          width={180}
          height={48}
          priority
        />
        <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
          RentalPlus Admin Console
        </h1>
        <p className="max-w-md text-sm text-zinc-400">
          Fondasi aplikasi siap. Lanjutkan ke Fase 1 untuk skema MySQL,
          autentikasi admin, dan pengaturan dinamis.
        </p>
      </div>
    </main>
  );
}
