import type { Metadata } from "next";
import Link from "next/link";
import { Alert, ButtonLink, Card } from "@/components/ui";
import { DemoToggle, PageHeader, SectionTitle, Stat } from "@/components/crm/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { DEAL_STAGE, OPEN_STAGES, companyName, label, scoreTone } from "@/lib/crm/labels";
import { wantsDemo } from "@/lib/crm/server";
import { todaySP, rows } from "@/lib/crm/format";
import { formatBRL, formatDate } from "@/lib/utils/format";
import { Badge } from "@/components/ui";

export const metadata: Metadata = { title: "CRM — painel" };

type Dashboard = Record<string, number | null> & {
  period: { from: string; to: string };
  pipeline_by_stage: Record<string, { count: number; value: number | null }>;
};

const PERIODS = [
  { key: "30", label: "30 dias" },
  { key: "90", label: "90 dias" },
  { key: "365", label: "12 meses" },
];

export default async function CrmDashboardPage({ searchParams }: { searchParams: Promise<{ demo?: string; dias?: string }> }) {
  const session = await requireStaff("crm.read");
  const sp = await searchParams;
  const demo = wantsDemo(sp);
  const days = PERIODS.some((p) => p.key === sp.dias) ? Number(sp.dias) : 90;
  const from = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);

  const supabase = await createClient();
  let matchQ = supabase.from("crm_matches")
    .select("id, score, estimated_value, status, is_demo, offer:crm_offers(title, company:crm_companies(legal_name, trade_name)), demand:crm_demands(title, company:crm_companies(legal_name, trade_name))")
    .in("status", ["suggested", "validating"]).order("score", { ascending: false }).limit(5);
  let taskQ = supabase.from("crm_tasks").select("id, title, due_date, is_demo, assignee:crm_team_members(name)")
    .in("status", ["todo", "doing"]).lt("due_date", todaySP()).order("due_date").limit(5);
  if (!demo) { matchQ = matchQ.eq("is_demo", false); taskQ = taskQ.eq("is_demo", false); }
  const [{ data, error }, { data: matches }, { data: late }] = await Promise.all([
    supabase.rpc("crm_dashboard", { p_include_demo: demo, p_from: from, p_to: null }),
    matchQ,
    taskQ,
  ]);

  if (error) return <Alert tone="error" title="Não foi possível carregar o painel">Tente recarregar a página. Se continuar, avise o administrador.</Alert>;
  const d = data as Dashboard;
  const brl = (v: number | null | undefined) => (v === null || v === undefined ? null : formatBRL(v));
  const totalCompanies = (d.retailers ?? 0) + (d.suppliers ?? 0);
  const params = { dias: sp.dias };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Painel comercial"
        description={`Período: ${formatDate(d.period.from)} a ${formatDate(d.period.to)}. Os números vêm direto do banco; onde não há dado, aparece um traço.`}
        actions={
          <>
            {PERIODS.map((p) => (
              <Link key={p.key} href={`/admin/crm?dias=${p.key}${demo ? "&demo=1" : ""}`}
                className={`rounded-full px-3 py-1 text-xs font-medium ${String(days) === p.key ? "bg-navy-950 text-white" : "border border-neutral-300 bg-white text-neutral-600"}`}>
                {p.label}
              </Link>
            ))}
            <DemoToggle path="/admin/crm" params={params} on={demo} />
          </>
        }
      />

      {!demo && totalCompanies === 0 && (
        <Alert tone="info" title="O CRM ainda está vazio">
          Comece cadastrando lojistas e fornecedores.{" "}
          {(d.demo_records ?? 0) > 0
            ? <>Existem dados de demonstração: ligue “Incluir demonstração” para vê-los.</>
            : can(session, "crm.admin") ? <>Se quiser testar antes, crie dados de demonstração em <Link className="underline" href="/admin/crm/configuracoes">Configurações</Link>.</> : null}
        </Alert>
      )}

      <section className="space-y-3">
        <SectionTitle>Base comercial</SectionTitle>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Lojistas" value={d.retailers} hint={`${d.retailers_active ?? 0} ativos`} href={`/admin/crm/empresas?tipo=retailer${demo ? "&demo=1" : ""}`} />
          <Stat label="Fornecedores" value={d.suppliers} href={`/admin/crm/empresas?tipo=supplier${demo ? "&demo=1" : ""}`} />
          <Stat label="Novos no período" value={d.companies_new_period} />
          <Stat label="Sem contato há 30+ dias" value={d.retailers_no_contact_30d} hint="Lojistas qualificados ou ativos" tone={(d.retailers_no_contact_30d ?? 0) > 0 ? "warn" : undefined} />
        </div>
      </section>

      <section className="space-y-3">
        <SectionTitle>Oferta, procura e oportunidades</SectionTitle>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Mercadorias disponíveis" value={d.offers_available} hint={brl(d.offers_value) ? `${brl(d.offers_value)} em estoque ofertado` : undefined} href="/admin/crm/mercadorias" />
          <Stat label="Mercadorias paradas" value={d.stagnant_count} hint={brl(d.stagnant_value) ?? undefined} href="/admin/crm/mercadorias?parada=1" tone={(d.stagnant_count ?? 0) > 0 ? "warn" : undefined} />
          <Stat label="Procuras em aberto" value={d.demands_open} hint={`${d.demands_unmatched ?? 0} sem nenhuma oferta compatível`} href="/admin/crm/procurados" />
          <Stat label="Oportunidades a validar" value={(d.matches_suggested ?? 0) + (d.matches_validating ?? 0)}
            hint={brl(d.matches_potential_value) ? `Potencial estimado ${brl(d.matches_potential_value)}` : undefined} href="/admin/crm/oportunidades" />
        </div>
      </section>

      <section className="space-y-3">
        <SectionTitle>Negócios</SectionTitle>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Negócios abertos" value={d.deals_open} hint={brl(d.pipeline_value) ? `${brl(d.pipeline_value)} no pipeline` : undefined} href="/admin/crm/pipeline" />
          <Stat label="Pipeline ponderado" value={brl(d.pipeline_weighted)} hint="Valor × probabilidade de cada negócio" />
          <Stat label="Ganhos no período" value={d.won_count_period} hint={brl(d.won_value_period) ?? undefined} tone="good" />
          <Stat label="Ciclo médio até ganhar" value={d.avg_cycle_days === null ? null : `${String(d.avg_cycle_days).replace(".", ",")} dias`} hint={`${d.lost_count_period ?? 0} perdidos no período`} />
        </div>
        <Card className="p-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {OPEN_STAGES.map((s) => {
              const st = d.pipeline_by_stage?.[s];
              return (
                <div key={s} className="rounded-lg bg-neutral-50 p-3">
                  <p className="text-xs text-neutral-500">{label(DEAL_STAGE, s)}</p>
                  <p className="mt-1 font-semibold tabular-nums text-navy-950">{st?.count ?? 0} <span className="text-xs font-normal text-neutral-500">{st?.value ? formatBRL(st.value) : ""}</span></p>
                </div>
              );
            })}
          </div>
        </Card>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <SectionTitle action={<Link href="/admin/crm/oportunidades" className="text-sm text-accent-700 hover:underline">Ver todas</Link>}>Melhores oportunidades agora</SectionTitle>
          <Card className="divide-y divide-neutral-100">
            {!matches?.length && <p className="p-4 text-sm text-neutral-500">Nenhuma oportunidade aguardando validação.</p>}
            {rows(matches).map((m: { id: string; score: number; estimated_value: number | null; is_demo: boolean;
              offer: { title: string; company: { legal_name: string; trade_name: string | null } };
              demand: { title: string; company: { legal_name: string; trade_name: string | null } } }) => (
              <Link key={m.id} href={`/admin/crm/oportunidades#m-${m.id}`} className="flex items-center gap-3 p-4 hover:bg-neutral-50">
                <Badge tone={scoreTone(m.score)}>{m.score}</Badge>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="truncate font-medium text-navy-950">{m.offer.title} → {companyName(m.demand.company)}</p>
                  <p className="truncate text-xs text-neutral-500">Oferta de {companyName(m.offer.company)} · procura “{m.demand.title}”</p>
                </div>
                <span className="text-sm tabular-nums text-neutral-700">{formatBRL(m.estimated_value)}</span>
              </Link>
            ))}
          </Card>
        </section>
        <section className="space-y-3">
          <SectionTitle action={<Link href="/admin/crm/tarefas" className="text-sm text-accent-700 hover:underline">Ver tarefas</Link>}>
            Tarefas atrasadas {d.tasks_overdue ? `(${d.tasks_overdue})` : ""}
          </SectionTitle>
          <Card className="divide-y divide-neutral-100">
            {!late?.length && <p className="p-4 text-sm text-neutral-500">Nenhuma tarefa atrasada. {d.tasks_open ? `${d.tasks_open} em aberto no prazo.` : ""}</p>}
            {rows(late).map((t: { id: string; title: string; due_date: string; assignee: { name: string } | null }) => (
              <div key={t.id} className="flex items-center justify-between gap-3 p-4 text-sm">
                <span className="min-w-0 truncate text-navy-950">{t.title}</span>
                <span className="shrink-0 text-xs text-amber-700">{t.assignee?.name ?? "Sem responsável"} · {formatDate(t.due_date)}</span>
              </div>
            ))}
          </Card>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/admin/crm/editar/empresa/novo" size="sm">Novo lojista ou fornecedor</ButtonLink>
            <ButtonLink href="/admin/crm/editar/mercadoria/novo" size="sm" variant="outline">Nova mercadoria</ButtonLink>
            <ButtonLink href="/admin/crm/editar/procurado/novo" size="sm" variant="outline">Novo procurado</ButtonLink>
          </div>
        </section>
      </div>
    </div>
  );
}
