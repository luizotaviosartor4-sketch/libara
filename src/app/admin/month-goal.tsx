import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Card } from "@/components/ui";
import { goalStatus, monthName, type GoalsIntel } from "@/lib/intel";
import { createClient } from "@/lib/supabase/server";
import { formatBRL } from "@/lib/utils/format";
import { GoalBar, goalText } from "./inteligencia/metas/goal-bar";

/** Metas do mês no Dashboard: a da empresa e a da própria pessoa. Sem meta, não aparece. */
export async function MonthGoal({ userId }: { userId: string }) {
  const { data, error } = await (await createClient()).rpc("goals_overview");
  if (error) throw new Error(error.message);
  const g = data as unknown as GoalsIntel;
  const mine = g.people.find((p) => p.id === userId);
  const goals = [{ label: "Empresa toda", ...g.company }, ...(mine ? [{ ...mine, label: "Você" }] : [])].filter((x) => x.target !== null);
  if (!goals.length) return null;
  return (
    <Link href="/admin/inteligencia/metas" className="group block rounded-[var(--radius-card)]">
      <Card className="p-5 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.99]">
        <h2 className="flex items-center justify-between gap-3 font-semibold text-navy-950">Meta de {monthName(g.month)}<ArrowRight aria-hidden className="h-4 w-4 text-neutral-400 transition group-hover:translate-x-0.5" /></h2>
        <div className="mt-3 grid grid-cols-1 gap-5 sm:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]">
          {goals.map((x) => {
            const s = goalStatus({ target: x.target!, sold: x.sold }, g.month, g.today);
            return (
              <div key={x.label} className="text-sm">
                <p className="mb-2.5 flex items-baseline justify-between gap-3"><span className="text-neutral-700">{x.label}: {formatBRL(x.sold)} de {formatBRL(x.target!)}</span><span className="text-xl font-semibold tabular-nums text-navy-950">{s.pct}%</span></p>
                <GoalBar status={s} thin />
                <p className="mt-2 text-xs text-neutral-600">{goalText(s)}</p>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-neutral-600">O traço na barra mostra onde a venda deveria estar hoje.</p>
      </Card>
    </Link>
  );
}
