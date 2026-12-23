import { CircleCheck, MessageCircle, Percent, Target, type LucideIcon } from "lucide-react";
import { BarList } from "@/components/charts/bar-list";
import { ColumnChart } from "@/components/charts/column-chart";
import { ButtonLink, Card, RollingNumber, StoreScene } from "@/components/ui";
import { bucketLabel, delta, PERIODS, winRate, type Dashboard } from "@/lib/crm/dashboard";
import { createClient } from "@/lib/supabase/server";
import { cn, formatBRL } from "@/lib/utils/format";
import { leadOptions } from "./aquisicao/options";
import { FilterSelect } from "./funil/filter-select";

/** Desempenho comercial do período. Os filtros valem para tudo o que está abaixo deles. */
export async function Performance({ period, owner, segment, canWrite }: { period: string; owner: string; segment: string; canWrite: boolean }) {
  const supabase = await createClient();
  const [{ data, error }, options] = await Promise.all([
    supabase.rpc("dashboard_commercial", { p_period: period, ...(owner && { p_owner: owner }), ...(segment && { p_segment: segment }) }),
    leadOptions({ owner, segment }),
  ]);
  if (error) throw new Error(error.message);
  const d = data as unknown as Dashboard;
  const rate = winRate(d.won.now, d.lost.now);
  const empty = !d.leads.now && !d.contacts.now && !d.won.now && !d.lost.now && !d.stages.some((s) => s.count);
  const series = (key: "leads" | "contacts") => d.series.map((x) => ({ label: bucketLabel(x.start, d.unit), long: bucketLabel(x.start, d.unit, true), value: x[key] }));
  const funnel = (stage?: string) => `/admin/funil?${new URLSearchParams({ ...(owner && { responsavel: owner }), ...(segment && { segmento: segment }) })}${stage ? `#etapa-${stage}` : ""}`;

  return (
    <section aria-labelledby="desempenho" className="space-y-4">
      <h2 id="desempenho" className="pt-2 text-xl font-semibold text-navy-950">Desempenho comercial</h2>
      <div className="grid grid-cols-2 gap-3 lg:max-w-3xl lg:grid-cols-3">
        <div className="col-span-2 lg:col-span-1"><FilterSelect light path="/admin" name="periodo" label="Período" value={period} options={[...PERIODS]} /></div>
        <FilterSelect light path="/admin" name="segmento" label="Segmento" all="Todos" value={segment} options={options.segments} />
        <FilterSelect light path="/admin" name="responsavel" label="Responsável" all="Todos" value={owner} options={options.team} />
      </div>

      {empty ? (
        <Card className="overflow-hidden px-6 pb-9 pt-7 text-center">
          <StoreScene className="mx-auto w-52" />
          <h3 className="mt-4 text-lg font-semibold text-navy-950">{owner || segment ? "Nada com esses filtros" : "Os gráficos nascem do seu primeiro lead"}</h3>
          <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-600">
            {owner || segment ? "Mude o responsável, o segmento ou o período." : "Cadastre uma loja ou traga sua lista de uma planilha. Tudo aqui é calculado com os seus dados."}
          </p>
          {owner || segment ? <ButtonLink href="/admin" variant="outline" className="mt-5">Limpar filtros</ButtonLink> : canWrite && (
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <ButtonLink href="/admin/aquisicao/novo">Cadastrar lead</ButtonLink>
              <ButtonLink href="/admin/aquisicao/importar" variant="outline">Importar planilha</ButtonLink>
            </div>
          )}
        </Card>
      ) : (
        // A chave refaz as animações quando o filtro muda.
        <div key={`${period}-${owner}-${segment}`} className="space-y-4">
          <div className="stagger-list grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <Metric icon={Target} label="Leads novos" value={d.leads.now} note={delta(d.leads)} />
            <Metric icon={MessageCircle} label="Contatos feitos" value={d.contacts.now} note={delta(d.contacts)} />
            <Metric icon={CircleCheck} label="Vendas fechadas" value={d.won.now} highlight={d.won.now > 0} note={d.won.value > 0 ? `${formatBRL(d.won.value)} por mês em potencial` : delta(d.won)} />
            <Metric icon={Percent} label="Aproveitamento" value={rate} suffix="%" note={rate === null ? "Nenhuma negociação encerrada" : `${d.won.now} de ${d.won.now + d.lost.now} encerradas viraram venda`} />
          </div>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Panel title="Leads novos"><ColumnChart name="Leads novos" points={series("leads")} /></Panel>
            <Panel title="Contatos feitos"><ColumnChart name="Contatos feitos" points={series("contacts")} /></Panel>
            <Panel title="Funil agora" note="Lojas em aberto em cada etapa">
              <BarList empty="Nenhuma loja em aberto." bars={d.stages.map((s) => ({ key: s.id, name: s.name, value: s.count, href: funnel(s.id) }))} />
            </Panel>
            <Panel title="Leads em aberto por segmento" note="Situação de agora">
              <BarList empty="Nenhum lead em aberto." bars={topBars(d.segments.map((s) => ({
                key: s.id ?? "sem", name: s.name ?? "Sem segmento", value: s.count,
                href: s.id ? `/admin/aquisicao?${new URLSearchParams({ segmento: s.id, ...(owner && { responsavel: owner }) })}` : undefined,
              })))} />
            </Panel>
            <Panel title="Resultado por pessoa" note="No período escolhido">
              {d.people.length ? (
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-neutral-600">{["Pessoa", "Leads", "Contatos", "Vendas"].map((h, i) => <th key={h} scope="col" className={cn("pb-2 font-normal", i > 0 && "pl-3 text-right")}>{h}</th>)}</tr></thead>
                  <tbody>
                    {d.people.map((p) => (
                      <tr key={p.id} className="border-t border-neutral-100">
                        <th scope="row" className="break-words py-2.5 text-left font-medium text-neutral-900">{p.name}</th>
                        {[p.leads, p.contacts, p.won].map((n, i) => <td key={i} className="py-2.5 pl-3 text-right tabular-nums text-neutral-900">{n.toLocaleString("pt-BR")}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <p className="py-6 text-center text-sm text-neutral-600">Ninguém registrou atividade no período.</p>}
            </Panel>
            <Panel title="Por que perdemos" note="Motivos das perdas no período">
              <BarList empty="Nenhuma perda no período." bars={d.lost_reasons.map((r) => ({ key: r.name, name: r.name, value: r.count }))} />
            </Panel>
          </div>
        </div>
      )}
    </section>
  );
}

/** Até 7 barras; o restante vira "Outros". */
function topBars<T extends { key: string; name: string; value: number; href?: string }>(bars: T[]) {
  if (bars.length <= 7) return bars;
  return [...bars.slice(0, 6), { key: "outros", name: `Outros ${bars.length - 6} segmentos`, value: bars.slice(6).reduce((n, b) => n + b.value, 0) }];
}

function Panel({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <Card className="min-w-0 p-5">
      <h3 className="font-semibold text-navy-950">{title}</h3>
      {note && <p className="text-sm text-neutral-600">{note}</p>}
      <div className="mt-3">{children}</div>
    </Card>
  );
}

function Metric({ icon: Icon, label, value, suffix, note, highlight }: { icon: LucideIcon; label: string; value: number | null; suffix?: string; note: string; highlight?: boolean }) {
  return (
    <Card className="p-4 sm:p-5">
      <span aria-hidden className={cn("grid h-9 w-9 place-items-center rounded-xl", highlight ? "bg-accent-500 text-navy-950" : "bg-neutral-100 text-neutral-700")}><Icon className="h-[1.125rem] w-[1.125rem]" /></span>
      <p className="mt-4 text-3xl font-semibold tracking-tight text-navy-950">{value === null ? "—" : <><RollingNumber value={value} />{suffix}</>}</p>
      <p className="mt-0.5 text-sm font-medium text-neutral-800">{label}</p>
      <p className="mt-1 text-xs leading-relaxed text-neutral-600">{note}</p>
    </Card>
  );
}
