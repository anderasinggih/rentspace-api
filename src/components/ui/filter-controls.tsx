"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";
import { Button } from "react-aria-components";

interface FilterToolbarProps {
  children: ReactNode;
  className?: string;
}

export function FilterToolbar({ children, className = "" }: FilterToolbarProps) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-[#1c1c1e] ${className}`}
    >
      {children}
    </div>
  );
}

export function FilterSelect({
  className = "",
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={`rp-filter-control h-8 min-w-0 max-w-full rounded-lg border border-zinc-200 bg-[#f5f5f7] px-2.5 text-xs font-medium text-zinc-800 focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black dark:text-zinc-100 ${className}`}
    />
  );
}

export function FilterSearchInput({
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div
      className={`flex h-8 min-w-0 items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#f5f5f7] px-2.5 dark:border-zinc-700 dark:bg-black ${className}`}
    >
      <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
      <input
        {...props}
        type={props.type ?? "search"}
        className="rp-filter-control min-w-0 w-full bg-transparent text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-500"
      />
    </div>
  );
}

export function FilterDateInput({
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      type="date"
      className={`rp-filter-control h-8 min-w-0 max-w-full rounded-lg border border-zinc-200 bg-[#f5f5f7] px-2 text-xs text-zinc-800 focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black dark:text-zinc-100 ${className}`}
    />
  );
}

interface FilterPrimaryButtonProps {
  onPress: () => void;
  isDisabled?: boolean;
  children: ReactNode;
  className?: string;
}

export function FilterPrimaryButton({
  onPress,
  isDisabled,
  children,
  className = "",
}: FilterPrimaryButtonProps) {
  return (
    <Button
      type="button"
      isDisabled={isDisabled}
      onPress={onPress}
      className={`inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-lg bg-[#007aff] px-3 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff] ${className}`}
    >
      {children}
    </Button>
  );
}

interface FilterPrimaryLinkProps {
  href: string;
  children: ReactNode;
  className?: string;
}

export function FilterPrimaryLink({
  href,
  children,
  className = "",
}: FilterPrimaryLinkProps) {
  return (
    <Link
      href={href}
      className={`inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg bg-[#007aff] px-3 text-xs font-medium text-white dark:bg-[#0a84ff] ${className}`}
    >
      {children}
    </Link>
  );
}
