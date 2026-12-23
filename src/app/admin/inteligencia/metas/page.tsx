import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Trophy } from "lucide-react";
import { Card, RollingNumber } from "@/components/ui";
import { DealScene } from "@/components/ui/deal-scene";
import { requireStaff } from "@/lib/auth/session";
import { addMonths, goalStatus, monthName, readMonth, type GoalsIntel } from "@/lib/intel";
import { createClient } from "@/lib/supabase/server";
import { todayBR } from "@/lib/proposals";
import { cn, formatBRL } from "@/lib/utils/format";
import { initials } from "../../clientes/parts";
import { FilterSelect } from "../../funil/filter-select";
import { Panel } from "../../performance";
import { Hero, intelTabs, Nothing, type Search } from "../parts";
import { GoalsButton } from "./form";
import { GoalBar, goalText } from "./goal-bar";
import { GoalHistory } from "./history";

export const metadata: Metadata = { title: "Metas · Inteligência comercial" };

export default async function GoalsPage({ searchParams }: { searchParams: Search }) {
  const session = await requireStaff("reports.view");
  if (!intelTabs(session).length) redirect("/admin/sem-permissao");
  const month = readMonth((await searchParams).mes, todayBR());
  const { data, error } = await (await createClient()).rpc("goals_overview", { p_month: month });
  if (error) throw new Error(error.message);
  const g = data as unknown as GoalsIntel;
  const current = `${g.today.slice(0, 7)}-01`;
  const months = [2, 1, 0, -1, -2, -3, -4, -5, -6, -7, -8, -9, -10, -11].map((n) => addMonths(current, n)).map((m) => ({ id: m.slice(0, 7), name: monthName(m, true) }));
  const s = g.company.target === null ? null : goalStatus({ target: g.company.target, sold: g.company.sold }, g.month, g.today);
  const anyGoal = s !== null || g.people.some((p) => p.target !== null);
  const people = g.people.filter((p) => p.target !== null || p.sold > 0);

  return (
    <div className="space-y-5">
      <Hero session={session} active="metas" text="Quanto já foi vendido no mês e quanto falta.">
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <div className="w-56"><FilterSelect path="/admin/inteligencia/metas" name="mes" label="Mês" value={g.month.slice(0, 7)} options={months} /></div>
          {g.can_edit && <GoalsButton key={g.month} month={g.month} company={g.company} people={g.people} />}
        </div>
      </Hero>
      {!anyGoal && (
        <Nothing scene={<DealScene className="mx-auto w-52" />} title={`Sem meta em ${monthName(g.month)}`} text={g.can_edit ? "Toque em “Definir metas” para dizer quanto a empresa e cada pessoa devem vender. O progresso é calculado sozinho, pelas vendas confirmadas." : "Quem coordena o comercial define as metas."} />
      )}
      <div key={g.month} className="animate-enter grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-4 empty:hidden">
        {s && (
          <section aria-labelledby="meta-empresa" className="brand-surface relative overflow-hidden rounded-3xl p-6 text-white shadow-card sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <h2 id="meta-empresa" className="text-sm text-navy-200">Empresa toda, {monthName(g.month)}</h2>
              {s.reached && <span aria-hidden className="animate-pop grid h-11 w-11 place-items-center rounded-2xl bg-accent-500 text-navy-950"><Trophy className="h-5 w-5" /></span>}
            </div>
            <p className="mt-1 text-5xl font-semibold tracking-tight"><RollingNumber value={s.pct} />%</p>
            <p className="mb-5 mt-1.5 text-sm text-navy-100">{formatBRL(g.company.sold)} de {formatBRL(g.company.target!)}</p>
            <GoalBar status={s} dark />
            <p className="mt-4 text-sm font-medium">{goalText(s)}</p>
            {s.phase === "current" && !s.reached && <p className="mt-1 text-sm text-navy-200">A marca branca mostra onde a venda deveria estar hoje: {s.expected}%.</p>}
            {s.projected !== null && !s.reached && <p className="mt-1 text-sm text-navy-200">Nesse ritmo, o mês fecha em cerca de {formatBRL(Math.round(s.projected))}.</p>}
          </section>
        )}
        {g.history.some((m) => m.sold > 0 || m.target !== null) && <Panel title="Últimos 6 meses" note="Vendas da empresa e a meta de cada mês"><GoalHistory months={g.history} /></Panel>}
        </div>
        {people.length > 0 && (
          <Panel title="Por pessoa" note="Vendas confirmadas de cada responsável">
            <ul className="divide-y divide-neutral-100">
              {people.map((p) => {
                const x = p.target === null ? null : goalStatus({ target: p.target, sold: p.sold }, g.month, g.today);
                return (
                  <li key={p.id} className="flex items-start gap-3 py-3.5">
                    <span aria-hidden className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl text-xs font-semibold", x?.reached ? "bg-accent-500 text-navy-950" : "bg-navy-950 text-white")}>{x?.reached ? <Trophy className="h-4 w-4" /> : initials(p.name)}</span>
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="flex items-baseline justify-between gap-3"><span className="min-w-0 break-words font-medium text-navy-950">{p.name}</span><span className="shrink-0 font-semibold tabular-nums text-navy-950">{x ? `${x.pct}%` : formatBRL(p.sold)}</span></p>
                      {x ? <><p className="mb-2.5 text-neutral-600">{formatBRL(p.sold)} de {formatBRL(p.target!)}</p><GoalBar status={x} thin /><p className="mt-2 text-xs text-neutral-600">{goalText(x)}</p></> : <p className="text-neutral-600">Sem meta neste mês</p>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Panel>
        )}
      </div>
    </div>
  );
}
