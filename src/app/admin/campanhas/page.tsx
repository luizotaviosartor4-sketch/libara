import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Badge, ButtonLink, Card, HeroArt, StoreScene } from "@/components/ui";
import { SideIcon } from "@/components/ui/side";
import { AUDIENCES, CAMPAIGN_CHANNELS, campaignKpis, campaignLink, campaignTotals, type Audience, type CampaignChannel, type CampaignReport, type CampaignRow } from "@/lib/acquisition";
import { can, requireStaff } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { addMonths } from "@/lib/intel";
import { KPI_PERIODS, kpiPeriod } from "@/lib/kpis";
import { shortBRL } from "@/lib/orders";
import { todayBR } from "@/lib/proposals";
import { createClient } from "@/lib/supabase/server";
import { cn, formatBRL } from "@/lib/utils/format";
import { FilterSelect } from "../funil/filter-select";
import { Grid, Kpi } from "../kpis/parts";
import { SpendCard } from "../kpis/spend";
import { CampaignActions, CampaignButton, CaptureSettings } from "./controls";

export const metadata: Metadata = { title: "Campanhas" };
const PATH = "/admin/campanhas";
const pct = (n: number) => `${Math.round(n).toLocaleString("pt-BR")}%`;
const times = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}x`;
const day = (d: string) => d.split("-").reverse().join("/");

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff("crm.manage_goals");
  if (!can(session, "reports.view") || !can(session, "crm.read")) redirect("/admin/sem-permissao");
  const sp = await searchParams, today = todayBR(), period = kpiPeriod(sp.periodo, today), audience: Audience = sp.publico === "fornecedores" ? "supplier" : "buyer", buyer = audience === "buyer";
  const supabase = await createClient();
  const [result, spend, settings] = await Promise.all([
    supabase.rpc("campaign_report", { p_from: period.from, p_to: period.to }),
    supabase.from("marketing_spend").select("id, month, source, amount, note").gte("month", period.from).lte("month", period.to).order("month", { ascending: false }).order("created_at", { ascending: false }),
    supabase.rpc("public_setting", { p_key: "capture" }),
  ]);
  const failed = result.error ?? spend.error ?? settings.error;
  if (failed) throw new Error(failed.message);
  const r = result.data as unknown as CampaignReport, open = (settings.data ?? {}) as Record<Audience, boolean | undefined>;
  const rows = r.campaigns.filter((c) => c.audience === audience).sort((a, b) => Number(b.active) - Number(a.active) || b.leads - a.leads || a.name.localeCompare(b.name, "pt-BR"));
  const total = campaignTotals(rows), k = total && campaignKpis(total), none = r.none[audience], names = rows.map((c) => c.name);
  const href = (a: Audience) => `${PATH}?${new URLSearchParams({ ...(a === "supplier" && { publico: "fornecedores" }), ...(period.id !== "3m" && { periodo: period.id }) })}`;
  const noSpend = "Anote o gasto para calcular", won = buyer ? "Compraram" : "Viraram fornecedores";
  const months = Array.from({ length: 12 }, (_, i) => addMonths(`${today.slice(0, 7)}-01`, -i).slice(0, 7));
  return (
    <div className="space-y-5">
      <section className="hero">
        <HeroArt />
        <div className="stagger-list relative">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div><h1 className="text-3xl font-bold leading-tight sm:text-4xl">Campanhas</h1><p className="mt-1.5 max-w-xl text-sm text-navy-100">De onde vêm os contatos, quanto custam e quanto voltou em vendas.</p></div>
            <CampaignButton audience={audience} />
          </div>
          <nav aria-label="Público" className="mt-5 grid max-w-md grid-cols-2 rounded-2xl bg-white/10 p-1">
            {(["buyer", "supplier"] as const).map((a) => <Link key={a} href={href(a)} scroll={false} aria-current={a === audience ? "page" : undefined} className={cn("flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-medium transition active:scale-95", a === audience ? "bg-white text-navy-950" : "text-white hover:bg-white/10")}><SideIcon side={a} />{AUDIENCES[a].label}</Link>)}
          </nav>
          <div className="mt-3 max-w-md"><FilterSelect path={PATH} name="periodo" label="Período" value={period.id} options={KPI_PERIODS.map(({ id, name }) => ({ id, name }))} /></div>
        </div>
      </section>

      <div key={`${audience}-${period.id}`} className="animate-enter space-y-5">
        {!total || !k ? (
          <Card className="overflow-hidden px-6 pb-9 pt-7 text-center">
            <StoreScene className="mx-auto w-52" />
            <h2 className="mt-4 text-lg font-semibold text-navy-950">Nenhuma campanha para {AUDIENCES[audience].label.toLowerCase()}</h2>
            <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-600">Crie uma campanha para ganhar um link próprio e medir o resultado. Leads que já têm o nome dela como origem entram na conta.</p>
          </Card>
        ) : (
          <>
            <Grid>
              <Kpi label="Leads" value={total.leads} note={`${total.captures.toLocaleString("pt-BR")} ${total.captures === 1 ? "formulário enviado" : "formulários enviados"}`} />
              <Kpi label="Qualificados" value={total.qualified} note={k.qualifiedPct === null ? "Nenhum lead no período" : `${pct(k.qualifiedPct)} dos leads`} />
              <Kpi label="Custo por lead" value={k.cpl} format={formatBRL} note={total.spend === null ? noSpend : k.cpl === null ? "Nenhum lead no período" : `Gasto: ${formatBRL(total.spend)}`} />
              <Kpi label="Custo por qualificado" value={k.cpql} format={formatBRL} note={total.spend === null ? noSpend : k.cpql === null ? "Nenhum qualificado ainda" : "Só os qualificados"} />
              <Kpi label="Contatados" value={k.contactedPct} format={pct} note={`${total.contacted.toLocaleString("pt-BR")} de ${total.leads.toLocaleString("pt-BR")}. ${total.meetings.toLocaleString("pt-BR")} ${total.meetings === 1 ? "reunião" : "reuniões"}`} />
              <Kpi label={won} value={total.won} note={`${total.proposals.toLocaleString("pt-BR")} ${total.proposals === 1 ? "recebeu proposta" : "receberam proposta"}`} />
              {buyer && <Kpi label="Vendas" value={total.revenue} format={shortBRL} note={`Até ${r.window_days} dias depois da chegada`} />}
              {buyer && <Kpi label="Retorno" value={k.returned} format={times} note={total.spend === null ? noSpend : "Vendido para cada real gasto"} />}
            </Grid>
            <ul className="stagger-list grid items-start gap-4 lg:grid-cols-2">{rows.map((c) => <li key={c.id}><CampaignCard c={c} won={won} /></li>)}</ul>
          </>
        )}
        <Card className="p-5 text-sm sm:p-6">
          <h2 className="font-semibold text-navy-950">Sem campanha</h2>
          <p className="mt-1 text-neutral-700">{none.leads ? `${none.leads.toLocaleString("pt-BR")} ${none.leads === 1 ? "lead chegou" : "leads chegaram"} no período sem ligação com uma campanha, ${none.qualified.toLocaleString("pt-BR")} ${none.qualified === 1 ? "qualificado" : "qualificados"}. Para ligar, use o nome da campanha como origem do lead.` : "Todo lead do período está ligado a uma campanha, ou nenhum chegou."}</p>
        </Card>
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <SpendCard list={spend.data!} months={months} sources={names} canEdit about="Anúncios, listas e ações. Use o nome da campanha como origem." />
          <CaptureSettings model={r.model} days={r.window_days} supplier={open.supplier === true} buyer={open.buyer === true} canEdit={can(session, "settings.write")} />
        </div>
        <Card className="p-5 text-sm sm:p-6">
          <div className="flex items-center justify-between gap-3"><h2 className="font-semibold text-navy-950">Anúncios automáticos</h2><Badge>Não conectado</Badge></div>
          <p className="mt-1 text-neutral-700">O sistema não cria anúncio nem gasta dinheiro. Você anuncia na plataforma, usa o link da campanha e anota o gasto aqui.</p>
          <ButtonLink href={AUDIENCES[audience].path} variant="outline" size="sm" className="mt-3">Ver a página que a pessoa abre</ButtonLink>
        </Card>
      </div>
    </div>
  );
}

function CampaignCard({ c, won }: { c: CampaignRow; won: string }) {
  const k = campaignKpis(c), buyer = c.audience === "buyer", n = (v: number) => v.toLocaleString("pt-BR"), money = (v: number | null) => (v === null ? "—" : formatBRL(v));
  const facts: [string, string][] = [
    ["Leads", n(c.leads)], ["Qualificados", k.qualifiedPct === null ? n(c.qualified) : `${n(c.qualified)} (${pct(k.qualifiedPct)})`], ["Contatados", k.contactedPct === null ? n(c.contacted) : `${n(c.contacted)} (${pct(k.contactedPct)})`],
    ["Reuniões", n(c.meetings)], ["Oportunidades", n(c.opportunities)], ["Propostas", n(c.proposals)], [won, n(c.won)], ["Gasto", money(c.spend)], ["Custo por lead", money(k.cpl)], ["Por qualificado", money(k.cpql)],
    ...(buyer ? [["Vendas", money(c.revenue)], ["Retorno", k.returned === null ? "—" : times(k.returned)]] as [string, string][] : []),
  ];
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><h2 className="break-words font-semibold text-navy-950">{c.name}</h2><p className="text-sm text-neutral-600">{[CAMPAIGN_CHANNELS[c.channel as CampaignChannel], c.starts_on && `desde ${day(c.starts_on)}`, c.ends_on && `até ${day(c.ends_on)}`].filter(Boolean).join(" · ")}</p></div>
        <Badge tone={c.active ? "green" : "neutral"}>{c.active ? "Ativa" : "Encerrada"}</Badge>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">{facts.map(([l, v]) => <div key={l} className="min-w-0"><dt className="text-xs text-neutral-600">{l}</dt><dd className="break-words font-semibold tabular-nums text-navy-950">{v}</dd></div>)}</dl>
      {c.notes && <p className="mt-3 break-words text-sm text-neutral-700">{c.notes}</p>}
      <CampaignActions campaign={c} link={campaignLink(env.siteUrl, c)} />
    </Card>
  );
}
