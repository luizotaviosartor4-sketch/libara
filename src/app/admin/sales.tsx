import { BarList } from "@/components/charts/bar-list";
import { EvolutionChart } from "@/components/charts/evolution-chart";
import { ButtonLink, Card, RollingNumber } from "@/components/ui";
import { TruckScene } from "@/components/ui/truck-scene";
import { bucketLabel, change, PERIODS, type SalesDashboard } from "@/lib/crm/dashboard";
import { shortBRL } from "@/lib/orders";
import { formatPercent, formatQty, grossMargin } from "@/lib/products";
import { createClient } from "@/lib/supabase/server";
import { formatBRL } from "@/lib/utils/format";
import { leadOptions } from "./aquisicao/options";
import { FilterSelect } from "./funil/filter-select";
import { Panel } from "./performance";

/** Filtros do Dashboard: valem para tudo o que está abaixo deles. */
export async function DashboardFilters({ period, owner, segment }: { period: string; owner: string; segment: string }) {
  const options = await leadOptions({ owner, segment });
  return (
    <div className="grid grid-cols-2 gap-3 pt-2 lg:max-w-3xl lg:grid-cols-3">
      <div className="col-span-2 lg:col-span-1"><FilterSelect light path="/admin" name="periodo" label="Período" value={period} options={[...PERIODS]} /></div>
      <FilterSelect light path="/admin" name="segmento" label="Segmento" all="Todos" value={segment} options={options.segments} />
      <FilterSelect light path="/admin" name="responsavel" label="Responsável" all="Todos" value={owner} options={options.team} />
    </div>
  );
}

/** Vendas confirmadas no período: faturamento, ticket médio, produtos, clientes e equipe. */
export async function Sales({ period, owner, segment, canSell }: { period: string; owner: string; segment: string; canSell: boolean }) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("dashboard_sales", { p_period: period, ...(owner && { p_owner: owner }), ...(segment && { p_segment: segment }) });
  if (error) throw new Error(error.message);
  const d = data as unknown as SalesDashboard;
  const buckets = d.series.map((x, i) => ({ label: bucketLabel(x.start, d.unit), long: bucketLabel(x.start, d.unit, true) + (i === d.series.length - 1 ? (d.unit === "day" ? " (hoje)" : " (até hoje)") : "") }));
  const ticket = d.sales.now ? d.revenue.now / d.sales.now : null;
  const facts: { label: string; value: number; format?: (n: number) => string; note?: string }[] = [
    ...(ticket === null ? [] : [{ label: "Ticket médio", value: Math.round(ticket * 100) / 100, format: shortBRL }]),
    { label: d.customers === 1 ? "Cliente que comprou" : "Clientes que compraram", value: d.customers },
    ...(d.profit === null ? [] : [{ label: "Lucro bruto", value: d.profit, format: shortBRL, note: `Margem de ${formatPercent(grossMargin(d.items_total, d.items_total - d.profit) ?? 0)}, sem despesas e impostos` }]),
  ];
  return (
    <section aria-labelledby="vendas" className="space-y-4">
      <h2 id="vendas" className="pt-2 text-xl font-semibold text-navy-950">Vendas</h2>
      {!d.sales.now && !d.sales.before ? (
        <Card className="flex flex-col items-center gap-x-8 gap-y-3 overflow-hidden px-6 py-7 text-center sm:flex-row sm:text-left">
          <TruckScene className="w-44 shrink-0" />
          <div><h3 className="font-semibold text-navy-950">Nenhuma venda no período</h3><p className="mt-1 max-w-sm text-sm leading-relaxed text-neutral-600">O faturamento aparece aqui assim que você confirmar um pedido.</p>{canSell && <ButtonLink href="/admin/pedidos" variant="outline" size="sm" className="mt-4">Ver pedidos</ButtonLink>}</div>
        </Card>
      ) : (
        // A chave refaz as animações quando o filtro muda.
        <div key={`${period}-${owner}-${segment}`} className="space-y-4">
          <EvolutionChart label="Vendas no período" buckets={buckets} metrics={[
            { id: "revenue", label: "Faturamento", value: d.revenue.now, change: change(d.revenue, shortBRL), points: d.series.map((x) => x.revenue), before: d.series.map((x) => x.revenue_before), money: true },
            { id: "sales", label: "Vendas", value: d.sales.now, change: change(d.sales), points: d.series.map((x) => x.sales), before: d.series.map((x) => x.sales_before) },
          ]} />
          {d.sales.now > 0 && <>
            <div className="stagger-list grid grid-cols-2 gap-3 lg:grid-cols-3">
              {facts.map((f, i) => (
                <Card key={f.label} className={i === 2 ? "col-span-2 p-4 sm:p-5 lg:col-span-1" : "p-4 sm:p-5"}>
                  <p className="text-sm text-neutral-600">{f.label}</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-navy-950"><RollingNumber value={f.value} format={f.format} /></p>
                  {f.note && <p className="mt-0.5 text-xs text-neutral-600">{f.note}</p>}
                </Card>
              ))}
            </div>
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
              <Panel title="Produtos que mais venderam" note="Os 6 maiores, em valor">
                <BarList empty="" total={d.items_total} bars={d.products.map((p) => ({ key: p.id, name: p.name, value: p.value, text: formatBRL(p.value), note: formatQty(p.quantity, p.unit ?? "un"), href: `/admin/produtos/${p.id}` }))} />
              </Panel>
              <div className="min-w-0 space-y-4">
                <Panel title="Clientes que mais compraram" note="Os 6 maiores, em valor">
                  <BarList empty="" total={d.revenue.now} bars={d.top_customers.map((c) => ({ key: c.id, name: c.name, value: c.value, text: formatBRL(c.value), note: `${c.sales} ${c.sales === 1 ? "compra" : "compras"}`, href: `/admin/clientes/${c.id}` }))} />
                </Panel>
                {d.people.length > 1 && (
                  <Panel title="Vendas por pessoa" note="No período escolhido">
                    <BarList empty="" bars={d.people.map((p) => ({ key: p.id ?? "sem", name: p.name, value: p.value, text: formatBRL(p.value), note: `${p.sales} ${p.sales === 1 ? "venda" : "vendas"}` }))} />
                  </Panel>
                )}
              </div>
            </div>
          </>}
        </div>
      )}
    </section>
  );
}
