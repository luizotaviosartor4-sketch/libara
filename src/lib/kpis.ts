/** KPIs e auditoria: formato das respostas do banco e regras fixas que viram status, alertas e plano de ação. */
import { addMonths, daysText } from "@/lib/intel";
import { formatQty } from "@/lib/products";
import { formatBRL } from "@/lib/utils/format";

type Ref = { id: string; name: string };
type List<T> = { count: number; items: T[] };
export type LeadKpis = {
  hours: number; inactive: number; total: number; before: number; valid_doc: number; qualified: number; qualified_before: number; spend: number | null; new_buyers: number;
  buyers: number; repeat: number; revenue: number | null; orders: number; dormant: number; contacted: number; contact_avg: number | null; proposed: number; proposal_avg: number | null;
  approval: { approved: number; rejected: number; approved_before: number; rejected_before: number; pending: number };
  sources: { name: string; leads: number; qualified: number; buyers: number; spend: number | null }[];
  open: number; waiting: number; waiting_list: (Ref & { hours: number; owner: string | null })[];
  audit: { no_deal: List<Ref>; repeated: List<Ref>; customer: List<Ref>; no_doc: List<Ref>; no_owner: number; no_next: number };
};
export type Targets = { contact_hours: number; stale_days: number; min_margin_pct: number | null; commission_pct: number | null; logistics_pct: number | null };
export type AbcClass = "A" | "B" | "C";
type OrderRef = { id: string; number: string; name: string | null };
export type ProductKpis = {
  stock: boolean; costs: boolean; crm: boolean; stale_days: number; days: number; targets: Partial<Targets> | null; value: number; orders: number; known: number; profit: number | null;
  abc: { class: AbcClass; count: number; value: number }[];
  top: { id: string; name: string; sku: string | null; class: AbcClass; qty: number; value: number; orders: number; profit: number | null; unit: string | null; available: number | null; entered: number | null; sold: number | null; days_here: number | null }[];
  categories: { name: string; value: number; products: number }[];
  turnover: number | null; idle_avg: number | null; with_stock: number; lots: { published: number; reserved: number; sold: number; days: number | null } | null;
  stale: { count: number; value: number | null; not_offered: number }; stale_list: (Ref & { unit: string; stock: number; cost_value: number | null; idle: number; offered: boolean })[];
  gone: number; gone_list: (Ref & { unit: string; recent: number; class: AbcClass | null })[];
  low: List<OrderRef & { margin: number }>; unshipped: List<OrderRef>; promised: List<OrderRef>; wrong: List<Ref>;
  want: (Ref & { stores: number })[]; open_leads: number | null; buyers: { name: string; value: number; customers: number; days: number | null }[] | null;
};

