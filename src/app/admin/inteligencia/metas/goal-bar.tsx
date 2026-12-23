import type { GoalStatus } from "@/lib/intel";
import { cn, formatBRL } from "@/lib/utils/format";

/** Quanto da meta já foi vendido, com a marca de onde deveria estar hoje. */
export function GoalBar({ status, dark, thin }: { status: GoalStatus; dark?: boolean; thin?: boolean }) {
  const mark = status.phase === "current" && !status.reached && status.expected < 100;
  return (
    <div aria-hidden className={cn("relative", thin ? "h-2" : "h-3.5")}>
      <div className={cn("h-full overflow-hidden rounded-r", dark ? "bg-white/10" : "bg-accent-50")}>
        <span className={cn("animate-grow-x block h-full origin-left rounded-r", dark ? "bg-accent-500" : "bg-chart")} style={{ width: `${Math.min(100, status.pct)}%` }} />
      </div>
      {mark && <span className={cn("absolute -inset-y-1 w-0.5 rounded", dark ? "bg-white" : "bg-navy-950")} style={{ left: `${status.expected}%` }} />}
    </div>
  );
}

export function goalText(s: GoalStatus): string {
  if (s.reached) return "Meta batida!";
  if (s.phase === "past") return `Faltaram ${formatBRL(s.missing)}.`;
  if (s.phase === "future") return "O mês ainda não começou.";
  return `Faltam ${formatBRL(s.missing)}: ${formatBRL(s.perDay!)} por dia até o fim do mês.`;
}
