import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { requireAdminSession } from "@/lib/auth";
import { resolveInitialTheme } from "@/lib/theme";

interface ModuleStageProps {
  title: string;
  subtitle: string;
  phaseLabel: string;
  summary: string;
  highlights: string[];
}

export async function ModuleStage({
  title,
  subtitle,
  phaseLabel,
  summary,
  highlights,
}: ModuleStageProps) {
  const [session, initialTheme] = await Promise.all([
    requireAdminSession(),
    resolveInitialTheme(),
  ]);

  return (
    <AppShell
      title={title}
      subtitle={subtitle}
      adminName={session.displayName}
      initialTheme={initialTheme}
    >
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#1c1c1e]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
          <div>
            <p className="text-xs font-medium text-[#007aff] dark:text-[#0a84ff]">
              {phaseLabel}
            </p>
            <h2 className="mt-0.5 text-base font-semibold tracking-tight">
              {title}
            </h2>
          </div>
          <Link
            href="/monitoring"
            className="rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Ke Monitoring
          </Link>
        </div>

        <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-300">
          {summary}
        </p>

        <ul className="mt-4 space-y-2 border-t border-zinc-200 pt-4 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
          {highlights.map((item) => (
            <li key={item} className="flex items-start gap-2">
              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#007aff] dark:bg-[#0a84ff]" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>
    </AppShell>
  );
}
