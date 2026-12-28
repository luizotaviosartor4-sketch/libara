import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BarList } from "@/components/charts/bar-list";
import { ButtonLink, Card, HeroArt, StoreScene } from "@/components/ui";
import { ShelfScene } from "@/components/ui/shelf-scene";
import { can, requireStaff } from "@/lib/auth/session";
import { LEAD_SOURCES } from "@/lib/crm/leads";
import { addMonths, daysText } from "@/lib/intel";
import { actionPlan, hoursText, KPI_PERIODS, kpiPeriod, leadChecks, margin, productChecks, ratio, sellThrough, syncStatus, type LeadKpis, type ProductKpis } from "@/lib/kpis";
import { shortBRL } from "@/lib/orders";
import { formatQty } from "@/lib/products";
import { todayBR } from "@/lib/proposals";
import { createClient } from "@/lib/supabase/server";
import { cn, formatBRL } from "@/lib/utils/format";
import { FilterSelect } from "../funil/filter-select";
import { Panel } from "../performance";
import { Audit, CLASS_TEXT, ClassBadge, Grid, Kpi, Plan, StatusCard } from "./parts";
import { SpendCard, type Spend } from "./spend";

export const metadata: Metadata = { title: "KPIs e auditoria" };
const PATH = "/admin/kpis";
const pct = (n: number) => `${(Math.round(n * 10) / 10).toLocaleString("pt-BR")}%`;
const share = (part: number, whole: number) => { const r = ratio(part, whole); return r === null ? null : Math.round(r * 100); };
const count = (n: number, one: string, many: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? one : many}`;

export default async function KpisPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff("reports.view");
  if (!can(session, "orders.read")) redirect("/admin/sem-permissao");
  const sp = await searchParams, today = todayBR(), period = kpiPeriod(sp.periodo, today), seesLeads = can(session, "crm.read") && can(session, "customers.read");
  const tabs = [{ id: "resumo", label: "Resumo" }, ...(seesLeads ? [{ id: "lojistas", label: "Lojistas" }] : []), { id: "produtos", label: "Produtos" }];
  const tab = tabs.find((t) => t.id === sp.aba)?.id ?? "resumo", range = { p_from: period.from, p_to: period.to };
  const supabase = await createClient();
  const [leads, products, spend] = await Promise.all([
    seesLeads ? supabase.rpc("kpi_leads", range) : null, supabase.rpc("kpi_products", range),
    tab === "lojistas" ? supabase.from("marketing_spend").select("id, month, source, amount, note").gte("month", period.from).lte("month", period.to).order("month", { ascending: false }).order("created_at", { ascending: false }) : null,
  ]);
  const failed = leads?.error ?? products.error ?? spend?.error;
  if (failed) throw new Error(failed.message);
  const l = (leads?.data ?? null) as unknown as LeadKpis | null, p = products.data as unknown as ProductKpis;
  const proposals = can(session, "sales.write");
  const checks = { lojistas: l ? leadChecks(l) : [], produtos: productChecks(p, proposals) };
  const steps = actionPlan(l, p, {
    leads: seesLeads, writesLeads: can(session, "crm.write"), customers: can(session, "customers.read"), products: can(session, "products.read"), stock: can(session, "inventory.read"),
    lots: can(session, "lots.read"), writesLots: can(session, "lots.write"), proposals, spend: can(session, "crm.manage_goals"), settings: can(session, "settings.write"),
  });
  const href = (id: string) => `${PATH}?${new URLSearchParams({ ...(id !== "resumo" && { aba: id }), ...(period.id !== "3m" && { periodo: period.id }) })}`;
  const at = new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="space-y-5">
      <section className="hero">
        <HeroArt />
        <div className="stagger-list relative">
          <h1 className="text-3xl font-bold leading-tight sm:text-4xl">KPIs e auditoria</h1>
          <p className="mt-1.5 max-w-xl text-sm text-navy-100">Quem compra, o que gira e onde os dados não batem.</p>
          <nav aria-label="KPIs" className="mt-5 grid max-w-md rounded-2xl bg-white/10 p-1" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
            {tabs.map((t) => <Link key={t.id} href={href(t.id)} scroll={false} aria-current={t.id === tab ? "page" : undefined} className={cn("grid h-10 place-items-center rounded-xl text-sm font-medium transition active:scale-95", t.id === tab ? "bg-accent-500 text-navy-950" : "text-navy-100 hover:text-white")}>{t.label}</Link>)}
          </nav>
          <div className="mt-3 max-w-md"><FilterSelect path={PATH} name="periodo" label="Período" value={period.id} options={KPI_PERIODS.map(({ id, name }) => ({ id, name }))} /></div>
        </div>
      </section>
      <div key={`${tab}-${period.id}`} className="animate-enter space-y-5">
        {tab === "resumo" && <>
          <StatusCard status={syncStatus([...checks.lojistas, ...checks.produtos])} at={at} />
          <div className="grid items-start gap-5 lg:grid-cols-2">
            <Plan steps={steps} />
            <div className="min-w-0 space-y-5">
              {l && <Brief title="Lojistas" href={href("lojistas")} lines={leadLines(l)} />}
              <Brief title="Produtos" href={href("produtos")} lines={productLines(p)} />
            </div>
          </div>
          {l && <Cross p={p} l={l} seesProducts={can(session, "products.read")} />}
        </>}
        {tab === "lojistas" && l && <Leads l={l} spend={(spend?.data ?? []) as Spend[]} checks={checks.lojistas} today={today} canEdit={can(session, "crm.manage_goals")} />}
        {tab === "produtos" && <Products p={p} checks={checks.produtos} period={period.name} seesProducts={can(session, "products.read")} settings={can(session, "settings.write")} />}
      </div>
    </div>
  );
}

function leadLines(l: LeadKpis): string[] {
  const q = share(l.qualified, l.total), again = share(l.repeat, l.buyers);
  return [
    l.total ? `${count(l.total, "lead novo", "leads novos")}, ${count(l.qualified, "qualificado", "qualificados")} (${q}%).` : "Nenhum lead novo no período.",
    l.contacted ? `Primeiro contato em ${hoursText(l.contact_avg!)}, na média de ${count(l.contacted, "lead atendido", "leads atendidos")}.` : l.total ? "Nenhum dos leads do período tem contato registrado." : `${count(l.open, "lead aberto", "leads abertos")} ao todo.`,
    l.buyers ? `${count(l.repeat, "cliente voltou", "clientes voltaram")} a comprar, de ${l.buyers.toLocaleString("pt-BR")} (${again}%).` : "Nenhum cliente comprou ainda.",
  ];
}
function productLines(p: ProductKpis): string[] {
  const m = margin(p), top = p.top[0], costed = share(Number(p.known), Number(p.value)) ?? 0;
  const short = [p.gone > 0 && `${count(p.gone, "produto procurado", "produtos procurados")} sem estoque`, p.stale.count > 0 && count(p.stale.count, "produto parado", "produtos parados")].filter(Boolean).join(" e ");
  return [
    p.orders ? `${count(p.orders, "venda", "vendas")}, somando ${formatBRL(p.value)}${m !== null ? `, com margem de ${pct(m)}${costed < 100 ? ` nos ${costed}% com custo cadastrado` : ""}` : ""}.` : "Nenhuma venda no período.",
    top ? `Mais vendido: ${top.name}, ${formatBRL(top.value)}.` : `${count(p.with_stock, "produto disponível", "produtos disponíveis")} para vender hoje.`,
    p.stock ? (short ? `${short[0]!.toUpperCase()}${short.slice(1)}.` : "Nenhum produto em falta nem parado.") : `${count(p.with_stock, "produto disponível", "produtos disponíveis")} hoje.`,
  ];
}
function Brief({ title, href, lines }: { title: string; href: string; lines: string[] }) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3"><h2 className="font-semibold text-navy-950">{title}</h2><ButtonLink href={href} size="sm" variant="outline">Ver tudo</ButtonLink></div>
      <ul className="mt-3 space-y-2 text-sm leading-relaxed text-neutral-800">{lines.map((x) => <li key={x} className="break-words">{x}</li>)}</ul>
    </Card>
  );
}

/** Lojistas × produtos. */
function Cross({ p, l, seesProducts }: { p: ProductKpis; l: LeadKpis; seesProducts: boolean }) {
  const buyers = p.buyers ?? [], quick = buyers.filter((b) => b.days !== null).sort((a, b) => a.days! - b.days!)[0], idle = p.stale_list.filter((x) => !x.offered);
  return (
    <section aria-labelledby="cruzamento" className="space-y-4">
      <h2 id="cruzamento" className="pt-2 text-xl font-semibold text-navy-950">Lojistas e produtos juntos</h2>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title="Quem compra os campeões" note="Compras dos produtos classe A, por segmento da loja">
          <BarList empty="Aparece com as primeiras vendas do período." bars={buyers.map((b) => ({ key: b.name, name: b.name, value: Number(b.value), text: shortBRL(Number(b.value)), note: `${count(b.customers, "loja", "lojas")}${b.days !== null ? `, primeira compra ${b.days ? `${daysText(b.days)} depois do cadastro` : "no dia do cadastro"}` : ""}` }))} />
          {quick && buyers.length > 1 && <p className="mt-3 border-t border-neutral-100 pt-3 text-sm text-neutral-700">Quem decide mais rápido: <strong className="font-semibold text-navy-950">{quick.name}</strong>.</p>}
        </Panel>
        <Panel title="Procura e oferta" note="O que as lojas querem e o que está sendo oferecido">
          <ul className="space-y-3 text-sm text-neutral-800">
            <li>{p.want.length ? <>Procurado e sem oferta: {p.want.map((w) => `${w.name} (${count(w.stores, "loja", "lojas")})`).join(", ")}.</> : "Nenhuma categoria procurada está sem oferta."}{!p.want.length && l.open > 0 && " Para esta conferência valer, preencha “O que procura” na ficha de cada lead."}</li>
            {p.stock && <li>{p.stale.not_offered ? <>Parado sem ter sido oferecido nos últimos 60 dias: {idle.length ? idle.map((x, i) => <span key={x.id}>{i > 0 && ", "}{seesProducts ? <Link href={`/admin/produtos/${x.id}`} className="font-medium text-accent-700 underline">{x.name}</Link> : x.name}</span>) : count(p.stale.not_offered, "produto", "produtos")}.</> : p.stale.count ? "Todo produto parado já foi oferecido. Pode ser preço ou falta de procura." : "Nenhum produto está parado."}</li>}
            {l.open > 0 && <li>{count(l.open, "lead aberto", "leads abertos")} para {count(p.with_stock, "produto disponível", "produtos disponíveis")}{p.lots && ` e ${count(p.lots.published, "lote publicado", "lotes publicados")}`}.</li>}
          </ul>
        </Panel>
      </div>
    </section>
  );
}

function Leads({ l, spend, checks, today, canEdit }: { l: LeadKpis; spend: Spend[]; checks: ReturnType<typeof leadChecks>; today: string; canEdit: boolean }) {
  const q = share(l.qualified, l.total), before = share(l.qualified_before, l.before), decided = l.approval.approved + l.approval.rejected;
  const cpl = ratio(l.spend, l.total), cac = ratio(l.spend, l.new_buyers);
  const months = Array.from({ length: 24 }, (_, i) => addMonths(`${today.slice(0, 7)}-01`, -i).slice(0, 7)).filter((m) => m >= "2020-01");
  return (
    <>
      <Grid>
        <Kpi label="Leads novos" value={l.total} note={`${l.before.toLocaleString("pt-BR")} no período anterior`} />
        <Kpi label="Taxa de qualificação" value={q} format={(n) => `${n}%`} note={q === null ? "Precisa de leads no período" : `${l.qualified} de ${l.total}${before === null ? "" : `. Antes, ${before}%`}`} />
        <Kpi label="Custo por lead" value={cpl} format={formatBRL} note={l.spend === null ? "Anote o gasto com captação, abaixo" : cpl === null ? "Houve gasto, mas nenhum lead" : `${formatBRL(l.spend)} de gasto`} />
        <Kpi label="Custo por cliente novo" value={cac} format={formatBRL} note={l.spend === null ? "Anote o gasto com captação, abaixo" : cac === null ? "Nenhuma primeira compra no período" : count(l.new_buyers, "primeira compra", "primeiras compras")} />
        <Kpi label="Tempo até o 1º contato" text={l.contact_avg === null ? null : hoursText(l.contact_avg)} alert={l.contact_avg !== null && l.contact_avg > l.hours} note={l.contacted ? `${l.contacted} de ${l.total} atendidos. Prazo: ${hoursText(l.hours)}` : "Registre os contatos na ficha do lead"} />
        <Kpi label="Tempo até a proposta" text={l.proposal_avg === null ? null : hoursText(l.proposal_avg)} note={l.proposed ? `${l.proposed} de ${l.total} receberam` : "Nenhum lead do período recebeu proposta"} />
        <Kpi label="Taxa de recompra" value={share(l.repeat, l.buyers)} format={(n) => `${n}%`} note={l.buyers ? `${l.repeat} de ${l.buyers} compraram em mais de um dia` : "Precisa da primeira venda"} />
        <Kpi label="Valor por cliente" value={ratio(l.revenue, l.buyers)} format={formatBRL} note={l.buyers ? `Desde o início. Ticket médio: ${formatBRL(ratio(l.revenue, l.orders) ?? 0)}` : "Precisa da primeira venda"} />
      </Grid>
      <Audit checks={checks} />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <h2 className="font-semibold text-navy-950">De onde vieram</h2>
          <p className="text-sm text-neutral-600">Leads do período, por origem</p>
          {!l.sources.length ? <p className="mt-4 text-sm text-neutral-600">Nenhum lead nem gasto no período.</p> : (
            <ul className="mt-3 divide-y divide-neutral-100 border-t border-neutral-100 text-sm">
              {l.sources.map((s) => { const each = ratio(s.spend, s.leads); return (
                <li key={s.name} className="py-3">
                  <p className="flex items-baseline justify-between gap-3"><span className="min-w-0 break-words font-medium text-neutral-900">{s.name}</span><span className="shrink-0 font-semibold tabular-nums text-navy-950">{count(s.leads, "lead", "leads")}</span></p>
                  <p className="text-xs text-neutral-600">{[count(s.qualified, "qualificado", "qualificados"), count(s.buyers, "virou comprador", "viraram compradores"), s.spend !== null && (each === null ? `${formatBRL(s.spend)} sem nenhum lead` : `${formatBRL(each)} por lead`)].filter(Boolean).join(" · ")}</p>
                </li>
              ); })}
            </ul>
          )}
        </Card>
        <div className="min-w-0 space-y-5">
          <SpendCard list={spend} months={months} sources={[...new Set([...l.sources.map((s) => s.name).filter((s) => s !== "Não informada"), ...LEAD_SOURCES])]} canEdit={canEdit} />
          <Card className="p-5 sm:p-6">
            <h2 className="font-semibold text-navy-950">Aprovação de cadastro</h2>
            <p className="mt-1 text-sm text-neutral-700">{decided ? `${l.approval.approved} de ${decided} aprovados no período.` : "Nenhum cadastro decidido no período."}{l.approval.pending > 0 && ` ${count(l.approval.pending, "cadastro espera", "cadastros esperam")} análise.`}</p>
          </Card>
        </div>
      </div>
      <Notes items={["Qualificado: CNPJ com número válido, sabemos o que a loja vende ou procura, e quanto ela pode comprar.", "O sistema confere os números do CNPJ, não a situação dele na Receita Federal.", "Recompra e valor por cliente olham todas as vendas até hoje, não só o período."]} />
    </>
  );
}

function Products({ p, checks, period, seesProducts, settings }: { p: ProductKpis; checks: ReturnType<typeof productChecks>; period: string; seesProducts: boolean; settings: boolean }) {
  const m = margin(p), t = p.targets, complete = p.value > 0 && Number(p.known) >= Number(p.value);
  const cuts = [t?.commission_pct && "comissão", t?.logistics_pct && "frete"].filter(Boolean).join(" e ");
  return (
    <>
      <Grid>
        <Kpi label="Vendas do período" value={p.value} format={shortBRL} note={count(p.orders, "pedido confirmado", "pedidos confirmados")} />
        <Kpi label="Margem" value={m} format={pct} alert={m !== null && Boolean(t?.min_margin_pct) && m < t!.min_margin_pct!}
          note={!p.costs ? "Seu cargo não vê custos" : m === null ? "Precisa de vendas com custo cadastrado" : `${cuts ? `Já sem ${cuts}` : "Antes de comissão e frete"}${complete ? "" : `. Só ${share(Number(p.known), Number(p.value))}% das vendas têm custo`}`} />
        {p.stock && <Kpi label="Repasse do estoque" value={p.costs ? p.turnover : null} format={pct} note={!p.costs ? "Seu cargo não vê custos" : p.turnover === null ? "Precisa de entradas com custo" : "Do que já entrou, quanto foi vendido"} />}
        {p.stock && <Kpi label="Tempo parado" text={p.idle_avg === null ? null : daysText(p.idle_avg)} note={p.idle_avg === null ? "Nenhum produto com estoque" : "Média desde a última saída"} />}
        {p.lots && <Kpi label="Lotes" value={p.lots.published} note={`${p.lots.published === 1 ? "Publicado" : "Publicados"}. ${count(p.lots.reserved, "reservado", "reservados")}, ${count(p.lots.sold, "vendido", "vendidos")}`} />}
        {p.lots && <Kpi label="Tempo para vender um lote" text={p.lots.days === null ? null : daysText(Math.round(p.lots.days))} note={p.lots.days === null ? "Precisa do primeiro lote vendido" : "Da publicação até a venda"} />}
      </Grid>
      <Audit checks={checks} />
      {!p.top.length ? (
        <Card className="overflow-hidden px-6 pb-9 pt-7 text-center">
          {p.with_stock ? <StoreScene className="mx-auto w-52" /> : <ShelfScene className="mx-auto w-52" />}
          <h2 className="mt-4 text-lg font-semibold text-navy-950">Nenhuma venda no período</h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-600">A curva ABC e os mais vendidos nascem dos pedidos confirmados. Escolha outro período ou registre a primeira venda.</p>
        </Card>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <Panel title="Mais vendidos" note={`${period}. Pelo valor vendido`}>
            <ol className="divide-y divide-neutral-100 border-t border-neutral-100 text-sm">
              {p.top.map((x) => {
                const sold = sellThrough(x.entered, x.sold), gain = ratio(x.profit, x.value);
                return (
                  <li key={x.id} className="py-3">
                    <p className="flex items-baseline gap-2"><ClassBadge value={x.class} /><span className="min-w-0 flex-1 break-words font-medium text-neutral-900">{seesProducts ? <Link href={`/admin/produtos/${x.id}`} className="hover:underline">{x.name}</Link> : x.name}</span><span className="shrink-0 font-semibold tabular-nums text-navy-950">{shortBRL(Number(x.value))}</span></p>
                    <p className="mt-1 text-xs leading-relaxed text-neutral-600">{[
                      `${formatQty(Number(x.qty), x.unit ?? "un")} em ${count(x.orders, "venda", "vendas")}`, sold !== null && `${sold}% do que entrou já saiu`, gain !== null && `margem de ${Math.round(gain * 100)}%`,
                      x.available !== null && (Number(x.available) > 0 ? `${formatQty(Number(x.available), x.unit ?? "un")} disponíveis` : "sem estoque"),
                    ].filter(Boolean).join(" · ")}</p>
                  </li>
                );
              })}
            </ol>
          </Panel>
          <div className="min-w-0 space-y-5">
            <Panel title="Curva ABC" note="A: produtos que somam os primeiros 80% do valor vendido. B: até 95%. C: o resto">
              <BarList empty="" bars={p.abc.map((c) => ({ key: c.class, name: CLASS_TEXT[c.class], value: Number(c.value), text: shortBRL(Number(c.value)), note: count(c.count, "produto", "produtos") }))} />
            </Panel>
            <Panel title="Categorias" note="As que mais venderam no período">
              <BarList empty="" total={Number(p.value)} bars={p.categories.map((c) => ({ key: c.name, name: c.name, value: Number(c.value), text: shortBRL(Number(c.value)), note: count(c.products, "produto", "produtos") }))} />
            </Panel>
          </div>
        </div>
      )}
      <Notes items={["Venda conta na data em que o pedido foi confirmado. Pedido cancelado fica de fora.", ...(p.stock ? ["Repasse, tempo parado e estoque são a situação de hoje, não a do período."] : []),
        ...(p.costs && (t?.commission_pct == null || t?.logistics_pct == null) ? [`A margem geral desconta comissão e frete quando definidos em Configurações, KPIs${settings ? "" : " (peça a quem administra)"}. A margem por produto é só o preço menos o custo.`] : ["A margem por produto é só o preço menos o custo."]),
        "Os lotes ainda não são ligados a um produto do estoque: a margem de cada lote fica na calculadora dele."]} />
    </>
  );
}
const Notes = ({ items }: { items: string[] }) => <ul className="space-y-1 px-1 text-xs leading-relaxed text-neutral-600">{items.map((n) => <li key={n}>{n}</li>)}</ul>;
