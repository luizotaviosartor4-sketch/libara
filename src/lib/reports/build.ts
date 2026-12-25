import { bucketLabel, change, share } from "@/lib/crm/dashboard";
import { monthName } from "@/lib/intel";
import { PAYMENT_METHODS, type PaymentMethod } from "@/lib/orders";
import { formatPercent, formatQty, grossMargin } from "@/lib/products";
import { addDays, dayText } from "@/lib/proposals";
import { formatBRL } from "@/lib/utils/format";

/** Um relatório pronto: a mesma estrutura vira tela, planilha e folha de impressão, então os três mostram os mesmos números. */
export type CellKind = "text" | "money" | "int" | "qty" | "date" | "percent";
export type Column = { label: string; kind: CellKind; /** valor em destaque no celular */ main?: boolean; /** só na planilha */ sheet?: boolean; /** não quebra a linha */ keep?: boolean };
export type Cell = string | number | null;
export type Row = { id: string; cells: Cell[]; unit?: string; href?: string; /** parte do total, de 0 a 1 */ part?: number; tone?: "bad" | "good" };
export type Fact = { label: string; value: number | null; kind: "money" | "int" | "percent"; note?: string; alert?: boolean };
export type Report = { title: string; about: string; facts: Fact[]; columns: Column[]; rows: Row[]; /** linha final, na ordem das colunas */ totals: Cell[] | null; /** quantas linhas existem, mesmo as não trazidas */ count: number; notes: string[] };

export const REPORTS = [
  { id: "vendas", label: "Vendas", needs: ["reports.view", "orders.read"] }, { id: "estoque", label: "Estoque", needs: ["reports.view", "inventory.read"] },
  { id: "financeiro", label: "Financeiro", needs: ["reports.view", "reports.finance"] }, { id: "equipe", label: "Equipe", needs: ["reports.view", "crm.read"] },
] as const;
export type ReportId = (typeof REPORTS)[number]["id"];

export const GROUPS = [
  { id: "periodo", name: "Por data", db: "period" }, { id: "venda", name: "Venda por venda", db: "order" }, { id: "cliente", name: "Por cliente", db: "customer" }, { id: "produto", name: "Por produto", db: "product" },
  { id: "vendedor", name: "Por vendedor", db: "seller" }, { id: "categoria", name: "Por categoria", db: "category", needs: "products.read" }, { id: "segmento", name: "Por segmento", db: "segment", needs: "customers.read" },
] as const;
export type Group = (typeof GROUPS)[number]["id"];
export const STOCK_SHOW = [{ id: "low", name: "Estoque baixo" }, { id: "out", name: "Sem estoque" }, { id: "idle", name: "Sem saída no período" }, { id: "moved", name: "Com movimento no período" }] as const;
export const FINANCE_SHOW = [{ id: "open", name: "A receber" }, { id: "overdue", name: "Atrasadas" }, { id: "paid", name: "Pagas" }] as const;

type SalesRow = { key: string | null; name: string | null; detail: string | null; seller: string | null; last: string; sales: number; customers: number; quantity: number | null; unit: string | null; value: number; shipping: number; items: number; profit: number | null };
export type SalesData = { unit: "day" | "week" | "month"; count: number; totals: { value: number; before: number; sales: number; sales_before: number; customers: number; shipping: number; items: number; profit: number | null }; rows: SalesRow[] };
export type StockData = { count: number; value: number | null; totals: { products: number; low: number; out: number; idle: number; value: number | null; uncosted: number };
  rows: { id: string; name: string; sku: string; category: string | null; unit: string; quantity: number; reserved: number; available: number; minimum: number; situation: "ok" | "low" | "out"; cost: number | null; value: number | null; qty_in: number; qty_out: number }[] };
export type FinanceData = { count: number; overdue_all: number; totals: { amount: number; paid: number; open: number; overdue: number; late: number }; shown: { amount: number; paid: number; open: number };
  rows: { id: string; order_id: string | null; number: string | null; customer: string; installment: number; installments: number; due: string; amount: number; paid: number; open: number; paid_on: string | null; method: PaymentMethod | null; situation: "open" | "overdue" | "paid" }[] };
export type TeamData = { count: number; sees_sales: boolean; totals: { leads: number; contacts: number; passed: number; received: number; proposals: number; won: number; lost: number; sales: number; value: number }; lost_reasons: { name: string; count: number }[];
  rows: { id: string | null; name: string; leads: number; contacts: number; passed: number; received: number; proposals: number; won: number; lost: number; sales: number; value: number }[] };
