"use client";

import {
  Bot,
  CalendarRange,
  ClipboardList,
  LayoutGrid,
  LogOut,
  MessageCircle,
  Moon,
  Settings,
  Smartphone,
  Sun,
  Tag,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useState } from "react";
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
  children: ReactNode;
}

const PRIMARY_TABS = [
  { href: "/monitoring", label: "Monitoring", icon: CalendarRange },
  { href: "/orders", label: "Transaksi", icon: ClipboardList },
  { href: "/chat", label: "Chat", icon: MessageCircle },
  { href: "/units", label: "Unit", icon: Smartphone },
] as const;

const SECONDARY_ITEMS = [
  { href: "/customers", label: "CRM Penyewa", icon: Users },
  { href: "/promos", label: "Promo", icon: Tag },
  { href: "/finance", label: "Keuangan", icon: Wallet },
  { href: "/ai", label: "AI & Knowledge .md", icon: Bot },
  { href: "/settings", label: "Pengaturan", icon: Settings },
] as const;

export function AppShell({
  title,
  subtitle,
  adminName,
  initialTheme,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [theme, setTheme] = useState<"dark" | "light">(initialTheme);

  const isSecondaryActive = SECONDARY_ITEMS.some((item) =>
    pathname.startsWith(item.href)
  );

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
    <div className="min-h-screen flex flex-col bg-[#f5f5f7] text-[#1c1c1e] dark:bg-black dark:text-[#f5f5f7]">
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 dark:border-zinc-800/80 rp-chrome-glass">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/monitoring" className="shrink-0 flex items-center">
              <Image
                src={
                  theme === "dark"
                    ? "/images/logo/LOGO RENTAL PLUS WHITE.png"
                    : "/images/logo/LOGO RENTAL PLUS BLACK TRANSPARENT.png"
                }
                alt="RentalPlus"
                width={116}
                height={30}
                priority
              />
            </Link>
            <div className="hidden h-5 w-px bg-zinc-300 dark:bg-zinc-800 sm:block" />
            <div className="min-w-0 hidden sm:block">
              <p className="truncate text-sm font-semibold tracking-tight">
                {title}
              </p>
              <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                {subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              onPress={handleToggleTheme}
              aria-label={
                theme === "dark"
                  ? "Aktifkan mode terang"
                  : "Aktifkan mode gelap"
              }
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 transition-colors data-[hovered]:bg-zinc-100 data-[pressed]:scale-95 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:data-[hovered]:bg-zinc-800 focus:outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-[#007aff]"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>

            <MenuTrigger>
              <Button
                aria-label="Menu akun admin"
                className="inline-flex h-9 items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-800 transition-colors data-[hovered]:bg-zinc-100 data-[pressed]:scale-95 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:data-[hovered]:bg-zinc-800 focus:outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-[#007aff]"
              >
                <UserCheck className="h-3.5 w-3.5 text-[#007aff] dark:text-[#0a84ff]" />
                <span className="max-w-28 truncate">{adminName}</span>
              </Button>
              <Popover
                placement="bottom end"
                offset={8}
                className="z-50 w-52 rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-lg dark:border-zinc-800 dark:bg-[#1c1c1e] outline-none"
              >
                <Menu
                  onAction={(key) => {
                    if (key === "settings") {
                      router.push("/settings");
                    } else if (key === "logout") {
                      void handleLogout();
                    }
                  }}
                  className="outline-none"
                >
                  <MenuItem
                    id="settings"
                    className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-800 outline-none data-[focused]:bg-zinc-100 dark:text-zinc-100 dark:data-[focused]:bg-zinc-800"
                  >
                    <Settings className="h-4 w-4 text-zinc-500" />
                    <span>Pengaturan Sistem</span>
                  </MenuItem>
                  <Separator className="my-1 h-px bg-zinc-200 dark:bg-zinc-800" />
                  <MenuItem
                    id="logout"
                    className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-red-600 outline-none data-[focused]:bg-red-50 dark:text-red-400 dark:data-[focused]:bg-red-950/40"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Keluar</span>
                  </MenuItem>
                </Menu>
              </Popover>
            </MenuTrigger>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-32 sm:px-6">
        <div className="mb-5 sm:hidden">
          <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">{subtitle}</p>
        </div>
        {children}
      </main>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-4">
        <nav
          aria-label="Navigasi utama RentalPlus"
          className="pointer-events-auto rp-chrome-glass flex items-center gap-1 rounded-full border border-zinc-200/90 p-1.5 shadow-lg dark:border-zinc-700/70"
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
                    ? "flex min-w-16 flex-col items-center justify-center gap-0.5 rounded-full bg-zinc-900 px-3.5 py-2 text-[11px] font-semibold text-white transition-colors dark:bg-zinc-100 dark:text-zinc-950 sm:flex-row sm:gap-1.5 sm:px-4 sm:text-xs"
                    : "flex min-w-16 flex-col items-center justify-center gap-0.5 rounded-full px-3.5 py-2 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800/80 dark:hover:text-white sm:flex-row sm:gap-1.5 sm:px-4 sm:text-xs"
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
                  ? "flex min-w-16 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full bg-zinc-900 px-3.5 py-2 text-[11px] font-semibold text-white transition-colors focus:outline-none dark:bg-zinc-100 dark:text-zinc-950 sm:flex-row sm:gap-1.5 sm:px-4 sm:text-xs"
                  : "flex min-w-16 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full px-3.5 py-2 text-[11px] font-medium text-zinc-600 transition-colors data-[hovered]:bg-zinc-200/70 data-[hovered]:text-zinc-950 focus:outline-none dark:text-zinc-300 dark:data-[hovered]:bg-zinc-800/80 dark:data-[hovered]:text-white sm:flex-row sm:gap-1.5 sm:px-4 sm:text-xs"
              }
            >
              <LayoutGrid className="h-4 w-4 shrink-0" />
              <span>Menu</span>
            </Button>
            <Popover
              placement="top end"
              offset={14}
              className="z-50 w-56 rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-xl dark:border-zinc-800 dark:bg-[#1c1c1e] outline-none"
            >
              <Menu
                onAction={(key) => {
                  router.push(String(key));
                }}
                className="outline-none"
              >
                {SECONDARY_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = pathname.startsWith(item.href);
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
              </Menu>
            </Popover>
          </MenuTrigger>
        </nav>
      </div>
    </div>
  );
}
