import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BarList } from "@/components/charts/bar-list";
import { EvolutionChart } from "@/components/charts/evolution-chart";
import { Card, FloatingSquares, RollingNumber, StoreScene } from "@/components/ui";
import { ShelfScene } from "@/components/ui/shelf-scene";
import { requireStaff } from "@/lib/auth/session";
import { change } from "@/lib/crm/dashboard";
import { shortBRL } from "@/lib/orders";
import { todayBR } from "@/lib/proposals";
import { cellText, FINANCE_SHOW, salesSeries, STOCK_SHOW, type Fact } from "@/lib/reports/build";
import { allowedGroups, allowedReports, loadReport, readQuery } from "@/lib/reports/load";
import { NEXT_30, periodText, REPORT_PERIODS } from "@/lib/reports/period";
import { createClient } from "@/lib/supabase/server";
import { cn, formatBRL } from "@/lib/utils/format";
import { leadOptions } from "../aquisicao/options";
import { FilterSelect } from "../funil/filter-select";
import { Panel } from "../performance";
import { Actions, DateRange, Rows } from "./controls";
import { ReportDocument } from "./document";

export const metadata: Metadata = { title: "Relatórios" };
const PATH = "/admin/relatorios";
const MAX_ROWS = 1000;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff("reports.view");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? sp[k] : "");
  const q = readQuery(session, one);
  if (!q) redirect("/admin/sem-permissao");
  const supabase = await createClient(), choosing = one("periodo") === "datas";
  const [{ report, sales, finance, team }, options, company] = await Promise.all([
    loadReport(supabase, session, q, MAX_ROWS), q.id === "vendas" ? leadOptions({ owner: q.owner, segment: "" }) : null, supabase.from("settings").select("value").eq("key", "company").maybeSingle(),
  ]);
  if (company.error) throw new Error(company.error.message);
  const info = (company.data?.value ?? {}) as Record<string, string | undefined>;
  const reports = allowedReports(session), period = periodText(q.period), seller = options?.team.find((t) => t.id === q.owner)?.name;
  const periods = [...REPORT_PERIODS.slice(0, 2), ...(q.id === "financeiro" ? [NEXT_30] : []), ...REPORT_PERIODS.slice(2)];
  // Trocar de relatório mantém o período.
  const tab = (id: string) => `${PATH}?${new URLSearchParams({ tipo: id, ...(one("periodo") && { periodo: one("periodo") }), ...(choosing && { de: one("de"), ate: one("ate") }) })}`;
  const series = sales && q.group === "periodo" && report.rows.length > 0 ? salesSeries(sales, q.period.from, q.period.to, todayBR()) : null;
  const view = [q.id, q.period.from, q.period.to, q.group, q.owner, q.show].join();

  return (
    <>
      <div className="space-y-5 print:hidden">
        <section className="brand-surface relative overflow-hidden rounded-3xl p-6 text-white shadow-card sm:p-8">
          <FloatingSquares />
          <div className="stagger-list relative">
            <h1 className="text-3xl font-bold leading-tight sm:text-4xl">Relatórios</h1>
            <p className="mt-1.5 max-w-xl text-sm text-navy-100">Escolha o período, confira na tela e leve em planilha ou PDF.</p>
            <nav aria-label="Relatórios" className="mt-5 flex max-w-2xl rounded-2xl bg-white/10 p-1">
              {reports.map((r) => <Link key={r.id} href={tab(r.id)} scroll={false} aria-current={r.id === q.id ? "page" : undefined} className={cn("grid h-10 flex-auto place-items-center rounded-xl px-1.5 text-[0.8125rem] font-medium transition active:scale-95 sm:text-sm", r.id === q.id ? "bg-accent-500 text-navy-950" : "text-navy-100 hover:text-white")}>{r.label}</Link>)}
            </nav>
            <div className="mt-3 grid max-w-2xl grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="col-span-2 sm:col-span-1"><FilterSelect path={PATH} name="periodo" label="Período" value={choosing ? "datas" : q.period.id} options={periods} /></div>
              {q.id === "vendas" && <><FilterSelect path={PATH} name="por" label="Mostrar" value={q.group} options={allowedGroups(session).map(({ id, name }) => ({ id, name }))} /><FilterSelect path={PATH} name="vendedor" label="Vendedor" all="Todos" value={q.owner} options={options!.team} /></>}
              {q.id === "estoque" && <div className="col-span-2 sm:col-span-1"><FilterSelect path={PATH} name="mostrar" label="Produtos" all="Todos" value={q.show === "all" ? "" : q.show} options={[...STOCK_SHOW]} /></div>}
              {q.id === "financeiro" && <div className="col-span-2 sm:col-span-1"><FilterSelect path={PATH} name="mostrar" label="Parcelas" all="Todas" value={q.show === "all" ? "" : q.show} options={[...FINANCE_SHOW]} /></div>}
            </div>
            {choosing && <DateRange key={`${one("de")}${one("ate")}`} from={one("de") || q.period.from} to={one("ate") || q.period.to} error={q.period.error} />}
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0"><h2 className="text-xl font-semibold text-navy-950">{period}</h2><p className="text-sm text-neutral-600">{report.about}{seller && `, vendedor ${seller}`}</p></div>
          <div className="w-full sm:w-auto"><Actions disabled={!report.rows.length} /></div>
        </div>

        <div key={view} className="animate-enter space-y-5">
          <dl className="stagger-list grid grid-cols-2 gap-3 lg:grid-cols-4">{report.facts.map((f, i) => <FactCard key={f.label} fact={f} wide={report.facts.length === 3 && i === 2} />)}</dl>
          {!report.rows.length ? (
            <Card className="overflow-hidden px-6 pb-9 pt-7 text-center">
              {q.id === "estoque" ? <ShelfScene className="mx-auto w-52" /> : <StoreScene className="mx-auto w-52" />}
              <h3 className="mt-4 text-lg font-semibold text-navy-950">{EMPTY[q.id][0]}</h3>
              <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-600">{EMPTY[q.id][1]}</p>
            </Card>
          ) : (
            <>
              {series && series.length > 1 && <EvolutionChart label="Vendas no período" buckets={series} metrics={[
                { id: "value", label: "Faturamento", value: sales!.totals.value, change: change({ now: sales!.totals.value, before: sales!.totals.before }, shortBRL), points: series.map((x) => x.value), money: true },
                { id: "sales", label: "Vendas", value: sales!.totals.sales, change: change({ now: sales!.totals.sales, before: sales!.totals.sales_before }), points: series.map((x) => x.sales) },
              ]} />}
              {finance && finance.totals.amount > 0 && <Split parts={[{ name: "Recebido", value: finance.totals.paid, className: "bg-chart" }, { name: "A receber", value: finance.totals.open, className: "bg-navy-500" }, { name: "Atrasado", value: finance.totals.overdue, className: "bg-red-600" }]} total={finance.totals.amount} />}
              <Rows key={view} columns={report.columns} rows={report.rows} totals={report.totals} />
              {team && team.lost_reasons.length > 0 && <Panel title="Por que perdemos" note="Negociações encerradas no período"><BarList tone="neutral" empty="" bars={team.lost_reasons.map((r) => ({ key: r.name, name: r.name, value: r.count }))} /></Panel>}
            </>
          )}
          <ul className="space-y-1 px-1 text-xs leading-relaxed text-neutral-600">{report.notes.map((n) => <li key={n}>{n}</li>)}</ul>
        </div>
      </div>
      <ReportDocument report={report} period={period} filter={`${report.about}${seller ? `, vendedor ${seller}` : ""}`} company={info.legal_name || info.name || "LIBARA"} />
    </>
  );
}

