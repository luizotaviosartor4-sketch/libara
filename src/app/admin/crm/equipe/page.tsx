import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, Card } from "@/components/ui";
import { DemoBadge, DemoToggle, EmptyState, PageHeader, SectionTitle } from "@/components/crm/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { AREA, label } from "@/lib/crm/labels";
import { wantsDemo } from "@/lib/crm/server";
import { formatBRL, formatDate } from "@/lib/utils/format";

export const metadata: Metadata = { title: "CRM — sócios e indicadores" };

type Member = { id: string; name: string; title: string | null; area: string; responsibilities: string | null; email: string | null; active: boolean; is_demo: boolean };
type Perf = { kind: string; person_id: string; companies: number; deals_open: number; pipeline_value: number | null; won_count: number; won_value: number | null; tasks_open: number | null; tasks_overdue: number | null };
type Kpi = {
  id: string; name: string; description: string | null; unit: string; target: number | null; direction: string; area: string;
  period_start: string | null; period_end: string | null; is_demo: boolean; owner: { name: string } | null;
  entries: { value: number; recorded_on: string; note: string | null }[];
};

function fmt(v: number | null, unit: string) {
  if (v === null || v === undefined) return "—";
  if (unit === "R$") return formatBRL(v);
  const n = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(v);
  return unit === "%" ? `${n}%` : `${n} ${unit}`;
}

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  const session = await requireStaff("crm.read");
  const sp = await searchParams;
  const demo = wantsDemo(sp);
  const supabase = await createClient();
  let mq = supabase.from("crm_team_members").select("*").order("active", { ascending: false }).order("name");
  let kq = supabase.from("crm_kpis").select("id, name, description, unit, target, direction, area, period_start, period_end, is_demo, owner:crm_team_members(name), entries:crm_kpi_entries(value, recorded_on, note)")
    .eq("active", true).order("name");
  if (!demo) { mq = mq.eq("is_demo", false); kq = kq.eq("is_demo", false); }
  const [{ data: members }, { data: kpis }, { data: perf }] = await Promise.all([
    mq, kq, supabase.rpc("crm_performance", { p_include_demo: demo, p_from: null, p_to: null }),
  ]);
  const perfBy = new Map(((perf ?? []) as Perf[]).filter((p) => p.kind === "member").map((p) => [p.person_id, p]));
  const admin = can(session, "crm.admin");
  const write = can(session, "crm.write");

  return (
    <div className="space-y-8">
      <PageHeader
        title="Sócios, equipe e indicadores"
        description="Quem é responsável por cada frente (estratégia, operações, comercial), o que cada um tem em mãos e como estão as metas."
        actions={<>
          <DemoToggle path="/admin/crm/equipe" params={{}} on={demo} />
          {admin && <ButtonLink href="/admin/crm/editar/socio/novo" size="sm">Adicionar pessoa</ButtonLink>}
        </>}
      />
      <section className="space-y-3">
        <SectionTitle>Pessoas</SectionTitle>
        {!members?.length ? (
          <EmptyState title="Ninguém cadastrado ainda" action={admin ? <ButtonLink href="/admin/crm/editar/socio/novo" size="sm">Adicionar sócio ou pessoa da equipe</ButtonLink> : undefined}>
            Cadastre os sócios (por exemplo CEO, COO e CCO) e quem mais atende lojistas, para distribuir empresas, negócios e tarefas.
          </EmptyState>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(members as Member[]).map((m) => {
              const p = perfBy.get(m.id);
              return (
                <Card key={m.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-navy-950">{m.name} <DemoBadge show={m.is_demo} /></p>
                      <p className="text-xs text-neutral-500">{[m.title, label(AREA, m.area)].filter(Boolean).join(" · ")}{!m.active && " · inativo"}</p>
                    </div>
                    {admin && <Link className="text-xs text-accent-700 hover:underline" href={`/admin/crm/editar/socio/${m.id}`}>Editar</Link>}
                  </div>
                  {m.responsibilities && <p className="whitespace-pre-line text-sm text-neutral-700">{m.responsibilities}</p>}
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-lg bg-neutral-50 p-2"><p className="text-base font-semibold tabular-nums text-navy-950">{p?.companies ?? 0}</p>empresas</div>
                    <div className="rounded-lg bg-neutral-50 p-2"><p className="text-base font-semibold tabular-nums text-navy-950">{p?.deals_open ?? 0}</p>negócios</div>
                    <Link href={`/admin/crm/tarefas?resp=${m.id}${demo ? "&demo=1" : ""}`} className="rounded-lg bg-neutral-50 p-2 hover:bg-neutral-100">
                      <p className={`text-base font-semibold tabular-nums ${(p?.tasks_overdue ?? 0) > 0 ? "text-amber-700" : "text-navy-950"}`}>{p?.tasks_open ?? 0}</p>tarefas{(p?.tasks_overdue ?? 0) > 0 ? ` (${p!.tasks_overdue} atrasadas)` : ""}
                    </Link>
                  </div>
                  {p && (p.won_count > 0 || p.pipeline_value) ? (
                    <p className="text-xs text-neutral-500">Pipeline {formatBRL(p.pipeline_value ?? 0)} · ganhos em 90 dias: {p.won_count} ({formatBRL(p.won_value ?? 0)})</p>
                  ) : null}
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <SectionTitle action={admin && <ButtonLink href="/admin/crm/editar/indicador/novo" size="sm" variant="outline">Novo indicador</ButtonLink>}>Indicadores e metas</SectionTitle>
        {!kpis?.length ? (
          <EmptyState title="Nenhum indicador definido">Crie indicadores com meta e responsável (por exemplo: lojistas ativos, negócios ganhos no mês) e registre as medições.</EmptyState>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {(kpis as unknown as Kpi[]).map((k) => {
              const entries = [...k.entries].sort((a, b) => b.recorded_on.localeCompare(a.recorded_on));
              const last = entries[0];
              const pct = last && k.target ? (k.direction === "up" ? last.value / k.target : k.target / Math.max(last.value, 0.0001)) * 100 : null;
              const ok = pct !== null && pct >= 100;
              return (
                <Card key={k.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-navy-950">{k.name} <DemoBadge show={k.is_demo} /></p>
                      <p className="text-xs text-neutral-500">{label(AREA, k.area)}{k.owner ? ` · ${k.owner.name}` : ""}{k.period_end ? ` · até ${formatDate(k.period_end)}` : ""} · {k.direction === "up" ? "maior é melhor" : "menor é melhor"}</p>
                    </div>
                    <div className="flex shrink-0 gap-3 text-xs">
                      {write && <Link className="text-accent-700 hover:underline" href={`/admin/crm/editar/medicao/novo?kpi_id=${k.id}`}>Registrar medição</Link>}
                      {admin && <Link className="text-accent-700 hover:underline" href={`/admin/crm/editar/indicador/${k.id}`}>Editar</Link>}
                    </div>
                  </div>
                  <div className="flex items-end gap-3">
                    <p className="text-2xl font-semibold tabular-nums text-navy-950">{last ? fmt(last.value, k.unit) : "—"}</p>
                    <p className="pb-1 text-sm text-neutral-500">meta {fmt(k.target, k.unit)}</p>
                    {pct !== null && <Badge tone={ok ? "green" : "amber"}>{Math.round(pct)}% da meta</Badge>}
                  </div>
                  {pct !== null && <div className="h-2 overflow-hidden rounded-full bg-neutral-100"><div className={`h-full rounded-full ${ok ? "bg-emerald-500" : "bg-amber-400"}`} style={{ width: `${Math.min(100, pct)}%` }} /></div>}
                  {!last && <p className="text-xs text-neutral-500">Nenhuma medição registrada ainda.</p>}
                  {entries.length > 1 && (
                    <p className="text-xs text-neutral-500">Anteriores: {entries.slice(1, 5).map((e) => `${fmt(e.value, k.unit)} em ${formatDate(e.recorded_on)}`).join(" · ")}</p>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
