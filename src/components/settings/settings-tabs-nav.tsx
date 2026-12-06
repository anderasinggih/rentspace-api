"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const SETTINGS_TABS = [
  { href: "/settings/general", label: "Profil & Sapaan" },
  { href: "/settings/rental", label: "Aturan Sewa & Kode" },
  { href: "/settings/payments", label: "Pembayaran" },
  { href: "/settings/reminders", label: "Pengingat WA" },
  { href: "/settings/ai", label: "AI & Tampilan" },
] as const;

export function SettingsTabsNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Kategori pengaturan"
      className="mb-6 inline-flex flex-wrap gap-1 rounded-2xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-[#1c1c1e]"
    >
      {SETTINGS_TABS.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={
              active
                ? "rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white transition-colors dark:bg-zinc-100 dark:text-zinc-950"
                : "rounded-xl px-3.5 py-2 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
            }
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
