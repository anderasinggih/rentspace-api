"use client";

export function PageSkeleton() {
  return (
    <div className="space-y-5 animate-pulse py-1">
      <div className="flex items-center justify-between gap-3">
        <div className="h-9 w-40 rounded-xl bg-zinc-200/80 dark:bg-zinc-900" />
        <div className="flex gap-2">
          <div className="h-9 w-28 rounded-xl bg-zinc-200/80 dark:bg-zinc-900" />
          <div className="h-9 w-24 rounded-xl bg-zinc-200/80 dark:bg-zinc-900" />
        </div>
      </div>
      <div className="space-y-3 border-b border-zinc-200/70 pb-5 dark:border-zinc-800/70">
        <div className="h-3 w-36 rounded bg-zinc-200/80 dark:bg-zinc-900" />
        <div className="h-10 w-56 rounded-xl bg-zinc-200/80 dark:bg-zinc-900" />
        <div className="grid grid-cols-2 gap-4 pt-2 sm:grid-cols-4">
          <div className="h-11 rounded-xl bg-zinc-200/70 dark:bg-zinc-900/80" />
          <div className="h-11 rounded-xl bg-zinc-200/70 dark:bg-zinc-900/80" />
          <div className="h-11 rounded-xl bg-zinc-200/70 dark:bg-zinc-900/80" />
          <div className="h-11 rounded-xl bg-zinc-200/70 dark:bg-zinc-900/80" />
        </div>
      </div>
      <div className="space-y-2.5">
        <div className="h-12 rounded-xl bg-zinc-200/70 dark:bg-zinc-900/70" />
        <div className="h-12 rounded-xl bg-zinc-200/60 dark:bg-zinc-900/60" />
        <div className="h-12 rounded-xl bg-zinc-200/50 dark:bg-zinc-900/50" />
      </div>
    </div>
  );
}