/** O que a pessoa pode abrir a partir da linha. */
export type Links = { customers: boolean; products: boolean };

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? one : many}`;
export const cutNote = (shown: number, count: number) => (shown < count ? [`Aqui estão ${shown.toLocaleString("pt-BR")} de ${count.toLocaleString("pt-BR")} linhas. O total considera todas.`] : []);

export function salesReport(d: SalesData, group: Group, links: Links): Report {
  const t = d.totals, byItem = group === "produto" || group === "categoria", profits = d.rows.some((r) => r.profit !== null);
  const whole = byItem ? t.items : t.value;
  const none = { periodo: "", venda: "", cliente: "", produto: "", vendedor: "Sem vendedor", categoria: "Sem categoria", segmento: "Sem segmento" }[group];
  const name = (r: SalesRow) => (group === "periodo" ? (d.unit === "month" ? monthName(r.key!, true) : d.unit === "week" ? `Semana de ${dayText(r.key)}` : dayText(r.key)) : r.name ?? none);
  const money = [{ label: byItem ? "Valor dos produtos" : "Faturamento", kind: "money", main: true }, ...(profits ? [{ label: "Lucro bruto", kind: "money" }] : [])] as Column[];
  const extra: Record<Group, { columns: Column[]; cells: (r: SalesRow) => Cell[]; totals: Cell[] }> = {
    periodo: { columns: [{ label: "Vendas", kind: "int" }, { label: "Clientes", kind: "int" }], cells: (r) => [r.sales, r.customers], totals: [t.sales, t.customers] },
    venda: { columns: [{ label: "Cliente", kind: "text" }, { label: "Data", kind: "date" }, { label: "Vendedor", kind: "text" }], cells: (r) => [r.detail, r.last, r.seller ?? "Sem vendedor"], totals: [null, null, null] },
    cliente: { columns: [{ label: "Segmento", kind: "text" }, { label: "Compras", kind: "int" }, { label: "Última compra", kind: "date" }], cells: (r) => [r.detail, r.sales, r.last], totals: [null, t.sales, null] },
    produto: { columns: [{ label: "Código", kind: "text" }, { label: "Quantidade", kind: "qty" }, { label: "Vendas", kind: "int" }], cells: (r) => [r.detail, r.quantity, r.sales], totals: [null, null, null] },
    vendedor: { columns: [{ label: "Vendas", kind: "int" }, { label: "Clientes", kind: "int" }], cells: (r) => [r.sales, r.customers], totals: [t.sales, null] },
    categoria: { columns: [{ label: "Vendas", kind: "int" }], cells: (r) => [r.sales], totals: [null] },
    segmento: { columns: [{ label: "Vendas", kind: "int" }, { label: "Clientes", kind: "int" }], cells: (r) => [r.sales, r.customers], totals: [t.sales, t.customers] },
  };
  const x = extra[group], diff = change({ now: t.value, before: t.before }, formatBRL);
  const href = (r: SalesRow) => (!r.key ? undefined : group === "venda" ? `/admin/pedidos/${r.key}` : group === "cliente" && links.customers ? `/admin/clientes/${r.key}` : group === "produto" && links.products ? `/admin/produtos/${r.key}` : undefined);
  return {
    title: "Relatório de vendas", about: GROUPS.find((g) => g.id === group)!.name, count: d.count,
    facts: [
      { label: "Faturamento", value: t.value, kind: "money", note: !t.before ? "Sem vendas no período anterior" : diff.tone === "same" ? "Igual ao período anterior" : `${diff.text} sobre o período anterior` },
      { label: t.sales === 1 ? "Venda" : "Vendas", value: t.sales, kind: "int", note: t.customers ? plural(t.customers, "cliente comprou", "clientes compraram") : "Nenhum cliente comprou" },
      { label: "Ticket médio", value: t.sales ? Math.round((t.value / t.sales) * 100) / 100 : null, kind: "money", note: "Valor médio de cada venda" },
      ...(t.profit === null ? [] : [{ label: "Lucro bruto", value: t.profit, kind: "money" as const, note: `Margem de ${formatPercent(grossMargin(t.items, t.items - t.profit) ?? 0)}` }]),
    ],
    columns: [{ label: { periodo: "Data", venda: "Pedido", cliente: "Cliente", produto: "Produto", vendedor: "Vendedor", categoria: "Categoria", segmento: "Segmento" }[group], kind: "text", keep: group === "venda" }, ...x.columns, ...money, ...(group === "venda" ? [] : [{ label: "Parte do total", kind: "percent" } as Column])],
    rows: d.rows.map((r, i) => ({ id: r.key ?? `sem-${i}`, href: href(r), unit: r.unit ?? "un", part: group === "venda" ? undefined : whole > 0 ? r.value / whole : 0,
      cells: [name(r), ...x.cells(r), r.value, ...(profits ? [r.profit] : []), ...(group === "venda" ? [] : [whole > 0 ? r.value / whole : 0])] })),
    totals: d.rows.length ? ["Total", ...x.totals, whole, ...(profits ? [t.profit] : []), ...(group === "venda" ? [] : [1])] : null,
    notes: [
      "Só vendas confirmadas, na data da confirmação. Pedido cancelado não conta.",
      ...(byItem && t.shipping > 0 ? [`Sem o frete, que somou ${formatBRL(t.shipping)}.`] : []),
      ...(profits ? ["Lucro bruto é o valor dos produtos menos o custo, sem despesas e impostos. Fica em branco quando falta o custo de algum item."] : []), ...cutNote(d.rows.length, d.count),
    ],
  };
}

/** Todas as datas do período, inclusive as sem venda, para o gráfico não esconder os dias parados. */
export function salesSeries(d: SalesData, from: string, to: string, today: string) {
  const start = (day: string) => (d.unit === "day" ? day : d.unit === "month" ? `${day.slice(0, 7)}-01` : addDays(day, -((new Date(day).getUTCDay() + 6) % 7)));
  const next = (day: string) => (d.unit === "day" ? addDays(day, 1) : d.unit === "week" ? addDays(day, 7) : `${addDays(`${day.slice(0, 7)}-28`, 4).slice(0, 7)}-01`);
  const found = new Map(d.rows.map((r) => [r.key, r])), out: { label: string; long: string; value: number; sales: number }[] = [];
  const last = to < today ? to : today;
  for (let k = start(from); k <= last; k = next(k)) out.push({ label: bucketLabel(k, d.unit), long: bucketLabel(k, d.unit, true), value: found.get(k)?.value ?? 0, sales: found.get(k)?.sales ?? 0 });
  return out;
}

const STOCK_LABEL = { ok: "Em dia", low: "Estoque baixo", out: "Sem estoque" } as const;
export function stockReport(d: StockData, show: string): Report {
  const t = d.totals, costs = d.rows.some((r) => r.cost !== null);
  return {
    title: "Relatório de estoque", about: STOCK_SHOW.find((s) => s.id === show)?.name ?? "Todos os produtos", count: d.count,
    facts: [
      ...(t.value === null ? [] : [{ label: "Dinheiro em estoque", value: t.value, kind: "money" as const, note: t.uncosted ? `Falta o custo de ${plural(t.uncosted, "produto", "produtos")}` : "Pelo custo de cada produto" }]),
      { label: t.products === 1 ? "Produto" : "Produtos", value: t.products, kind: "int", note: "Ativos ou com saldo" },
      { label: "Baixo ou zerado", value: t.low + t.out, kind: "int", note: `${t.low.toLocaleString("pt-BR")} com estoque baixo e ${t.out.toLocaleString("pt-BR")} sem estoque`, alert: t.low + t.out > 0 },
      { label: "Sem saída no período", value: t.idle, kind: "int", note: "Com saldo e nenhuma saída" },
    ],
    columns: [{ label: "Produto", kind: "text" }, { label: "Código", kind: "text" }, { label: "Categoria", kind: "text" }, { label: "Situação", kind: "text", keep: true }, { label: "Em estoque", kind: "qty", main: true }, { label: "Reservado", kind: "qty" }, { label: "Disponível", kind: "qty" },
      { label: "Entrou", kind: "qty" }, { label: "Saiu", kind: "qty" }, { label: "Mínimo", kind: "qty", sheet: true }, { label: "Unidade", kind: "text", sheet: true }, ...(costs ? [{ label: "Custo", kind: "money", sheet: true } as Column, { label: "Valor em estoque", kind: "money" } as Column] : [])],
    rows: d.rows.map((r) => ({ id: r.id, unit: r.unit, href: `/admin/estoque/${r.id}`, tone: r.situation === "ok" ? undefined : "bad",
      cells: [r.name, r.sku, r.category ?? "Sem categoria", STOCK_LABEL[r.situation], r.quantity, r.reserved, r.available, r.qty_in, r.qty_out, r.minimum, r.unit, ...(costs ? [r.cost, r.value] : [])] })),
    totals: costs && d.rows.length ? ["Total", ...Array<null>(10).fill(null), null, d.value] : null,
    notes: ["O saldo é o de agora. Entradas e saídas são as do período; lançamento desfeito não conta.", ...cutNote(d.rows.length, d.count)],
  };
}

const PAY_LABEL = { open: "A receber", overdue: "Atrasada", paid: "Paga" } as const;
export function financeReport(d: FinanceData, show: string): Report {
  const t = d.totals, elsewhere = d.overdue_all - t.overdue;
  return {
    title: "Relatório financeiro", about: FINANCE_SHOW.find((s) => s.id === show)?.name ?? "Todas as parcelas", count: d.count,
    facts: [
      { label: "Vence no período", value: t.amount, kind: "money", note: "Soma de todas as parcelas" }, { label: "Recebido", value: t.paid, kind: "money", note: t.amount ? `${share(t.paid, t.amount)} do que vence no período` : undefined },
      { label: "A receber", value: t.open, kind: "money", note: "Ainda dentro do prazo" },
      { label: "Atrasado", value: t.overdue, kind: "money", alert: t.overdue > 0, note: elsewhere > 0.005 ? `Mais ${formatBRL(elsewhere)} de outros períodos` : t.late ? plural(t.late, "parcela", "parcelas") : "Nenhuma parcela" },
    ],
    columns: [{ label: "Cliente", kind: "text" }, { label: "Vencimento", kind: "date" }, { label: "Pedido", kind: "text", keep: true }, { label: "Parcela", kind: "text", keep: true }, { label: "Situação", kind: "text", keep: true }, { label: "Valor", kind: "money", main: true }, { label: "Recebido", kind: "money" }, { label: "Falta receber", kind: "money" }, { label: "Pago em", kind: "date" }, { label: "Forma", kind: "text", sheet: true }],
    rows: d.rows.map((r) => ({ id: r.id, href: r.order_id ? `/admin/pedidos/${r.order_id}` : undefined, tone: r.situation === "overdue" ? "bad" : r.situation === "paid" ? "good" : undefined,
      cells: [r.customer, r.due, r.number, `${r.installment} de ${r.installments}`, PAY_LABEL[r.situation], r.amount, r.paid, r.open, r.paid_on, r.method && PAYMENT_METHODS[r.method]] })),
    totals: d.rows.length ? ["Total", null, null, null, null, d.shown.amount, d.shown.paid, d.shown.open, null, null] : null,
    notes: ["Parcelas pela data de vencimento. Pedido cancelado não conta.", ...cutNote(d.rows.length, d.count)],
  };
}

export function teamReport(d: TeamData): Report {
  const t = d.totals, closed = t.won + t.lost;
  return {
    title: "Relatório da equipe", about: "Por pessoa", count: d.count,
    facts: [
      { label: "Contatos feitos", value: t.contacts, kind: "int", note: "Ligações, mensagens, visitas e reuniões" }, { label: "Leads novos", value: t.leads, kind: "int" }, { label: "Propostas enviadas", value: t.proposals, kind: "int" },
      { label: "Negócios ganhos", value: closed ? t.won / closed : null, kind: "percent", note: closed ? `${t.won.toLocaleString("pt-BR")} de ${plural(closed, "negociação encerrada", "negociações encerradas")}` : "Nenhuma negociação encerrada" },
    ],
    columns: [{ label: "Pessoa", kind: "text" }, { label: "Leads novos", kind: "int" }, { label: "Contatos", kind: "int", main: !d.sees_sales }, { label: "Passou ao closer", kind: "int" }, { label: "Recebeu do SDR", kind: "int" }, { label: "Propostas", kind: "int" }, { label: "Ganhas", kind: "int" }, { label: "Perdidas", kind: "int" }, ...(d.sees_sales ? [{ label: "Vendas", kind: "int" } as Column, { label: "Faturamento", kind: "money", main: true } as Column] : [])],
    rows: d.rows.map((r, i) => ({ id: r.id ?? `sem-${i}`, part: d.sees_sales && t.value > 0 ? r.value / t.value : undefined, cells: [r.name, r.leads, r.contacts, r.passed, r.received, r.proposals, r.won, r.lost, ...(d.sees_sales ? [r.sales, r.value] : [])] })),
    totals: d.rows.length ? ["Total", t.leads, t.contacts, t.passed, t.received, t.proposals, t.won, t.lost, ...(d.sees_sales ? [t.sales, t.value] : [])] : null,
    notes: ["Contato conta para quem fez. Lead conta para quem encontrou a loja; negociação e venda, para quem fechou; proposta, para quem criou. Loja devolvida ao SDR não conta como passagem."],
  };
}

export function cellText(value: Cell, kind: CellKind, unit = "un"): string {
  if (value === null || value === "") return "";
  if (typeof value === "string") return kind === "date" ? dayText(value) : value;
  if (kind === "money") return formatBRL(value);
  if (kind === "percent") return share(value, 1);
  return kind === "qty" ? formatQty(value, unit) : value.toLocaleString("pt-BR");
}
