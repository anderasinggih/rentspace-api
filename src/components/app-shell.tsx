"use client";

import { LiquiGlass } from "@liqui-design/glass";
import {
  Bot,
  CalendarRange,
  ClipboardList,
  Clock,
  History,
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
import { QuickClockInBanner } from "@/components/attendance/quick-clock-in-banner";
import { FloatingDock } from "@/components/nav/floating-dock";
import { MobileMenuSheet } from "@/components/nav/mobile-menu-sheet";
import { clearAdminCache, primeAdminCache } from "@/lib/client-cache";
import type { PermissionKey } from "@/lib/rbac";

interface AppShellProps {
  title?: string;
  adminName: string;
  roleName?: string;
  permissions?: PermissionKey[];
  initialTheme: "dark" | "light";
  defaultBranchId?: number | null;
  defaultDashboardTimeframe?: string;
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
    href: "/attendance",
    label: "Absensi",
    icon: Clock,
    permission: "attendance.view",
  },
  {
    href: "/customers",
    label: "Pelanggan",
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
    href: "/activity",
    label: "Log Aktivitas",
    icon: History,
    permission: "activity.view",
  },
  {
    href: "/settings",
    label: "Pengaturan",
    icon: Settings,
    permission: null,
  },
];

function resolvePageTitle(pathname: string): string {
  if (pathname.startsWith("/dashboard")) return "Dashboard";
  if (pathname.startsWith("/monitoring")) return "Monitoring";
  if (pathname.startsWith("/chat")) return "Live Chat";
  if (pathname.startsWith("/units")) return "Unit & Cabang";
  if (pathname.startsWith("/orders")) return "Transaksi";
  if (pathname.startsWith("/attendance")) return "Absensi";
  if (pathname.startsWith("/customers")) return "Pelanggan";
  if (pathname.startsWith("/promos")) return "Promo";
  if (pathname.startsWith("/finance")) return "Keuangan";
  if (pathname.startsWith("/ai")) return "Gemini AI";
  if (pathname.startsWith("/activity")) return "Aktivitas";
  if (pathname.startsWith("/settings")) return "Pengaturan";
  return "RentalPlus";
}

function isChatViewportPath(pathname: string): boolean {
  if (pathname === "/chat") {
    return true;
  }
  return pathname.startsWith("/chat/") && !pathname.endsWith("/profile");
}

