"use client";

import {
  Bot,
  CalendarRange,
  ClipboardList,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  MessageCircle,
  Moon,
  Settings,
  Smartphone,
  Sun,
  Tag,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useEffect, useState } from "react";
import {
  Button,
  Menu,
  MenuItem,
  MenuTrigger,
  Popover,
  Separator,
} from "react-aria-components";
import { IosSpinner } from "@/components/ui/ios-spinner";
import type { PermissionKey } from "@/lib/rbac";

interface AppShellProps {
  title: string;
  subtitle: string;
  adminName: string;
  roleName?: string;
  permissions?: PermissionKey[];
  initialTheme: "dark" | "light";
  fullViewport?: boolean;
  children: ReactNode;
}

const PRIMARY_TABS: Array<{
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  permission: PermissionKey;
}> = [
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    permission: "dashboard.view",
  },
  {
    href: "/monitoring",
    label: "Monitoring",
    icon: CalendarRange,
    permission: "monitoring.view",
  },
  {
    href: "/chat",
    label: "Chat",
    icon: MessageCircle,
    permission: "chat.view",
  },
  {
    href: "/units",
    label: "Unit",
    icon: Smartphone,
    permission: "units.view",
  },
];

const SECONDARY_ITEMS: Array<{
  href: string;
  label: string;
  icon: typeof ClipboardList;
  permission: PermissionKey | null;
}> = [
  {
    href: "/orders",
    label: "Transaksi",
    icon: ClipboardList,
    permission: "orders.view",
  },
  {
    href: "/customers",
    label: "CRM Penyewa",
    icon: Users,
    permission: "customers.view",
  },
  {
    href: "/promos",
    label: "Promo",
    icon: Tag,
    permission: "promos.view",
  },
  {
    href: "/finance",
    label: "Keuangan",
    icon: Wallet,
    permission: "finance.view",
  },
  {
    href: "/ai",
    label: "AI & Rules .md",
    icon: Bot,
    permission: "ai.view",
  },
  {
    href: "/settings",
    label: "Pengaturan",
    icon: Settings,
    permission: null,
  },
];

