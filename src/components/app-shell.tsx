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

interface AppShellProps {
  title: string;
  subtitle: string;
  adminName: string;
  initialTheme: "dark" | "light";
  fullViewport?: boolean;
  children: ReactNode;
}

const PRIMARY_TABS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/monitoring", label: "Monitoring", icon: CalendarRange },
  { href: "/chat", label: "Chat", icon: MessageCircle },
  { href: "/units", label: "Unit", icon: Smartphone },
] as const;

const SECONDARY_ITEMS = [
  { href: "/orders", label: "Transaksi", icon: ClipboardList },
  { href: "/customers", label: "CRM Penyewa", icon: Users },
  { href: "/promos", label: "Promo", icon: Tag },
  { href: "/finance", label: "Keuangan", icon: Wallet },
  { href: "/ai", label: "AI & Rules .md", icon: Bot },
  { href: "/settings/general", label: "Pengaturan", icon: Settings },
] as const;

export function AppShell({
  title,
  subtitle,
  adminName,
  initialTheme,
  fullViewport = false,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [theme, setTheme] = useState<"dark" | "light">(initialTheme);
  const [hideMobileNav, setHideMobileNav] = useState(false);

  useEffect(() => {
    if (!fullViewport) {
      return;
    }
    function handleChatThread(event: Event) {
      const customEvent = event as CustomEvent<{ open?: boolean }>;
      setHideMobileNav(Boolean(customEvent.detail?.open));
    }
    window.addEventListener("rp:chat-thread", handleChatThread);
    return () => {
      window.removeEventListener("rp:chat-thread", handleChatThread);
      setHideMobileNav(false);
    };
  }, [fullViewport]);

  const isSecondaryActive = SECONDARY_ITEMS.some((item) => {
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
    <div
      className={
        fullViewport
          ? "h-dvh flex flex-col overflow-hidden bg-[#f5f5f7] text-[#1c1c1e] dark:bg-black dark:text-[#f5f5f7] print:h-auto print:bg-white print:text-black"
          : "min-h-screen flex flex-col bg-[#f5f5f7] text-[#1c1c1e] dark:bg-black dark:text-[#f5f5f7] print:bg-white print:text-black"
      }
    >
      <main
        className={
          fullViewport
            ? hideMobileNav
              ? "flex min-h-0 w-full flex-1 flex-col overflow-hidden pb-0 md:pb-[4.5rem] print:pb-0"
              : "flex min-h-0 w-full flex-1 flex-col overflow-hidden pb-16 sm:pb-[4.5rem] print:pb-0"
            : "mx-auto w-full max-w-[1400px] flex-1 px-3 pt-4 pb-24 sm:px-6 sm:pt-5 sm:pb-28 lg:px-10 xl:px-14 print:px-0 print:pt-0 print:pb-0"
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
            </span>
          </div>
        )}
        {children}
      </main>

      <div
        className={
          fullViewport && hideMobileNav
            ? "pointer-events-none fixed inset-x-0 bottom-0 z-40 hidden justify-center px-2 pb-3 sm:px-3 sm:pb-4 md:flex print:hidden"
            : "pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-2 pb-3 sm:px-3 sm:pb-4 print:hidden"
        }
      >
        <nav
          aria-label="Navigasi utama RentalPlus"
          className="pointer-events-auto rp-chrome-glass flex max-w-full items-center gap-0.5 rounded-full border border-zinc-200/90 p-1 shadow-lg dark:border-zinc-700/70 sm:gap-1 sm:p-1.5"
        >
          {PRIMARY_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = pathname.startsWith(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={
                  active
                    ? "flex min-w-14 flex-col items-center justify-center gap-0.5 rounded-full bg-zinc-900 px-2.5 py-1.5 text-[10px] font-semibold text-white transition-colors dark:bg-zinc-100 dark:text-zinc-950 sm:min-w-16 sm:flex-row sm:gap-1.5 sm:px-3.5 sm:py-2 sm:text-xs"
                    : "flex min-w-14 flex-col items-center justify-center gap-0.5 rounded-full px-2.5 py-1.5 text-[10px] font-medium text-zinc-600 transition-colors hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800/80 dark:hover:text-white sm:min-w-16 sm:flex-row sm:gap-1.5 sm:px-3.5 sm:py-2 sm:text-xs"
                }
              >
                <Icon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                <span>{tab.label}</span>
              </Link>
            );
          })}

          <MenuTrigger>
            <Button
              aria-label="Menu modul lainnya"
              className={
                isSecondaryActive
                  ? "flex min-w-14 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full bg-zinc-900 px-2.5 py-1.5 text-[10px] font-semibold text-white transition-colors focus:outline-none dark:bg-zinc-100 dark:text-zinc-950 sm:min-w-16 sm:flex-row sm:gap-1.5 sm:px-3.5 sm:py-2 sm:text-xs"
                  : "flex min-w-14 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full px-2.5 py-1.5 text-[10px] font-medium text-zinc-600 transition-colors data-[hovered]:bg-zinc-200/70 data-[hovered]:text-zinc-950 focus:outline-none dark:text-zinc-300 dark:data-[hovered]:bg-zinc-800/80 dark:data-[hovered]:text-white sm:min-w-16 sm:flex-row sm:gap-1.5 sm:px-3.5 sm:py-2 sm:text-xs"
              }
            >
              <LayoutGrid className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              <span>Menu</span>
            </Button>
            <Popover
              placement="top end"
              offset={14}
              className="z-50 w-56 rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-xl dark:border-zinc-800 dark:bg-[#1c1c1e] outline-none"
            >
              <Menu
                onAction={(key) => {
                  const actionKey = String(key);
                  if (actionKey === "__theme__") {
                    void handleToggleTheme();
                  } else if (actionKey === "__logout__") {
                    void handleLogout();
                  } else {
                    router.push(actionKey);
                  }
                }}
                className="outline-none"
              >
                {SECONDARY_ITEMS.map((item) => {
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
                    {theme === "dark" ? "Aktifkan Mode Terang" : "Aktifkan Mode Gelap"}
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
    </div>
  );
}
