import { ArrowUpRight, MessageCircle } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { buildWhatsAppOrderUrl } from "@/lib/seo";
import type { PublicSiteData } from "@/services/public-site.service";
import { PwaStandaloneAdminRedirect } from "./pwa-admin-redirect";

interface PublicShellProps {
  site: PublicSiteData;
  activeNav?: "home" | "katalog" | "harga" | "lokasi" | "sewa";
  children: ReactNode;
}

export function PublicShell({ site, activeNav, children }: PublicShellProps) {
  const waHref = buildWhatsAppOrderUrl(
    site.business.phone,
    `Halo ${site.business.name}, saya mau tanya ketersediaan dan harga sewa unit.`
  );

  const navItems: Array<{
    key: "katalog" | "harga" | "lokasi";
    label: string;
    href: string;
  }> = [
    { key: "katalog", label: "Katalog", href: "/katalog" },
    { key: "harga", label: "Harga", href: "/harga" },
    { key: "lokasi", label: "Lokasi", href: "/lokasi" },
  ];

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-white text-zinc-950 [color-scheme:light]">
      <PwaStandaloneAdminRedirect />

      <header className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 pt-5 pb-3 sm:px-6 sm:pt-7">
        <Link
          href="/"
          className="flex shrink-0 items-center focus:outline-none"
          aria-label={site.business.name}
        >
          <Image
            src="/api/brand/BLACK.png"
            alt={site.business.name}
            width={132}
            height={23}
            priority
            unoptimized
            className="block h-5 w-auto object-contain sm:h-6"
          />
        </Link>

        <nav
          aria-label="Navigasi utama"
          className="order-3 flex w-full items-center gap-1 overflow-x-auto pt-1 sm:order-2 sm:w-auto sm:pt-0"
        >
          {navItems.map((item) => {
            const isActive = activeNav === item.key;
            return (
              <Link
                key={item.key}
                href={item.href}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                  isActive
                    ? "bg-zinc-950 text-white"
                    : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          className="order-2 inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#007aff] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 sm:order-3 sm:text-sm"
        >
          <MessageCircle className="h-3.5 w-3.5" />
          <span>WhatsApp</span>
        </a>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-zinc-200/80 bg-white">
        <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
          <div className="grid gap-8 sm:grid-cols-2 md:grid-cols-4">
            <div className="space-y-2">
              <Image
                src="/api/brand/BLACK.png"
                alt={site.business.name}
                width={112}
                height={20}
                unoptimized
                className="block h-4 w-auto object-contain"
              />
              {site.business.address && (
                <p className="text-xs leading-relaxed text-zinc-500">
                  {site.business.address}
                </p>
              )}
              <p className="text-xs font-medium text-zinc-700">
                WA: {site.business.phone}
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-zinc-950">Unit</p>
              <ul className="space-y-1.5 text-xs text-zinc-600">
                {site.models.slice(0, 6).map((model) => (
                  <li key={model.id}>
                    <Link
                      href={`/katalog/${model.slug}`}
                      className="hover:text-[#007aff]"
                    >
                      Sewa {model.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-zinc-950">Keperluan</p>
              <ul className="space-y-1.5 text-xs text-zinc-600">
                {site.purposes.slice(0, 6).map((purpose) => (
                  <li key={purpose.code}>
                    <Link
                      href={`/sewa/${purpose.code}`}
                      className="hover:text-[#007aff]"
                    >
                      {purpose.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-zinc-950">Lokasi</p>
              <ul className="space-y-1.5 text-xs text-zinc-600">
                <li>
                  <Link href="/harga" className="hover:text-[#007aff]">
                    Daftar Harga
                  </Link>
                </li>
                {site.branches.map((branch) => (
                  <li key={branch.id}>
                    <Link
                      href={`/lokasi/${branch.slug}`}
                      className="hover:text-[#007aff]"
                    >
                      Sewa HP {branch.city}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link
                    href="/admin/login"
                    className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-900"
                  >
                    <span>Admin</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <p className="mt-8 border-t border-zinc-200/80 pt-5 text-xs text-zinc-400">
            &copy; {new Date().getFullYear()} {site.business.name}
          </p>
        </div>
      </footer>
    </div>
  );
}
