"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const SETTINGS_TABS = [
  { href: "/settings/general", label: "Profil" },
  { href: "/settings/rental", label: "Aturan Sewa" },
  { href: "/settings/payments", label: "Pembayaran" },
  { href: "/settings/reminders", label: "Pengingat" },
  { href: "/settings/ai", label: "AI & Tema" },
] as const;

export function SettingsTabsNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Kategori pengaturan"
      className="mb-4 flex w-full gap-1 overflow-x-auto rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:inline-flex sm:w-auto"
    >
      {SETTINGS_TABS.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={
              active
                ? "shrink-0 whitespace-nowrap rounded-lg bg-zinc-900 px-3 py-1.5 text-[11px] font-medium text-white transition-colors dark:bg-zinc-100 dark:text-zinc-950 sm:text-xs"
                : "shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white sm:text-xs"
            }
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
