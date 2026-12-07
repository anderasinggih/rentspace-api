"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { PermissionKey } from "@/lib/rbac";

interface SettingsTabsNavProps {
  permissions?: PermissionKey[];
}

const SETTINGS_TABS: Array<{
  href: string;
  label: string;
  anyOf?: PermissionKey[];
}> = [
  { href: "/settings/preferences", label: "Preferensi Saya" },
  {
    href: "/settings/general",
    label: "Profil Usaha",
    anyOf: ["settings.view"],
  },
  {
    href: "/settings/rental",
    label: "Aturan Sewa",
    anyOf: ["settings.view"],
  },
  {
    href: "/settings/payments",
    label: "Pembayaran",
    anyOf: ["settings.view"],
  },
  {
    href: "/settings/reminders",
    label: "Pengingat",
    anyOf: ["settings.view"],
  },
  {
    href: "/settings/crm",
    label: "CRM & Level",
    anyOf: ["settings.view"],
  },
  {
    href: "/settings/ai",
    label: "AI & Tema",
    anyOf: ["settings.view"],
  },
  {
    href: "/settings/access",
    label: "Role & Akun",
    anyOf: ["roles.manage", "users.manage"],
  },
];

export function SettingsTabsNav({ permissions }: SettingsTabsNavProps) {
  const pathname = usePathname();

  const visibleTabs = SETTINGS_TABS.filter((tab) => {
    if (!tab.anyOf || !permissions) {
      return true;
    }
    return tab.anyOf.some((perm) => permissions.includes(perm));
  });

  return (
    <nav
      aria-label="Kategori pengaturan"
      className="mb-4 flex w-full gap-1 overflow-x-auto rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:inline-flex sm:w-auto"
    >
      {visibleTabs.map((tab) => {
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
