export const LABEL_TONE_OPTIONS = [
  { id: "zinc", label: "Netral", dotClass: "bg-zinc-400" },
  { id: "blue", label: "Biru", dotClass: "bg-blue-500" },
  { id: "emerald", label: "Hijau", dotClass: "bg-emerald-500" },
  { id: "amber", label: "Kuning", dotClass: "bg-amber-500" },
  { id: "rose", label: "Merah", dotClass: "bg-rose-500" },
  { id: "violet", label: "Ungu", dotClass: "bg-violet-500" },
] as const;

export function getLabelToneClass(tone: string): string {
  switch (tone) {
    case "blue":
      return "bg-blue-500/12 text-blue-700 border-blue-500/25 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30";
    case "emerald":
      return "bg-emerald-500/12 text-emerald-700 border-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30";
    case "amber":
      return "bg-amber-500/12 text-amber-700 border-amber-500/25 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30";
    case "rose":
      return "bg-rose-500/12 text-rose-700 border-rose-500/25 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30";
    case "violet":
      return "bg-violet-500/12 text-violet-700 border-violet-500/25 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30";
    default:
      return "bg-zinc-500/12 text-zinc-700 border-zinc-500/25 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700";
  }
}

export function getLabelDotClass(tone: string): string {
  switch (tone) {
    case "blue":
      return "bg-blue-500";
    case "emerald":
      return "bg-emerald-500";
    case "amber":
      return "bg-amber-500";
    case "rose":
      return "bg-rose-500";
    case "violet":
      return "bg-violet-500";
    default:
      return "bg-zinc-400";
  }
}