const EMPTY = {
  vendas: ["Nenhuma venda no período", "A venda entra aqui quando o pedido é confirmado. Escolha outro período ou outro vendedor."], estoque: ["Nenhum produto nesta lista", "Escolha outra opção em Produtos ou outro período."],
  financeiro: ["Nenhuma parcela no período", "As parcelas nascem na confirmação do pedido e aparecem pela data de vencimento."], equipe: ["Nenhuma atividade no período", "Leads, contatos, propostas e vendas aparecem aqui, por pessoa."],
} as const;

function FactCard({ fact: f, wide }: { fact: Fact; wide: boolean }) {
  return (
    <Card className={cn("p-4 sm:p-5", wide && "col-span-2 lg:col-span-1")}>
      <dt className="text-sm text-neutral-600">{f.label}</dt>
      <dd className={cn("mt-1 text-2xl font-semibold tabular-nums tracking-tight", f.alert ? "text-red-700" : "text-navy-950")}>
        {f.value === null ? <span className="text-neutral-500">–</span> : f.kind === "percent" ? cellText(f.value, "percent") : <span title={f.kind === "money" ? formatBRL(f.value) : undefined}><RollingNumber value={f.value} format={f.kind === "money" ? shortBRL : undefined} /></span>}
      </dd>
      {f.note && <dd className="mt-0.5 text-xs leading-snug text-neutral-600">{f.note}</dd>}
    </Card>
  );
}

/** Uma barra só: quanto do período já entrou, quanto falta e quanto atrasou. */
function Split({ parts, total }: { parts: { name: string; value: number; className: string }[]; total: number }) {
  return (
    <Card className="p-5 sm:p-6">
      <h3 className="font-semibold text-navy-950">Como estão os recebimentos</h3>
      <div aria-hidden className="animate-grow-x mt-4 flex h-3 origin-left gap-0.5 overflow-hidden rounded-full bg-neutral-100">{parts.filter((p) => p.value > 0).map((p) => <span key={p.name} className={p.className} style={{ flexGrow: p.value, flexBasis: 0 }} />)}</div>
      <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">{parts.map((p) => <div key={p.name} className="min-w-0"><dt className="flex items-center gap-1.5 text-neutral-600"><span aria-hidden className={cn("h-2.5 w-2.5 shrink-0 rounded-[3px]", p.className)} />{p.name}</dt><dd className="mt-0.5 font-semibold tabular-nums text-navy-950">{shortBRL(p.value)}<span className="block text-xs font-normal text-neutral-600">{cellText(p.value / total, "percent")}</span></dd></div>)}</dl>
    </Card>
  );
}
