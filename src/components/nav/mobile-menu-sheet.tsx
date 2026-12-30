"use client";

import type { LucideIcon } from "lucide-react";
import { ChevronRight, LogOut, Moon, Sun, User } from "lucide-react";
import { useEffect } from "react";
import { hapticTap } from "@/lib/haptics";

export interface MobileSheetMenuItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

interface MobileMenuSheetProps {
  open: boolean;
  onClose: () => void;
  adminName: string;
  roleName?: string;
  pathname: string;
  items: MobileSheetMenuItem[];
  theme: "dark" | "light";
  onNavigate: (href: string) => void;
  onToggleTheme: () => void;
  onLogout: () => void;
}

export function MobileMenuSheet({
  open,
  onClose,
  adminName,
  roleName,
  pathname,
  items,
  theme,
  onNavigate,
  onToggleTheme,
  onLogout,
}: MobileMenuSheetProps) {
  useEffect(() => {
    if (!open) {
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 md:hidden flex items-end justify-center bg-black/45 rp-ios-backdrop-in print:hidden"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full rounded-t-[26px] border-t border-zinc-200 bg-[#f5f5f7] px-4 pt-2.5 rp-safe-bottom-sheet space-y-4 max-h-[85vh] overflow-y-auto overscroll-contain shadow-2xl rp-ios-sheet-up dark:border-zinc-800 dark:bg-black">
        <div className="mx-auto h-1 w-10 rounded-full bg-zinc-300 dark:bg-zinc-700" />

        <div className="rounded-2xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-[#1c1c1e]">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#007aff] text-white dark:bg-[#0a84ff]">
                <User className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold leading-tight text-zinc-900 dark:text-zinc-100">
                  {adminName}
                </p>
                {roleName && (
                  <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400">
                    {roleName}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                hapticTap();
                onToggleTheme();
              }}
              className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-zinc-100 px-3 text-xs font-medium text-zinc-900 transition-transform active:scale-95 dark:bg-zinc-800 dark:text-zinc-100"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="h-3.5 w-3.5" />
                  <span>Terang</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5" />
                  <span>Gelap</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="px-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Modul Lainnya
          </p>
          <div className="divide-y divide-zinc-200 overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-[#1c1c1e]">
            {items.map((item) => {
              const Icon = item.icon;
              const base = item.href.startsWith("/settings")
                ? "/settings"
                : item.href;
              const active = pathname.startsWith(base);
              return (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => {
                    hapticTap();
                    onClose();
                    onNavigate(item.href);
                  }}
                  className={
                    active
                      ? "flex w-full cursor-pointer items-center justify-between gap-3 bg-[#007aff]/10 px-3.5 py-3 text-left transition-opacity active:opacity-80 dark:bg-[#0a84ff]/15"
                      : "flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-3 text-left transition-opacity active:opacity-80"
                  }
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-[#007aff] dark:bg-zinc-800 dark:text-[#0a84ff]">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                      {item.label}
                    </span>
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-400 dark:text-zinc-500" />
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            hapticTap();
            onClose();
            onLogout();
          }}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-red-200 bg-white px-4 py-3 text-xs font-semibold text-red-600 transition-transform active:scale-[0.99] dark:border-red-900/50 dark:bg-[#1c1c1e] dark:text-red-400"
        >
          <LogOut className="h-4 w-4" />
          <span>Keluar dari Akun</span>
        </button>
      </div>
    </div>
  );
}