export function AppShell({
  title,
  adminName,
  roleName,
  permissions,
  initialTheme,
  defaultBranchId = null,
  defaultDashboardTimeframe = "30d",
  fullViewport,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [theme, setTheme] = useState<"dark" | "light">(initialTheme);
  const [hideMobileNav, setHideMobileNav] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isFullViewport = fullViewport ?? isChatViewportPath(pathname);
  const resolvedTitle = title ?? resolvePageTitle(pathname);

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
    let cancelled = false;
    const branchQs = defaultBranchId ? `branchId=${defaultBranchId}` : "";
    const dashParams = new URLSearchParams();
    dashParams.set("timeframe", defaultDashboardTimeframe);
    if (defaultBranchId) {
      dashParams.set("branchId", String(defaultBranchId));
    }

    const warmQueue: Array<{
      perm: PermissionKey;
      key: string;
      url: string;
    }> = [
      {
        perm: "dashboard.view",
        key: `dashboard:${defaultDashboardTimeframe}:${defaultBranchId ?? "all"}`,
        url: `/api/dashboard?${dashParams.toString()}`,
      },
      {
        perm: "monitoring.view",
        key: `monitoring:${defaultBranchId ?? "all"}`,
        url: branchQs ? `/api/monitoring?${branchQs}` : "/api/monitoring",
      },
      {
        perm: "units.view",
        key: "units:overview",
        url: "/api/units/overview",
      },
      {
        perm: "orders.view",
        key: "orders:workspace",
        url: "/api/orders?workspace=1",
      },
      {
        perm: "finance.view",
        key: `finance:${defaultBranchId ?? "all"}`,
        url: branchQs ? `/api/finance?${branchQs}` : "/api/finance",
      },
      {
        perm: "customers.view",
        key: "customers:workspace",
        url: "/api/customers?workspace=1",
      },
    ];

    const allowedTasks = warmQueue.filter(
      (item) => !permissions || permissions.includes(item.perm)
    );

    const startTimer = window.setTimeout(() => {
      void (async () => {
        for (const task of allowedTasks) {
          if (cancelled) {
            return;
          }
          await primeAdminCache(task.key, task.url, 30_000);
          await new Promise((resolve) => window.setTimeout(resolve, 180));
        }
      })();
    }, 450);

    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
    };
  }, [permissions, defaultBranchId, defaultDashboardTimeframe]);

  useEffect(() => {
    if (!isFullViewport) {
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
  }, [isFullViewport]);

  const isSecondaryActive = visibleSecondaryItems.some((item) => {
    const base = item.href.startsWith("/settings") ? "/settings" : item.href;
    return pathname.startsWith(base);
  });

  function handleNavigate(href: string) {
    if (pathname !== href) {
      router.push(href);
    }
  }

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
    clearAdminCache();
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/admin/login");
    router.refresh();
  }

  return (
    <>
      <div
        className={
          isFullViewport
            ? "fixed inset-0 flex flex-col overflow-hidden bg-[#f5f5f7] text-[#1c1c1e] dark:bg-black dark:text-[#f5f5f7] print:static print:h-auto print:bg-white print:text-black"
            : "min-h-screen flex flex-col overflow-x-clip bg-[#f5f5f7] text-[#1c1c1e] dark:bg-black dark:text-[#f5f5f7] print:bg-white print:text-black"
        }
      >
        <main
          aria-label={resolvedTitle}
          className={
            isFullViewport
              ? "rp-safe-top flex min-h-0 min-w-0 w-full flex-1 flex-col overflow-hidden pb-0 md:pb-[4.5rem] print:pb-0"
              : "rp-safe-main mx-auto w-full min-w-0 max-w-[1400px] flex-1 px-3.5 sm:px-6 lg:px-10 xl:px-14 print:px-0 print:pt-0 print:pb-0"
          }
        >
          {!isFullViewport &&
            canSee("attendance.view") &&
            !pathname.startsWith("/attendance") && <QuickClockInBanner />}
          {children}
        </main>
      </div>

      <FloatingDock
        tabs={visiblePrimaryTabs}
        pathname={pathname}
        isSecondaryActive={isSecondaryActive}
        hidden={isFullViewport && hideMobileNav}
        onNavigate={handleNavigate}
        onOpenMenu={() => setMobileMenuOpen(true)}
      />

      <MobileMenuSheet
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        adminName={adminName}
        roleName={roleName}
        pathname={pathname}
        items={visibleSecondaryItems}
        theme={theme}
        onNavigate={handleNavigate}
        onToggleTheme={() => void handleToggleTheme()}
        onLogout={() => void handleLogout()}
      />

      <div className="rp-safe-bottom-nav pointer-events-none fixed inset-x-0 bottom-0 z-40 hidden justify-center px-4 md:flex print:hidden">
        <LiquiGlass
          role="navigation"
          aria-label="Navigasi utama RentalPlus"
          radius={26}
          corner="round"
          blur={0.2}
          frost={0.16}
          refraction={48}
          bezel={14}
          elevated
          className="pointer-events-auto select-none"
          contentClassName="flex items-center gap-1 p-1.5"
        >
          {visiblePrimaryTabs.map((tab) => {
            const Icon = tab.icon;
            const active = pathname.startsWith(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={
                  active
                    ? "flex min-w-16 items-center justify-center gap-1.5 rounded-full bg-zinc-900 px-3.5 py-2 text-xs font-semibold leading-none text-white transition-colors dark:bg-zinc-100 dark:text-zinc-950"
                    : "flex min-w-16 items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium leading-none text-zinc-600 transition-colors hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800/80 dark:hover:text-white"
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{tab.label}</span>
              </Link>
            );
          })}

          <MenuTrigger>
            <Button
              aria-label="Menu modul lainnya"
              className={
                isSecondaryActive
                  ? "flex min-w-16 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-zinc-900 px-3.5 py-2 text-xs font-semibold leading-none text-white transition-colors focus:outline-none dark:bg-zinc-100 dark:text-zinc-950"
                  : "flex min-w-16 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium leading-none text-zinc-600 transition-colors data-[hovered]:bg-zinc-200/70 data-[hovered]:text-zinc-950 focus:outline-none dark:text-zinc-300 dark:data-[hovered]:bg-zinc-800/80 dark:data-[hovered]:text-white"
              }
            >
              <LayoutGrid className="h-4 w-4 shrink-0" />
              <span>Menu</span>
            </Button>
            <Popover
              placement="top end"
              offset={12}
              className="z-50 w-60 rounded-[24px] border border-zinc-200 bg-white p-1.5 shadow-xl outline-none dark:border-zinc-800 dark:bg-[#1c1c1e]"
            >
              <div className="mb-1 border-b border-zinc-200 px-3 py-2 dark:border-zinc-800">
                <p className="truncate text-xs font-semibold">{adminName}</p>
                {roleName && (
                  <p className="truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                    {roleName}
                  </p>
                )}
              </div>
              <Menu
                onAction={(key) => {
                  const actionKey = String(key);
                  if (actionKey === "__theme__") {
                    void handleToggleTheme();
                  } else if (actionKey === "__logout__") {
                    void handleLogout();
                  } else {
                    handleNavigate(actionKey);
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
                    {theme === "dark" ? "Mode Terang" : "Mode Gelap"}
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
        </LiquiGlass>
      </div>
    </>
  );
}
