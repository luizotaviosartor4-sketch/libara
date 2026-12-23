import { BarList } from "@/components/charts/bar-list";
import { EvolutionChart, type Metric } from "@/components/charts/evolution-chart";
import { ButtonLink, Card, RollingNumber, StoreScene } from "@/components/ui";
import { bucketLabel, change, PERIODS, winRate, type Dashboard } from "@/lib/crm/dashboard";
import { createClient } from "@/lib/supabase/server";
import { cn, formatBRL } from "@/lib/utils/format";
import { leadOptions } from "./aquisicao/options";
import { initials } from "./clientes/parts";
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
  const empty = !d.leads.now && !d.contacts.now && !d.won.now && !d.lost.now && !d.stages.some((s) => s.count);
  const buckets = d.series.map((x, i) => ({
    label: bucketLabel(x.start, d.unit),
    // A semana e o mês atuais ainda não terminaram.
    long: bucketLabel(x.start, d.unit, true) + (i === d.series.length - 1 ? (d.unit === "day" ? " (hoje)" : " (até hoje)") : ""),
  }));
  const metric = (id: "leads" | "contacts" | "won", label: string): Metric | null => {
    if (d.series[0]?.[id] === undefined) return null;
    const before = d.series.map((x) => x[`${id}_before`]);
    return { id, label, value: d[id].now, change: change(d[id]), points: d.series.map((x) => x[id] ?? 0), ...(before.every((v) => v !== undefined) && { before }) };
  };
  const metrics = [metric("leads", "Leads novos"), metric("contacts", "Contatos feitos"), metric("won", "Vendas fechadas")].filter((m) => m !== null);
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
          <EvolutionChart metrics={metrics} buckets={buckets} />
          {/* Duas colunas independentes: um cartão alto não abre buraco no outro lado. */}
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
            <div className="min-w-0 space-y-4">
              <Panel title="Funil agora" note="Lojas em aberto em cada etapa">
                <BarList empty="Nenhuma loja em aberto." bars={d.stages.map((s) => ({ key: s.id, name: s.name, value: s.count, href: funnel(s.id) }))} />
              </Panel>
              <Panel title="Resultado por pessoa" note="No período escolhido">
                {d.people.length ? (
                  <table className="mt-1 w-full text-sm">
                    <thead><tr className="text-xs text-neutral-600">{["Pessoa", "Leads", "Contatos", "Vendas"].map((h, i) => <th key={h} scope="col" className={cn("pb-2 font-normal", i ? "pl-3 text-right" : "text-left")}>{h}</th>)}</tr></thead>
                    <tbody>
                      {d.people.map((p) => (
                        <tr key={p.id} className="border-t border-neutral-100">
                          <th scope="row" className="py-3 text-left font-medium text-neutral-900">
                            <span className="flex min-w-0 items-center gap-3">
                              <span aria-hidden className="hidden h-8 w-8 shrink-0 place-items-center rounded-lg bg-navy-950 text-xs font-semibold text-white min-[360px]:grid">{initials(p.name)}</span>
                              <span className="min-w-0 break-words">{p.name}</span>
                            </span>
                          </th>
                          {[p.leads, p.contacts, p.won].map((n, i) => <td key={i} className={cn("py-3 pl-3 text-right tabular-nums", n ? "text-neutral-900" : "text-neutral-500")}>{n.toLocaleString("pt-BR")}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : <p className="py-8 text-center text-sm text-neutral-600">Ninguém registrou atividade no período.</p>}
              </Panel>
            </div>
            <div className="min-w-0 space-y-4">
              <Panel title="Leads em aberto por segmento" note="Situação de agora">
                <BarList empty="Nenhum lead em aberto." bars={topBars(d.segments.map((s) => ({
                  key: s.id ?? "sem", name: s.name ?? "Sem segmento", value: s.count,
                  href: s.id ? `/admin/aquisicao?${new URLSearchParams({ segmento: s.id, ...(owner && { responsavel: owner }) })}` : undefined,
                })))} />
              </Panel>
              <Panel title="Resultado das negociações" note="Encerradas no período escolhido">
                <Outcome won={d.won.now} lost={d.lost.now} value={d.won.value} />
                {d.lost.now > 0 && (
                  <div className="mt-6 border-t border-neutral-100 pt-5">
                    <h4 className="text-sm font-medium text-neutral-900">Por que perdemos</h4>
                    <div className="mt-1"><BarList tone="neutral" empty="" bars={d.lost_reasons.map((r) => ({ key: r.name, name: r.name, value: r.count }))} /></div>
                  </div>
                )}
              </Panel>
            </div>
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
    <Card className="min-w-0 p-5 sm:p-6">
      <h3 className="font-semibold text-navy-950">{title}</h3>
      {note && <p className="text-sm text-neutral-600">{note}</p>}
      <div className="mt-3">{children}</div>
    </Card>
  );
}

/** Aproveitamento: vendidas entre as encerradas, com a divisão em uma barra só. */
function Outcome({ won, lost, value }: { won: number; lost: number; value: number }) {
  const rate = winRate(won, lost);
  if (rate === null) return <p className="py-8 text-center text-sm text-neutral-600">Nenhuma negociação encerrada no período.</p>;
  const parts = [{ name: "Vendidas", count: won, className: "bg-chart" }, { name: "Perdidas", count: lost, className: "bg-navy-500" }];
  return (
    <div>
      <p className="flex flex-wrap items-baseline gap-x-3"><span className="text-5xl font-semibold tracking-tight text-navy-950"><RollingNumber value={rate} />%</span><span className="text-sm text-neutral-600">viraram venda</span></p>
      <div aria-hidden className="animate-grow-x mt-5 flex h-2 origin-left gap-0.5 overflow-hidden rounded-full">
        {parts.filter((p) => p.count).map((p) => <span key={p.name} className={p.className} style={{ flexGrow: p.count, flexBasis: 0 }} />)}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
        {parts.map((p) => (
          <div key={p.name}><dt className="flex items-center gap-2 text-neutral-600"><span aria-hidden className={cn("h-2.5 w-2.5 rounded-[3px]", p.className)} />{p.name}</dt><dd className="mt-0.5 text-lg font-semibold tabular-nums text-navy-950">{p.count.toLocaleString("pt-BR")}</dd></div>
        ))}
      </dl>
      {value > 0 && <p className="mt-3 text-sm text-neutral-600">As vendidas somam {formatBRL(value)} por mês em potencial.</p>}
    </div>
  );
}