/** Só meses inteiros: o gasto de captação é por mês, e assim o custo por lead compara o mesmo período. */
export const KPI_PERIODS = [
  { id: "mes", name: "Este mês" }, { id: "mes-passado", name: "Mês passado" }, { id: "3m", name: "Últimos 3 meses" }, { id: "ano", name: "Este ano" }, { id: "ano-passado", name: "Ano passado" },
] as const;
export function kpiPeriod(id: unknown, today: string): { id: string; name: string; from: string; to: string } {
  const month = `${today.slice(0, 7)}-01`, year = Number(today.slice(0, 4));
  const p = KPI_PERIODS.find((x) => x.id === id) ?? KPI_PERIODS[2];
  const last = new Date(Date.parse(month) - 86_400_000).toISOString().slice(0, 10);
  const [from, to] = p.id === "mes" ? [month, today] : p.id === "mes-passado" ? [addMonths(month, -1), last] : p.id === "ano" ? [`${year}-01-01`, today]
    : p.id === "ano-passado" ? [`${year - 1}-01-01`, `${year - 1}-12-31`] : [addMonths(month, -2), today];
  return { ...p, from, to };
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? one : many}`;
export function hoursText(h: number): string {
  if (h < 1) return "menos de 1 hora";
  if (h < 48) return plural(Math.round(h), "hora", "horas");
  return daysText(Math.round(h / 24));
}
/** Divisão que só existe com base: sem base, nulo. */
export const ratio = (part: number | null, whole: number | null) => (part === null || !whole ? null : part / whole);
/** Margem do período, em %, já sem a comissão e o frete definidos em Configurações. Só sobre as vendas com custo conhecido. */
export function margin(p: Pick<ProductKpis, "profit" | "known" | "targets">): number | null {
  const m = ratio(p.profit, p.known);
  return m === null ? null : Math.round((m * 100 - (p.targets?.commission_pct ?? 0) - (p.targets?.logistics_pct ?? 0)) * 10) / 10;
}
/** Quanto do que entrou no estoque já foi repassado, em %. */
export const sellThrough = (entered: number | null, sold: number | null) => (!entered || entered <= 0 ? null : Math.max(0, Math.min(100, Math.round(((sold ?? 0) / entered) * 100))));

/** "sync": os números de duas partes do sistema não batem. "care": nada quebrado, mas pede atenção. */
export type Check = { id: string; kind: "sync" | "care"; tab: "lojistas" | "produtos"; title: string; count: number; fine: string; text: string; links: { label: string; href: string }[]; more?: { label: string; href: string } };
export type Access = { leads: boolean; writesLeads: boolean; customers: boolean; products: boolean; stock: boolean; lots: boolean; writesLots: boolean; proposals: boolean; spend: boolean; settings: boolean };

const lead = (i: Ref) => ({ label: i.name, href: `/admin/aquisicao/${i.id}` });
const order = (i: OrderRef) => ({ label: `${i.number}${i.name ? ` · ${i.name}` : ""}`, href: `/admin/pedidos/${i.id}` });
const NO_CONTACT = { label: "Ver os sem contato marcado", href: "/admin/aquisicao?contato=none" };

/** Aprovação só é comparada com decisões suficientes dos dois lados. */
export const MIN_DECISIONS = 5;
export function approvalDrop(a: LeadKpis["approval"]): number | null {
  const now = a.approved + a.rejected, before = a.approved_before + a.rejected_before;
  if (now < MIN_DECISIONS || before < MIN_DECISIONS) return null;
  return Math.round((a.approved_before / before - a.approved / now) * 100);
}

export function leadChecks(d: LeadKpis): Check[] {
  const drop = approvalDrop(d.approval), base = { tab: "lojistas" } as const;
  return [
    { ...base, id: "no_deal", kind: "sync", title: "Leads fora do funil", count: d.audit.no_deal.count, fine: "Todo lead aberto está no funil.", text: "Foram cadastrados, mas não têm negociação no funil. Ninguém vai vê-los lá.", links: d.audit.no_deal.items.map(lead) },
    { ...base, id: "repeated", kind: "sync", title: "Leads repetidos", count: d.audit.repeated.count, fine: "Nenhum telefone ou CNPJ repetido.", text: "Têm o mesmo telefone ou CNPJ de outro lead aberto. Duas pessoas podem falar com a mesma loja.", links: d.audit.repeated.items.map(lead) },
    { ...base, id: "customer", kind: "sync", title: "Leads que já são clientes", count: d.audit.customer.count, fine: "Nenhum lead aberto já é cliente.", text: "O CNPJ já está em Clientes. Abra o lead e use “Virar cliente” para ligar os dois.", links: d.audit.customer.items.map(lead) },
    { ...base, id: "waiting", kind: "care", title: "Primeiro contato atrasado", count: d.waiting, fine: `Todos foram atendidos dentro de ${hoursText(d.hours)}.`, text: `Passaram de ${hoursText(d.hours)} sem nenhum contato registrado.`, links: d.waiting_list.map(lead), more: NO_CONTACT },
    { ...base, id: "approval", kind: "care", title: "Aprovação de cadastro em queda", count: drop !== null && drop >= 10 ? 1 : 0,
      fine: drop === null ? `Ainda não dá para comparar: precisa de ${MIN_DECISIONS} cadastros decididos em cada período.` : "A aprovação não caiu.", text: `A aprovação caiu ${drop} pontos em relação ao período anterior. Veja os motivos das recusas.`, links: [], more: { label: "Ver os recusados", href: "/admin/clientes?status=rejected" } },
    { ...base, id: "no_doc", kind: "care", title: "Leads sem CNPJ", count: d.audit.no_doc.count, fine: "Todo lead aberto tem CNPJ válido.", text: "Sem o CNPJ, a loja não conta como qualificada nem pode virar cliente.", links: d.audit.no_doc.items.map(lead) },
  ];
}

export function productChecks(d: ProductKpis, proposals = true): Check[] {
  const base = { tab: "produtos" } as const, min = d.targets?.min_margin_pct ?? null, list: Check[] = [];
  if (d.stock) list.push(
    { ...base, id: "unshipped", kind: "sync", title: "Venda sem baixa no estoque", count: d.unshipped.count, fine: "Todo pedido enviado deu baixa.", text: "Pedidos que saíram sem diminuir o estoque. O saldo mostrado está maior do que o real.", links: d.unshipped.items.map(order) },
    { ...base, id: "wrong", kind: "sync", title: "Saldo diferente das entradas e saídas", count: d.wrong.count, fine: "O saldo de cada produto bate com as entradas e saídas.", text: "Conte o produto e registre a contagem para acertar.", links: d.wrong.items.map((i) => ({ label: i.name, href: `/admin/estoque/${i.id}` })) },
    { ...base, id: "promised", kind: "sync", title: "Proposta maior que o saldo", count: d.promised.count, fine: "Toda proposta enviada cabe no estoque.", text: "Ofertas enviadas que o estoque não cobre mais.", links: proposals ? d.promised.items.map((i) => ({ ...order(i), href: `/admin/negociacoes/${i.id}` })) : [] },
    { ...base, id: "gone", kind: "care", title: "Procurados e sem estoque", count: d.gone, fine: "Nenhum produto vendido nos últimos 60 dias está em falta.", text: "Venderam nos últimos 60 dias e agora não há nada disponível.", links: d.gone_list.map((i) => ({ label: i.class ? `${i.name} (classe ${i.class})` : i.name, href: `/admin/produtos/${i.id}` })) },
    { ...base, id: "stale", kind: "care", title: "Estoque parado", count: d.stale.count, fine: `Nenhum produto está parado há ${daysText(d.stale_days)} ou mais.`,
      text: `Sem nenhuma saída há ${daysText(d.stale_days)} ou mais${d.stale.value ? `, somando ${formatBRL(d.stale.value)} de custo` : ""}.`, links: d.stale_list.map((i) => ({ label: `${i.name}: ${formatQty(i.stock, i.unit)}, ${daysText(i.idle)}`, href: `/admin/produtos/${i.id}` })) },
  );
  if (d.costs) list.push({ ...base, id: "low", kind: "care", title: "Vendas abaixo da margem mínima", count: d.low.count, fine: min === null ? "Defina a margem mínima em Configurações, KPIs, para ligar este aviso." : `Nenhuma venda do período ficou abaixo de ${min.toLocaleString("pt-BR")}%.`,
    text: `Ficaram abaixo de ${(min ?? 0).toLocaleString("pt-BR")}% de margem.`, links: d.low.items.map((i) => ({ label: `${i.number}: ${i.margin.toLocaleString("pt-BR")}%`, href: `/admin/pedidos/${i.id}` })) });
  return list;
}

export type Sync = { state: "ok" | "care" | "alert"; title: string; text: string };
export function syncStatus(checks: Check[]): Sync {
  const sync = checks.filter((c) => c.kind === "sync" && c.count).length, care = checks.filter((c) => c.kind === "care" && c.count).length;
  if (sync) return { state: "alert", title: "Alerta de dessincronização", text: `${plural(sync, "conferência encontrou", "conferências encontraram")} dados que não batem entre si.${care ? ` Mais ${plural(care, "ponto pede", "pontos pedem")} atenção.` : ""}` };
  if (care) return { state: "care", title: "Dados em sincronia", text: `Os números batem. ${plural(care, "ponto pede", "pontos pedem")} atenção.` };
  return { state: "ok", title: "Dados em sincronia", text: "Os números batem e nada pede atenção agora." };
}

export type Step = { id: string; title: string; text: string; button?: { label: string; href: string } };
const names = (list: { name: string }[], max = 3) => { const n = list.slice(0, max).map((x) => x.name); return n.length < 2 ? n[0] ?? "" : `${n.slice(0, -1).join(", ")} e ${n.at(-1)}`; };

/** Plano de ação: regras fixas, da que mais trava a venda para a que menos trava. Só entra o que a pessoa consegue resolver. */
export function actionPlan(l: LeadKpis | null, p: ProductKpis | null, a: Access): Step[] {
  const steps: (Step | false | null | undefined)[] = [
    p && p.unshipped.count > 0 && a.stock && { id: "unshipped", title: "Acerte o estoque das vendas sem baixa", text: `${plural(p.unshipped.count, "pedido saiu", "pedidos saíram")} sem diminuir o estoque. Conte os produtos e registre a contagem.`, button: { label: "Abrir o estoque", href: "/admin/estoque" } },
    p && p.wrong.count > 0 && a.stock && { id: "wrong", title: "Conte os produtos com saldo errado", text: `${names(p.wrong.items)}: o saldo não bate com as entradas e saídas.`, button: { label: "Abrir o estoque", href: "/admin/estoque" } },
    p && p.promised.count > 0 && a.proposals && { id: "promised", title: "Refaça as propostas sem estoque", text: `${plural(p.promised.count, "proposta enviada oferece", "propostas enviadas oferecem")} mais do que há no estoque. Avise a loja antes de ela aceitar.`, button: { label: "Ver as propostas", href: "/admin/negociacoes" } },
    l && l.waiting > 0 && a.leads && { id: "waiting", title: `Fale primeiro com ${names(l.waiting_list)}`, text: `${plural(l.waiting, "lead passou", "leads passaram")} de ${hoursText(l.hours)} sem contato. Comece pelos de melhor classificação.`, button: { label: `Abrir ${l.waiting_list[0]!.name}`, href: `/admin/aquisicao/${l.waiting_list[0]!.id}` } },
    p && p.open_leads ? p.with_stock === 0 && !p.lots?.published && a.writesLots && { id: "nothing", title: "Cadastre o que há para vender", text: `Há ${plural(p.open_leads, "lead aberto", "leads abertos")} e nenhum produto com estoque nem lote publicado. Sem oferta, o contato não vira venda.`, button: { label: "Cadastrar lote", href: "/admin/lotes/novo" } } : null,
    p && p.gone > 0 && a.products && { id: "gone", title: `Reponha ${names(p.gone_list, 2)}`, text: "Vendeu nos últimos 60 dias e acabou. Cada dia sem estoque é venda perdida.", button: { label: "Abrir o produto", href: `/admin/produtos/${p.gone_list[0]?.id}` } },
    p && p.want.length > 0 && a.lots && { id: "want", title: `Busque um lote de ${p.want[0]!.name}`, text: `${plural(p.want[0]!.stores, "loja procura", "lojas procuram")} esta categoria e não há produto com estoque nem lote publicado nela.`, button: { label: "Abrir os lotes", href: "/admin/lotes" } },
    p && p.stale.not_offered > 0 && a.products && { id: "offer", title: `Ofereça ${names(p.stale_list.filter((x) => !x.offered), 2) || "os produtos parados"}`, text: `${plural(p.stale.not_offered, "produto parado não apareceu", "produtos parados não apareceram")} em nenhuma proposta ou pedido nos últimos 60 dias. Pode ser falta de oferta, não de procura.`, button: a.proposals ? { label: "Montar proposta", href: "/admin/negociacoes/nova" } : undefined },
    p && p.stale.count > p.stale.not_offered && a.products && { id: "combo", title: "Monte um combo com o que está parado", text: `${names(p.stale_list.filter((x) => x.offered)) || "Alguns produtos"}: já foi oferecido e não saiu. Junte com um campeão de venda ou reveja o preço.`, button: a.proposals ? { label: "Montar proposta", href: "/admin/negociacoes/nova" } : undefined },
    p && p.low.count > 0 && { id: "low", title: "Reveja o preço das vendas com margem baixa", text: `${plural(p.low.count, "venda ficou", "vendas ficaram")} abaixo da margem mínima no período.`, button: { label: `Abrir ${p.low.items[0]?.number}`, href: `/admin/pedidos/${p.low.items[0]?.id}` } },
    l && l.audit.repeated.count > 0 && a.leads && { id: "repeated", title: "Resolva os leads repetidos", text: `${names(l.audit.repeated.items)}: mesmo telefone ou CNPJ de outro lead. Encerre o que sobra.`, button: { label: "Abrir o primeiro", href: `/admin/aquisicao/${l.audit.repeated.items[0]?.id}` } },
    l && l.audit.customer.count > 0 && a.leads && { id: "customer", title: "Ligue os leads que já são clientes", text: `${names(l.audit.customer.items)}: o CNPJ já está em Clientes.`, button: { label: "Abrir o primeiro", href: `/admin/aquisicao/${l.audit.customer.items[0]?.id}` } },
    l && l.approval.pending > 0 && a.customers && { id: "pending", title: "Decida os cadastros em análise", text: `${plural(l.approval.pending, "cadastro espera", "cadastros esperam")} aprovação para poder comprar.`, button: { label: "Ver os cadastros", href: "/admin/clientes?status=pending" } },
    l && l.dormant > 0 && a.customers && { id: "dormant", title: "Chame de volta quem parou de comprar", text: `${plural(l.dormant, "cliente está", "clientes estão")} há ${daysText(l.inactive)} ou mais sem comprar.`, button: { label: "Ver os clientes", href: "/admin/inteligencia" } },
    l && l.audit.no_next > 0 && a.writesLeads && { id: "next", title: "Marque o próximo contato dos leads", text: `${plural(l.audit.no_next, "lead aberto não tem", "leads abertos não têm")} data para o próximo contato.`, button: { label: "Ver os leads", href: NO_CONTACT.href } },
    l && l.audit.no_doc.count > 0 && a.writesLeads && { id: "no_doc", title: "Complete o CNPJ que falta", text: `${names(l.audit.no_doc.items)}: sem CNPJ, a loja não pode virar cliente.`, button: { label: `Editar ${l.audit.no_doc.items[0]?.name}`, href: `/admin/aquisicao/${l.audit.no_doc.items[0]?.id}/editar` } },
    l && l.total > 0 && l.spend === null && a.spend && { id: "spend", title: "Anote quanto custou captar", text: "Sem o gasto do mês não dá para saber o custo por lead. Se não houve gasto, pode ignorar.", button: { label: "Anotar gasto", href: "/admin/kpis?aba=lojistas#gasto" } },
    p && p.orders > 0 && p.costs && !p.targets?.min_margin_pct && a.settings && { id: "margin", title: "Defina a margem mínima", text: "Com ela, o sistema avisa quando uma venda sai barata demais.", button: { label: "Abrir Configurações", href: "/admin/configuracoes/kpis" } },
  ];
  return steps.filter((s): s is Step => Boolean(s)).slice(0, 3);
}
