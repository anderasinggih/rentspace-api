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
  { href: "/settings/preferences", label: "Preferensi" },
  {
    href: "/settings/general",
    label: "Profil & Logo",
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
    label: "Pelanggan & Level",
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
      className="rp-no-scrollbar mb-5 flex w-full gap-1.5 overflow-x-auto border-b border-zinc-200/90 pb-3 dark:border-zinc-800/90"
    >
      {visibleTabs.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={
              active
                ? "shrink-0 whitespace-nowrap rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors dark:bg-zinc-100 dark:text-zinc-950"
                : "shrink-0 whitespace-nowrap rounded-xl bg-zinc-200/75 px-3 py-1.5 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-300/80 hover:text-zinc-950 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
            }
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
