import { ArrowUpRight, MapPin, MessageCircle } from "lucide-react";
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
    <div className="flex min-h-dvh flex-col bg-[#f5f5f7] text-[#1c1c1e] dark:bg-black dark:text-[#f5f5f7]">
      <PwaStandaloneAdminRedirect />

      <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-[#f5f5f7]/95 backdrop-blur-md dark:border-zinc-800/80 dark:bg-black/95">
        <div className="mx-auto flex h-15 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 focus:outline-none"
            aria-label={site.business.name}
          >
            <Image
              src="/api/brand/WHITE.png"
              alt={site.business.name}
              width={132}
              height={23}
              priority
              unoptimized
              className="hidden h-5 w-auto object-contain dark:block sm:h-6"
            />
            <Image
              src="/api/brand/BLACK.png"
              alt={site.business.name}
              width={132}
              height={23}
              priority
              unoptimized
              className="block h-5 w-auto object-contain dark:hidden sm:h-6"
            />
          </Link>

          <nav
            aria-label="Navigasi utama"
            className="hidden items-center gap-1 md:flex"
          >
            {navItems.map((item) => {
              const isActive = activeNav === item.key;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  className={`rounded-full px-3.5 py-1.5 text-sm transition-colors ${
                    isActive
                      ? "bg-zinc-900 font-medium text-white dark:bg-zinc-100 dark:text-black"
                      : "text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-white"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#007aff] px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 active:scale-[0.99] dark:bg-[#0a84ff] sm:text-sm"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Booking WA</span>
            </a>
          </div>
        </div>

        <nav
          aria-label="Navigasi mobile"
          className="flex items-center gap-1 overflow-x-auto border-t border-zinc-200/70 px-4 py-2 dark:border-zinc-900 md:hidden"
        >
          <Link
            href="/"
            className={`shrink-0 rounded-full px-3 py-1 text-xs ${
              activeNav === "home"
                ? "bg-zinc-900 font-medium text-white dark:bg-zinc-100 dark:text-black"
                : "text-zinc-600 dark:text-zinc-400"
            }`}
          >
            Beranda
          </Link>
          {navItems.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              className={`shrink-0 rounded-full px-3 py-1 text-xs ${
                activeNav === item.key
                  ? "bg-zinc-900 font-medium text-white dark:bg-zinc-100 dark:text-black"
                  : "text-zinc-600 dark:text-zinc-400"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-zinc-200 bg-white dark:border-zinc-800/80 dark:bg-[#0b0b0c]">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="grid gap-10 md:grid-cols-12">
            <div className="space-y-3 md:col-span-4">
              <div className="flex items-center gap-2">
                <Image
                  src="/api/brand/WHITE.png"
                  alt={site.business.name}
                  width={120}
                  height={21}
                  unoptimized
                  className="hidden h-5 w-auto object-contain dark:block"
                />
                <Image
                  src="/api/brand/BLACK.png"
                  alt={site.business.name}
                  width={120}
                  height={21}
                  unoptimized
                  className="block h-5 w-auto object-contain dark:hidden"
                />
              </div>
              {site.business.tagline && (
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  {site.business.tagline}
                </p>
              )}
              {site.business.address && (
                <p className="flex items-start gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{site.business.address}</span>
                </p>
              )}
            </div>

            <div className="space-y-2.5 md:col-span-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Unit Populer
              </p>
              <ul className="space-y-2 text-sm">
                {site.models.slice(0, 6).map((model) => (
                  <li key={model.id}>
                    <Link
                      href={`/katalog/${model.slug}`}
                      className="text-zinc-700 hover:text-[#007aff] dark:text-zinc-300 dark:hover:text-[#0a84ff]"
                    >
                      Sewa {model.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2.5 md:col-span-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Kebutuhan Sewa
              </p>
              <ul className="space-y-2 text-sm">
                {site.purposes.slice(0, 6).map((purpose) => (
                  <li key={purpose.code}>
                    <Link
                      href={`/sewa/${purpose.code}`}
                      className="text-zinc-700 hover:text-[#007aff] dark:text-zinc-300 dark:hover:text-[#0a84ff]"
                    >
                      {purpose.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2.5 md:col-span-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Cabang &amp; Menu
              </p>
              <ul className="space-y-2 text-sm">
                <li>
                  <Link
                    href="/harga"
                    className="text-zinc-700 hover:text-[#007aff] dark:text-zinc-300 dark:hover:text-[#0a84ff]"
                  >
                    Daftar Harga
                  </Link>
                </li>
                {site.branches.map((branch) => (
                  <li key={branch.id}>
                    <Link
                      href={`/lokasi/${branch.slug}`}
                      className="text-zinc-700 hover:text-[#007aff] dark:text-zinc-300 dark:hover:text-[#0a84ff]"
                    >
                      Sewa HP {branch.city}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link
                    href="/admin/login"
                    className="inline-flex items-center gap-1 text-zinc-500 hover:text-zinc-900 dark:text-zinc-500 dark:hover:text-zinc-200"
                  >
                    <span>Admin Panel</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col justify-between gap-2 border-t border-zinc-200/80 pt-6 text-xs text-zinc-500 dark:border-zinc-800/80 sm:flex-row">
            <p>
              &copy; {new Date().getFullYear()} {site.business.name}. Seluruh
              tarif &amp; ketersediaan terhubung langsung dengan sistem.
            </p>
            <p>WhatsApp: {site.business.phone}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