export function AppShell({
  title,
  subtitle,
  adminName,
  roleName,
  permissions,
  initialTheme,
  fullViewport = false,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [theme, setTheme] = useState<"dark" | "light">(initialTheme);
  const [hideMobileNav, setHideMobileNav] = useState(false);
  const [navTarget, setNavTarget] = useState<{
    fromPath: string;
    href: string;
  } | null>(null);
  const pendingHref =
    navTarget && navTarget.fromPath === pathname ? navTarget.href : null;

  const canSee = (perm: PermissionKey | null) => {
    if (perm === null || !permissions) {
      return true;
    }
    return permissions.includes(perm);
  };

  const visiblePrimaryTabs = PRIMARY_TABS.filter((tab) =>
    canSee(tab.permission)
  );
  const visibleSecondaryItems = SECONDARY_ITEMS.filter((item) =>
    canSee(item.permission)
  );

  useEffect(() => {
    if (!fullViewport) {
      return;
    }
    document.documentElement.classList.add("rp-lock-viewport");
    window.scrollTo(0, 0);
    function handleChatThread(event: Event) {
      const customEvent = event as CustomEvent<{ open?: boolean }>;
      setHideMobileNav(Boolean(customEvent.detail?.open));
    }
    window.addEventListener("rp:chat-thread", handleChatThread);
    return () => {
      document.documentElement.classList.remove("rp-lock-viewport");
      window.removeEventListener("rp:chat-thread", handleChatThread);
      setHideMobileNav(false);
    };
  }, [fullViewport]);

  const isSecondaryActive = visibleSecondaryItems.some((item) => {
    const base = item.href.startsWith("/settings") ? "/settings" : item.href;
    return pathname.startsWith(base);
  });

  async function handleToggleTheme() {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    document.documentElement.classList.remove("dark", "light");
    document.documentElement.classList.add(nextTheme);

    await fetch("/api/theme", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: nextTheme }),
    });
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <>
      {pendingHref && (
        <div aria-hidden="true" className="rp-nav-progress print:hidden">
          <div className="rp-nav-progress-bar" />
        </div>
      )}

      <div
        className={
          fullViewport
            ? "fixed inset-0 flex flex-col overflow-hidden bg-[#f5f5f7] text-[#1c1c1e] dark:bg-black dark:text-[#f5f5f7] print:static print:h-auto print:bg-white print:text-black"
            : "min-h-screen flex flex-col bg-[#f5f5f7] text-[#1c1c1e] dark:bg-black dark:text-[#f5f5f7] print:bg-white print:text-black"
        }
      >
        <main
          className={
            fullViewport
              ? "rp-safe-top flex min-h-0 min-w-0 w-full flex-1 flex-col overflow-hidden pb-0 md:pb-[4.5rem] print:pb-0"
              : "rp-safe-main mx-auto w-full min-w-0 max-w-[1400px] flex-1 px-3.5 sm:px-6 lg:px-10 xl:px-14 print:px-0 print:pt-0 print:pb-0"
          }
        >
          {!fullViewport && (
            <div className="mb-4 flex items-end justify-between gap-2 sm:mb-5 print:hidden">
              <div className="min-w-0">
                <h1 className="truncate text-lg font-semibold tracking-tight sm:text-xl">
                  {title}
                </h1>
                <p className="mt-0.5 truncate text-[11px] text-zinc-500 dark:text-zinc-400 sm:text-xs">
                  {subtitle}
                </p>
              </div>
              <span className="hidden shrink-0 font-mono text-[11px] text-zinc-500 sm:inline">
                {adminName}
                {roleName ? ` · ${roleName}` : ""}
              </span>
            </div>
          )}
          {children}
        </main>
      </div>

      <div
        className={
          fullViewport && hideMobileNav
            ? "rp-safe-bottom-nav pointer-events-none fixed inset-x-0 bottom-0 z-40 hidden justify-center px-3 sm:px-4 md:flex print:hidden"
            : "rp-safe-bottom-nav pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 sm:px-4 print:hidden"
        }
      >
        <nav
          aria-label="Navigasi utama RentalPlus"
          className="pointer-events-auto rp-chrome-glass flex w-full max-w-[400px] items-center gap-1 rounded-[32px] border border-zinc-200/90 p-1.5 shadow-lg dark:border-zinc-700/70 sm:w-auto sm:max-w-none sm:gap-1 sm:rounded-full sm:p-1.5"
        >
          {visiblePrimaryTabs.map((tab) => {
            const Icon = tab.icon;
            const active = pathname.startsWith(tab.href);
            const isLoadingTab = pendingHref === tab.href;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                onClick={() => {
                  if (!pathname.startsWith(tab.href)) {
                    setNavTarget({ fromPath: pathname, href: tab.href });
                  }
                }}
                className={
                  active || isLoadingTab
                    ? "flex h-12 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-[26px] bg-zinc-900 px-1 text-[10px] font-semibold leading-none text-white transition-colors dark:bg-zinc-100 dark:text-zinc-950 sm:h-auto sm:min-w-16 sm:flex-none sm:flex-row sm:gap-1.5 sm:rounded-full sm:px-3.5 sm:py-2 sm:text-xs"
                    : "flex h-12 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-[26px] px-1 text-[10px] font-medium leading-none text-zinc-600 transition-colors hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800/80 dark:hover:text-white sm:h-auto sm:min-w-16 sm:flex-none sm:flex-row sm:gap-1.5 sm:rounded-full sm:px-3.5 sm:py-2 sm:text-xs"
                }
              >
                {isLoadingTab ? (
                  <IosSpinner size="sm" label={`Membuka ${tab.label}`} />
                ) : (
                  <Icon className="h-[18px] w-[18px] shrink-0 sm:h-4 sm:w-4" />
                )}
                <span className="max-w-full truncate">{tab.label}</span>
              </Link>
            );
          })}

          <MenuTrigger>
            <Button
              aria-label="Menu modul lainnya"
              className={
                isSecondaryActive ||
                Boolean(
                  pendingHref &&
                    !visiblePrimaryTabs.some((tab) => tab.href === pendingHref)
                )
                  ? "flex h-12 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-[26px] bg-zinc-900 px-1 text-[10px] font-semibold leading-none text-white transition-colors focus:outline-none dark:bg-zinc-100 dark:text-zinc-950 sm:h-auto sm:min-w-16 sm:flex-none sm:flex-row sm:gap-1.5 sm:rounded-full sm:px-3.5 sm:py-2 sm:text-xs"
                  : "flex h-12 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-[26px] px-1 text-[10px] font-medium leading-none text-zinc-600 transition-colors data-[hovered]:bg-zinc-200/70 data-[hovered]:text-zinc-950 focus:outline-none dark:text-zinc-300 dark:data-[hovered]:bg-zinc-800/80 dark:data-[hovered]:text-white sm:h-auto sm:min-w-16 sm:flex-none sm:flex-row sm:gap-1.5 sm:rounded-full sm:px-3.5 sm:py-2 sm:text-xs"
              }
            >
              {pendingHref &&
              !visiblePrimaryTabs.some((tab) => tab.href === pendingHref) ? (
                <IosSpinner size="sm" label="Membuka menu" />
              ) : (
                <LayoutGrid className="h-[18px] w-[18px] shrink-0 sm:h-4 sm:w-4" />
              )}
              <span className="max-w-full truncate">Menu</span>
            </Button>
            <Popover
              placement="top end"
              offset={12}
              className="z-50 w-60 rounded-[24px] border border-zinc-200 bg-white p-1.5 shadow-xl outline-none dark:border-zinc-800 dark:bg-[#1c1c1e]"
            >
              <Menu
                onAction={(key) => {
                  const actionKey = String(key);
                  if (actionKey === "__theme__") {
                    void handleToggleTheme();
                  } else if (actionKey === "__logout__") {
                    void handleLogout();
                  } else {
                    if (pathname !== actionKey) {
                      setNavTarget({ fromPath: pathname, href: actionKey });
                    }
                    router.push(actionKey);
                  }
                }}
                className="outline-none"
              >
                {visibleSecondaryItems.map((item) => {
                  const Icon = item.icon;
                  const base = item.href.startsWith("/settings")
                    ? "/settings"
                    : item.href;
                  const active = pathname.startsWith(base);
                  return (
                    <MenuItem
                      key={item.href}
                      id={item.href}
                      className={
                        active
                          ? "flex cursor-pointer items-center gap-2.5 rounded-xl bg-zinc-100 px-3 py-2.5 text-xs font-semibold text-[#007aff] outline-none dark:bg-zinc-800 dark:text-[#0a84ff]"
                          : "flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-zinc-800 outline-none data-[focused]:bg-zinc-100 dark:text-zinc-200 dark:data-[focused]:bg-zinc-800"
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </MenuItem>
                  );
                })}
                <Separator className="my-1 h-px bg-zinc-200 dark:bg-zinc-800" />
                <MenuItem
                  id="__theme__"
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-zinc-800 outline-none data-[focused]:bg-zinc-100 dark:text-zinc-200 dark:data-[focused]:bg-zinc-800"
                >
                  {theme === "dark" ? (
                    <Sun className="h-4 w-4 shrink-0" />
                  ) : (
                    <Moon className="h-4 w-4 shrink-0" />
                  )}
                  <span>
                    {theme === "dark"
                      ? "Aktifkan Mode Terang"
                      : "Aktifkan Mode Gelap"}
                  </span>
                </MenuItem>
                <MenuItem
                  id="__logout__"
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-red-600 outline-none data-[focused]:bg-red-50 dark:text-red-400 dark:data-[focused]:bg-red-950/40"
                >
                  <LogOut className="h-4 w-4 shrink-0" />
                  <span>Keluar</span>
                </MenuItem>
              </Menu>
            </Popover>
          </MenuTrigger>
        </nav>
      </div>
    </>
  );
}
