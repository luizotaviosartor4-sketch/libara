import "server-only";
import { z } from "zod";
import { hasAny, type Permission } from "@/lib/auth/permissions";
import { ACTIVITY_LABEL, endOfToday, searchTerm } from "@/lib/crm/leads";
import type { Dashboard, SalesDashboard } from "@/lib/crm/dashboard";
import { goalStatus, readMonth, type CustomersIntel, type GoalsIntel, type ProductsIntel } from "@/lib/intel";
import { ORDER_SITUATIONS, PAYMENTS, type OrderSituation, type OrdersSummary, type PaymentSituation } from "@/lib/orders";
import { SITUATIONS, todayBR, type Situation } from "@/lib/proposals";
import type { createClient } from "@/lib/supabase/server";
import { dayOf, TASK_PRIORITY_LABEL, TASK_STATUS_LABEL } from "@/lib/tasks";
import { CUSTOMER_STATUS_LABEL } from "@/lib/utils/format";
import type { Source } from "./text";

/**
 * Consultas que a IA pode pedir. Todas só leem, e usam a sessão da pessoa: as políticas do banco valem aqui também.
 * Contato, documento, endereço e anotações internas de cadastro não entram nas respostas.
 */
export type ToolContext = { db: Awaited<ReturnType<typeof createClient>>; userId: string; permissions: readonly string[] };
export type AiTool = {
  name: string; /** aparece enquanto consulta */ step: string; description: string; /** precisa de todas */ needs: Permission[]; schema: z.ZodType;
  run: (input: unknown, ctx: ToolContext) => Promise<{ data: unknown; source: Source }>;
};
/** Problema que a própria IA pode resolver ou explicar (nome não encontrado, por exemplo). */
export class ToolError extends Error {}

const tool = <S extends z.ZodType>(t: Omit<AiTool, "schema" | "run"> & { schema: S; run: (input: z.output<S>, ctx: ToolContext) => Promise<{ data: unknown; source: Source }> }): AiTool =>
  ({ ...t, run: (input, ctx) => t.run(input as z.output<S>, ctx) });
const limit = z.number().int().min(1).max(20).default(10).describe("Quantos itens trazer (até 20)");
const days = z.union([z.literal(30), z.literal(60), z.literal(90)]).default(60).describe("Compara os últimos N dias com os N dias anteriores");
const person = z.string().max(80).optional().describe('Nome de alguém da equipe, ou "eu" para quem está perguntando. Sem isso, a empresa toda');
const text = z.string().max(80).optional();
const period = z.enum(["7d", "30d", "13w", "12m"]).default("30d").describe("7 dias, 30 dias, 13 semanas ou 12 meses, até hoje");

const PERIOD = { "7d": "7 dias", "30d": "30 dias", "13w": "13 semanas", "12m": "12 meses" } as const;
const day = (iso: string | null) => (iso ? dayOf(iso) : null);
const customer = (id: string | null) => (id ? `/admin/clientes/${id}` : null);
function check<T>(r: { data: T; error: { message: string; code?: string } | null }): NonNullable<T> {
  if (r.error || r.data === null) throw new Error(`consulta da IA: ${r.error?.code ?? ""} ${r.error?.message ?? "sem resposta"}`);
  return r.data as NonNullable<T>;
}
const label = <K extends string>(map: Record<K, { label: string }>, k: string | null) => (k && k in map ? map[k as K].label : k);
const words = (q: string | undefined) => searchTerm(q ?? "").split("%").filter(Boolean).slice(0, 8);

async function team({ db }: ToolContext) {
  return check(await db.from("profiles").select("id, full_name, email").eq("kind", "staff").order("full_name")).map((p) => ({ id: p.id, name: p.full_name || p.email.split("@")[0]! }));
}
/** Nome dito na pergunta → pessoa. Na dúvida devolve as opções, em vez de escolher uma. */
async function findPerson(name: string | undefined, ctx: ToolContext): Promise<string | undefined> {
  const wanted = searchTerm(name ?? "").replace(/%/g, " ");
  if (!wanted) return undefined;
  if (["eu", "mim", "meu", "minha"].includes(wanted)) return ctx.userId;
  const people = await team(ctx), found = people.filter((p) => searchTerm(p.name).replace(/%/g, " ").includes(wanted));
  const exact = found.filter((p) => searchTerm(p.name).replace(/%/g, " ") === wanted);
  if (exact.length === 1) return exact[0]!.id;
  if (found.length === 1) return found[0]!.id;
  throw new ToolError(`${found.length ? "Mais de uma pessoa com esse nome" : "Ninguém da equipe com esse nome"}. Opções: ${(found.length ? found : people).map((p) => p.name).join(", ")}`);
}

export const TOOLS: AiTool[] = [
  tool({
    name: "analisar_clientes", step: "Analisando os clientes", needs: ["orders.read", "customers.read"],
    description: "Clientes pelas vendas confirmadas. caindo: compraram 30% ou mais a menos que no período anterior, ou passaram do próprio ritmo de compra. pararam: aprovados sem comprar há muitos dias. maiores: os que mais compraram em 12 meses. Use para saber quem procurar, quem está sumindo e quem mais compra.",
    schema: z.object({ lista: z.enum(["caindo", "pararam", "maiores"]), dias: days, vendedor: person, limite: limit }),
    async run(i, ctx) {
      const owner = await findPerson(i.vendedor, ctx);
      const d = check(await ctx.db.rpc("intel_customers", { p_show: { caindo: "falling", pararam: "stopped", maiores: "top" }[i.lista], p_days: i.dias, ...(owner && { p_owner: owner }), p_limit: i.limite })) as unknown as CustomersIntel;
      return {
        source: { label: { caindo: "Clientes comprando menos", pararam: `Clientes há ${d.inactive} dias ou mais sem comprar`, maiores: "Maiores clientes em 12 meses" }[i.lista], href: `/admin/inteligencia?lista=${{ caindo: "caindo", pararam: "parados", maiores: "maiores" }[i.lista]}&dias=${i.dias}` },
        data: {
          periodo_em_dias: d.window, dias_para_considerar_parado: d.inactive, total_caindo: d.falling, total_pararam: d.stopped, total_que_compraram_em_12_meses: d.buyers, queda_total_reais: d.lost, vendido_em_12_meses: d.year,
          clientes: d.rows.map((c) => ({ nome: c.name, link: customer(c.id), vendedor: c.seller ?? "sem vendedor", ultima_compra: c.last, dias_sem_comprar: c.days, comprou_no_periodo: c.now, comprou_no_periodo_anterior: c.before,
            comprou_em_12_meses: c.year, compras_em_12_meses: c.sales, costuma_comprar_a_cada_dias: c.every, ...(i.lista === "caindo" && { caiu_30_por_cento_ou_mais: c.fewer, passou_do_ritmo: c.late }) })),
        },
      };
    },
  }),
  tool({
    name: "buscar_clientes", step: "Procurando clientes", needs: ["customers.read"],
    description: "Encontra clientes cadastrados pelo nome ou pela situação do cadastro. Use para achar uma loja citada na pergunta e pegar o link e o id dela.",
    schema: z.object({ texto: text.describe("Parte do nome da loja"), situacao: z.enum(["pending", "approved", "blocked", "rejected"]).optional().describe("Situação do cadastro: aguardando aprovação, aprovado, bloqueado ou reprovado"), limite: limit }),
    async run(i, { db }) {
      let q = db.from("customers").select("id, legal_name, trade_name, status, last_order_at, created_at, segment:segments(name), seller:profiles!customers_assigned_seller_id_fkey(full_name)", { count: "exact" });
      for (const w of (i.texto ?? "").replace(/[%,()*"\\_:.]/g, " ").split(/\s+/).filter(Boolean).slice(0, 6)) q = q.or(`trade_name.ilike.%${w}%,legal_name.ilike.%${w}%`);
      if (i.situacao) q = q.eq("status", i.situacao);
      const r = await q.order("last_order_at", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false }).limit(i.limite);
      const rows = check(r) as unknown as { id: string; legal_name: string; trade_name: string | null; status: keyof typeof CUSTOMER_STATUS_LABEL; last_order_at: string | null; created_at: string; segment: { name: string } | null; seller: { full_name: string } | null }[];
      return {
        source: { label: "Cadastro de clientes", href: `/admin/clientes?status=${i.situacao ?? rows[0]?.status ?? "approved"}` },
        data: { encontrados: r.count, clientes: rows.map((c) => ({ id: c.id, nome: c.trade_name || c.legal_name, link: customer(c.id), situacao: CUSTOMER_STATUS_LABEL[c.status], segmento: c.segment?.name, vendedor: c.seller?.full_name ?? "sem vendedor", ultima_compra: day(c.last_order_at), cadastrado_em: day(c.created_at) })) },
      };
    },
  }),
  tool({
    name: "ficha_do_cliente", step: "Abrindo a ficha do cliente", needs: ["customers.read"],
    description: "Resumo de um cliente: últimos pedidos, propostas, valor em aberto e últimos contatos. Precisa do id que vem de buscar_clientes ou do final do link do cliente. Use antes de escrever uma mensagem para ele.",
    schema: z.object({ cliente_id: z.uuid() }),
    async run({ cliente_id: id }, { db, permissions }) {
      const can = (p: Permission) => permissions.includes(p);
      const c = (await db.from("customers").select("legal_name, trade_name, status, last_order_at, segment:segments(name)").eq("id", id).maybeSingle()) as { data: { legal_name: string; trade_name: string | null; status: keyof typeof CUSTOMER_STATUS_LABEL; last_order_at: string | null; segment: { name: string } | null } | null; error: { message: string } | null };
      if (c.error) throw new Error(c.error.message);
      if (!c.data) throw new ToolError("Cliente não encontrado. Procure pelo nome com buscar_clientes.");
      const [orders, proposals, contacts] = await Promise.all([
        can("orders.read") ? db.from("v_orders").select("id, number, situation, payment, total, open_total, overdue_total, confirmed_at, created_at", { count: "exact" }).eq("customer_id", id).order("created_at", { ascending: false }).limit(6) : null,
        can("sales.write") ? db.from("v_proposals").select("id, number, situation, total, valid_until").eq("customer_id", id).order("created_at", { ascending: false }).limit(4) : null,
        can("crm.read") ? db.from("crm_activities").select("type, description, occurred_at, next_action_at").eq("customer_id", id).order("occurred_at", { ascending: false }).limit(5) : null,
      ]);
      const last = orders && check(orders);
      const items = last?.length ? check(await db.from("order_items").select("order_id, product_name, quantity").in("order_id", last.slice(0, 3).map((o) => o.id!)).limit(40)) : [];
      return {
        source: { label: `Ficha de ${c.data.trade_name || c.data.legal_name}`, href: customer(id)! },
        data: {
          nome: c.data.trade_name || c.data.legal_name, link: customer(id), situacao: CUSTOMER_STATUS_LABEL[c.data.status], segmento: c.data.segment?.name, ultima_compra: day(c.data.last_order_at), pedidos_no_total: orders?.count,
          ultimos_pedidos: last?.map((o) => ({ numero: o.number, link: `/admin/pedidos/${o.id}`, etapa: label(ORDER_SITUATIONS, o.situation), pagamento: label(PAYMENTS, o.payment), total: o.total, a_receber: o.open_total, atrasado: o.overdue_total, venda_em: day(o.confirmed_at), criado_em: day(o.created_at),
            itens: items.filter((x) => x.order_id === o.id).map((x) => `${x.quantity} x ${x.product_name}`) })),
          ultimas_propostas: proposals && check(proposals).map((p) => ({ numero: p.number, link: `/admin/negociacoes/${p.id}`, situacao: label(SITUATIONS, p.situation), total: p.total, vale_ate: p.valid_until })),
          ultimos_contatos: contacts && check(contacts).map((a) => ({ tipo: ACTIVITY_LABEL[a.type] ?? a.type, dia: day(a.occurred_at), anotacao: a.description.slice(0, 300), proximo_contato: day(a.next_action_at) })),
          sem_acesso_a: [...(orders ? [] : ["pedidos"]), ...(proposals ? [] : ["propostas"]), ...(contacts ? [] : ["contatos"])],
        },
      };
    },
  }),
  tool({
    name: "analisar_produtos", step: "Analisando os produtos", needs: ["orders.read"],
    description: "Produtos pelas vendas confirmadas e pelo estoque. acabando: o estoque dura até 15 dias (ou o prazo do fornecedor mais 7), com quanto comprar. parados: em estoque e sem sair no período, com o dinheiro parado. vendidos: os que mais venderam no período, comparados ao anterior. acabando e parados exigem acesso ao estoque.",
    schema: z.object({ lista: z.enum(["acabando", "parados", "vendidos"]), dias: days, limite: limit }),
    async run(i, { db, permissions }) {
      if (i.lista !== "vendidos" && !permissions.includes("inventory.read")) throw new ToolError("Quem está perguntando não tem acesso ao estoque.");
      const d = check(await db.rpc("intel_products", { p_show: { acabando: "ending", parados: "idle", vendidos: "top" }[i.lista], p_days: i.dias, p_limit: i.limite })) as unknown as ProductsIntel;
      return {
        source: { label: { acabando: "Produtos acabando", parados: `Produtos parados há ${d.window} dias`, vendidos: `Mais vendidos em ${d.window} dias` }[i.lista], href: `/admin/inteligencia/produtos?lista=${i.lista}&dias=${i.dias}` },
        data: {
          periodo_em_dias: d.window, ...(d.stock && { total_acabando: d.ending, total_parados: d.idle, dinheiro_parado: d.idle_value }), produtos_com_venda: d.sold, vendido_no_periodo: d.value,
          produtos: d.rows.map((p) => ({ nome: p.name, link: permissions.includes("products.read") ? `/admin/produtos/${p.id}` : null, unidade: p.unit, disponivel: p.available, vendeu_no_periodo: p.qty, vendeu_reais: p.value, vendeu_antes: p.qty_before, vendeu_antes_reais: p.value_before,
            dura_cerca_de_dias: p.cover_days, sugestao_de_compra: p.buy, prazo_do_fornecedor_em_dias: p.lead, ...(i.lista === "parados" && { dias_sem_sair: p.idle, valor_parado: p.cost_value }) })),
        },
      };
    },
  }),
  tool({
    name: "buscar_produtos", step: "Procurando produtos", needs: ["products.read"],
    description: "Encontra produtos do catálogo pelo nome, código, marca, categoria ou fornecedor, com preço de tabela e quantidade disponível. O preço de cada cliente pode ser diferente.",
    schema: z.object({ texto: text, situacao: z.enum(["estoque_baixo", "sem_estoque"]).optional(), limite: limit }),
    async run(i, { db, permissions }) {
      if (i.situacao && !permissions.includes("inventory.read")) throw new ToolError("Quem está perguntando não tem acesso ao estoque.");
      let ids: string[] | null = null;
      if (i.situacao) ids = check(await db.from("v_stock").select("id").eq("situation", i.situacao === "sem_estoque" ? "out" : "low").eq("active", true).limit(200)).map((p) => p.id!);
      let q = db.from("v_products").select("id, sku, name, category_name, supplier_name, base_price, unit, available_quantity, min_order_qty, min_stock", { count: "exact" }).eq("active", true);
      if (ids) q = q.in("id", ids);
      for (const w of words(i.texto)) q = q.like("search", `%${w}%`);
      const r = await q.order("name").limit(i.limite);
      return {
        source: i.situacao ? { label: i.situacao === "sem_estoque" ? "Produtos sem estoque" : "Produtos com estoque baixo", href: `/admin/estoque?mostrar=${i.situacao === "sem_estoque" ? "zerado" : "baixo"}` } : { label: "Catálogo de produtos", href: "/admin/produtos" },
        data: { encontrados: r.count, produtos: check(r).map((p) => ({ nome: p.name, codigo: p.sku, link: `/admin/produtos/${p.id}`, categoria: p.category_name, fornecedor: p.supplier_name, preco_de_tabela: p.base_price, unidade: p.unit, disponivel: p.available_quantity, estoque_minimo: p.min_stock, compra_minima: p.min_order_qty })) },
      };
    },
  }),
  tool({
    name: "resultado_de_vendas", step: "Somando as vendas", needs: ["orders.read"],
    description: "Faturamento, número de vendas, clientes que compraram, evolução, produtos, clientes e vendedores que mais venderam num período, comparado com o anterior. Só vendas confirmadas; pedido cancelado não conta. Lucro bruto só aparece para quem pode ver custos.",
    schema: z.object({ periodo: period, vendedor: person }),
    async run(i, ctx) {
      const owner = await findPerson(i.vendedor, ctx);
      const d = check(await ctx.db.rpc("dashboard_sales", { p_period: i.periodo, ...(owner && { p_owner: owner }) })) as unknown as SalesDashboard;
      return {
        source: { label: `Vendas de ${PERIOD[i.periodo]}`, href: `/admin?periodo=${i.periodo}` },
        data: {
          de: d.first, ate: d.last, faturamento: d.revenue.now, faturamento_periodo_anterior: d.revenue.before, vendas: d.sales.now, vendas_periodo_anterior: d.sales.before, clientes_que_compraram: d.customers, lucro_bruto: d.profit,
          evolucao: d.series.filter((s) => s.sales).map((s) => ({ inicio: s.start, faturamento: s.revenue, vendas: s.sales })),
          produtos: d.products.map((p) => ({ nome: p.name, valor: p.value, quantidade: p.quantity, unidade: p.unit })), clientes: d.top_customers.map((c) => ({ nome: c.name, link: ctx.permissions.includes("customers.read") ? customer(c.id) : null, valor: c.value, vendas: c.sales })), vendedores: d.people.map((p) => ({ nome: p.name, valor: p.value, vendas: p.sales })),
        },
      };
    },
  }),
  tool({
    name: "resultado_comercial", step: "Conferindo o trabalho comercial", needs: ["crm.read"],
    description: "Leads novos, contatos feitos, negociações ganhas e perdidas com os motivos, quantas estão em cada etapa do funil e o resultado de cada pessoa, comparado com o período anterior.",
    schema: z.object({ periodo: period, pessoa: person }),
    async run(i, ctx) {
      const owner = await findPerson(i.pessoa, ctx);
      const d = check(await ctx.db.rpc("dashboard_commercial", { p_period: i.periodo, ...(owner && { p_owner: owner }) })) as unknown as Dashboard;
      return {
        source: { label: `Resultado comercial de ${PERIOD[i.periodo]}`, href: `/admin?periodo=${i.periodo}` },
        data: { de: d.first, ate: d.last, leads_novos: d.leads, contatos_feitos: d.contacts, negociacoes_ganhas: d.won, negociacoes_perdidas: d.lost, observacao: "now = período, before = período anterior", etapas_do_funil: d.stages.map((s) => ({ etapa: s.name, quantidade: s.count })), motivos_de_perda: d.lost_reasons,
          equipe: d.people.map((p) => ({ nome: p.name, leads: p.leads, contatos: p.contacts, passou_ao_closer: p.passed, recebeu_do_sdr: p.received, ganhas: p.won, perdidas: p.lost })) },
      };
    },
  }),
  tool({
    name: "leads", step: "Olhando os leads", needs: ["crm.read"],
    description: "Lojas que ainda não são clientes, da mais urgente para a menos: contato atrasado, contato até hoje, sem próximo contato marcado ou todas as abertas. Use para saber quem procurar hoje.",
    schema: z.object({ contato: z.enum(["atrasado", "ate_hoje", "sem_data", "todos"]).default("todos"), texto: text.describe("Nome da loja, cidade ou segmento"), responsavel: person, limite: limit }),
    async run(i, ctx) {
      const owner = await findPerson(i.responsavel, ctx);
      let q = ctx.db.from("v_leads").select("id, company_name, city, state, segment_name, rating, purchase_potential, products_sold, stage_name, owner_name, last_contact_at, next_contact_at", { count: "exact" }).eq("status", "open");
      if (owner) q = q.eq("owner_id", owner);
      if (i.contato === "atrasado") q = q.lt("next_contact_at", new Date().toISOString());
      if (i.contato === "ate_hoje") q = q.lte("next_contact_at", endOfToday().toISOString());
      if (i.contato === "sem_data") q = q.is("next_contact_at", null);
      for (const w of words(i.texto)) q = q.like("search", `%${w}%`);
      const r = await q.order("next_contact_at", { ascending: true, nullsFirst: false }).order("rating", { nullsFirst: false }).limit(i.limite);
      return {
        source: { label: { atrasado: "Leads com contato atrasado", ate_hoje: "Leads para falar até hoje", sem_data: "Leads sem próximo contato", todos: "Leads abertos" }[i.contato], href: `/admin/aquisicao${{ atrasado: "?contato=overdue", ate_hoje: "?contato=today", sem_data: "?contato=none", todos: "" }[i.contato]}` },
        data: { encontrados: r.count, leads: check(r).map((l) => ({ loja: l.company_name, link: `/admin/aquisicao/${l.id}`, cidade: [l.city, l.state].filter(Boolean).join("/"), segmento: l.segment_name, classe: l.rating, potencial_por_mes: l.purchase_potential, vende: l.products_sold?.slice(0, 200), etapa: l.stage_name, responsavel: l.owner_name ?? "sem responsável", ultimo_contato: day(l.last_contact_at), proximo_contato: day(l.next_contact_at) })) },
      };
    },
  }),
  tool({
    name: "negociacoes_abertas", step: "Olhando as negociações", needs: ["crm.read"],
    description: "Negociações em andamento no funil: as que estão há mais tempo na mesma etapa ou as de maior valor estimado.",
    schema: z.object({ ordem: z.enum(["mais_paradas", "maior_valor"]).default("mais_paradas"), responsavel: person, limite: limit }),
    async run(i, ctx) {
      const owner = await findPerson(i.responsavel, ctx);
      const stages = check(await ctx.db.from("pipeline_stages").select("id, name").eq("is_won", false).eq("is_lost", false).order("sort_order")).slice(1); // a primeira é só a lista de lojas encontradas
      let q = ctx.db.from("opportunities").select("title, lead_id, customer_id, stage_id, estimated_value, owner_id, stage_changed_at, expected_close_date", { count: "exact" }).eq("lost", false).in("stage_id", stages.map((s) => s.id));
      if (owner) q = q.eq("owner_id", owner);
      q = i.ordem === "maior_valor" ? q.order("estimated_value", { ascending: false, nullsFirst: false }) : q.order("stage_changed_at", { ascending: true });
      const [r, people] = await Promise.all([q.limit(i.limite), team(ctx)]);
      return {
        source: { label: "Negociações em andamento", href: "/admin/funil" },
        data: { encontradas: r.count, negociacoes: check(r).map((o) => ({ titulo: o.title, link: o.customer_id ? (ctx.permissions.includes("customers.read") ? customer(o.customer_id) : null) : `/admin/aquisicao/${o.lead_id}`, etapa: stages.find((s) => s.id === o.stage_id)?.name, na_etapa_desde: day(o.stage_changed_at), valor_estimado: o.estimated_value, previsao: o.expected_close_date, responsavel: people.find((p) => p.id === o.owner_id)?.name ?? "sem responsável" })) },
      };
    },
  }),
  tool({
    name: "propostas", step: "Olhando as propostas", needs: ["sales.write"],
    description: "Propostas por situação, das que vencem primeiro para as últimas: rascunho, aguardando aprovação, aguardando resposta do cliente, vencida, aceita ou recusada.",
    schema: z.object({ situacao: z.enum(["draft", "pending", "sent", "expired", "accepted", "rejected"]).default("sent").describe("sent = aguardando resposta do cliente; pending = aguardando aprovação interna"), texto: text.describe("Nome da loja ou número"), limite: limit }),
    async run(i, { db }) {
      let q = db.from("v_proposals").select("id, number, party_name, situation, total, discount, valid_until, sent_at, closed_reason", { count: "exact" }).eq("situation", i.situacao);
      for (const w of words(i.texto)) q = q.like("search", `%${w}%`);
      const r = await q.order("valid_until", { ascending: ["sent", "draft", "pending"].includes(i.situacao), nullsFirst: false }).limit(i.limite);
      return {
        source: { label: `Propostas: ${SITUATIONS[i.situacao as Situation].label.toLowerCase()}`, href: `/admin/negociacoes?situacao=${i.situacao}` },
        data: { encontradas: r.count, propostas: check(r).map((p) => ({ numero: p.number, cliente: p.party_name, link: `/admin/negociacoes/${p.id}`, total: p.total, desconto_por_cento: p.discount, enviada_em: day(p.sent_at), vale_ate: p.valid_until, motivo: p.closed_reason?.slice(0, 200) })) },
      };
    },
  }),
  tool({
    name: "pedidos", step: "Olhando os pedidos", needs: ["orders.read"],
    description: "Pedidos por etapa, por pagamento ou por nome do cliente, com o resumo geral: quantos em cada etapa, a receber, pagamentos atrasados e pedidos com produto faltando.",
    schema: z.object({ etapa: z.enum(["pending", "confirmed", "picking", "ready", "shipped", "delivered", "issue", "cancelled"]).optional().describe("aguardando confirmação, aguardando separação, em separação, pronto, enviado, entregue, com ocorrência, cancelado"), pagamento: z.enum(["open", "overdue", "paid"]).optional().describe("a receber, atrasado, pago"), texto: text.describe("Nome do cliente ou número"), limite: limit }),
    async run(i, { db }) {
      let q = db.from("v_orders").select("id, number, customer_name, situation, payment, total, open_total, overdue_total, next_due, missing_count, created_at, confirmed_at, shipped_at", { count: "exact" });
      if (i.etapa) q = q.eq("situation", i.etapa);
      if (i.pagamento) q = q.eq("payment", i.pagamento);
      for (const w of words(i.texto)) q = q.like("search", `%${w}%`);
      const [r, s] = await Promise.all([q.order("created_at", { ascending: false }).limit(i.limite), db.rpc("orders_summary")]);
      const sum = check(s) as unknown as OrdersSummary, params = new URLSearchParams({ ...(i.etapa && { situacao: i.etapa }), ...(i.pagamento && { pagamento: i.pagamento }) }).toString();
      return {
        source: { label: ["Pedidos", i.etapa && ORDER_SITUATIONS[i.etapa as OrderSituation].label.toLowerCase(), i.pagamento && PAYMENTS[i.pagamento as PaymentSituation].label.toLowerCase()].filter(Boolean).join(": "), href: `/admin/pedidos${params && `?${params}`}` },
        data: {
          resumo_de_todos: { pedidos: sum.total, por_etapa: Object.fromEntries(Object.entries(sum.stages).map(([k, n]) => [label(ORDER_SITUATIONS, k), n])), a_receber: sum.open_value, atrasado: sum.overdue_value, pedidos_com_atraso: sum.overdue, pedidos_com_produto_faltando: sum.missing },
          encontrados: r.count, pedidos: check(r).map((o) => ({ numero: o.number, cliente: o.customer_name, link: `/admin/pedidos/${o.id}`, etapa: label(ORDER_SITUATIONS, o.situation), pagamento: label(PAYMENTS, o.payment), total: o.total, a_receber: o.open_total, atrasado: o.overdue_total, proximo_vencimento: o.next_due, itens_faltando: o.missing_count, criado_em: day(o.created_at), venda_em: day(o.confirmed_at), enviado_em: day(o.shipped_at) })),
        },
      };
    },
  }),
  tool({
    name: "metas", step: "Conferindo as metas", needs: ["reports.view", "orders.read"],
    description: "Meta do mês da empresa e de cada pessoa: quanto vendeu, quanto falta, quanto precisa vender por dia e como o mês deve fechar.",
    schema: z.object({ mes: z.string().regex(/^\d{4}-\d{2}$/).optional().describe("AAAA-MM. Sem isso, o mês atual") }),
    async run(i, { db }) {
      const month = readMonth(i.mes, todayBR());
      if (i.mes && month.slice(0, 7) !== i.mes) throw new ToolError("Só há metas de 11 meses atrás até 2 meses à frente.");
      const d = check(await db.rpc("goals_overview", { p_month: month })) as unknown as GoalsIntel;
      const row = (g: { target: number | null; sold: number }) => {
        if (!g.target) return { vendido: g.sold, meta: "sem meta definida" };
        const s = goalStatus({ target: g.target, sold: g.sold }, d.month, d.today);
        return { vendido: g.sold, meta: g.target, por_cento_da_meta: s.pct, falta: s.missing, precisa_por_dia: s.perDay, deve_fechar_em: s.projected };
      };
      return { source: { label: "Metas do mês", href: `/admin/inteligencia/metas?mes=${month.slice(0, 7)}` }, data: { mes: month.slice(0, 7), empresa: row(d.company), pessoas: d.people.map((p) => ({ nome: p.name, ...row(p) })) } };
    },
  }),
  tool({
    name: "tarefas", step: "Olhando as tarefas", needs: [],
    description: "Tarefas em aberto que quem pergunta pode ver, das mais urgentes para as menos. Quem não coordena a equipe vê só as próprias e as que criou.",
    schema: z.object({ quais: z.enum(["atrasadas", "ate_hoje", "abertas"]).default("abertas"), pessoa: person, limite: limit }),
    async run(i, ctx) {
      const who = await findPerson(i.pessoa, ctx);
      let q = ctx.db.from("tasks").select("title, status, priority, due_at, assignee_id", { count: "exact" }).in("status", ["todo", "in_progress"]);
      if (who) q = q.eq("assignee_id", who);
      if (i.quais === "atrasadas") q = q.lt("due_at", new Date().toISOString());
      if (i.quais === "ate_hoje") q = q.lte("due_at", endOfToday().toISOString());
      const [r, people] = await Promise.all([q.order("due_at", { ascending: true, nullsFirst: false }).limit(i.limite), team(ctx)]);
      return {
        source: { label: { atrasadas: "Tarefas atrasadas", ate_hoje: "Tarefas até hoje", abertas: "Tarefas em aberto" }[i.quais], href: "/admin/equipe" },
        data: { encontradas: r.count, tarefas: check(r).map((t) => ({ titulo: t.title, situacao: TASK_STATUS_LABEL[t.status], prioridade: TASK_PRIORITY_LABEL[t.priority], prazo: day(t.due_at), responsavel: people.find((p) => p.id === t.assignee_id)?.name ?? "sem responsável" })) },
      };
    },
  }),
  tool({
    name: "buscar_fornecedores", step: "Procurando fornecedores", needs: ["suppliers.read"],
    description: "Encontra fornecedores pelo nome, cidade, segmento ou pelo que vendem, com prazo de entrega e condições de pagamento.",
    schema: z.object({ texto: text, limite: limit }),
    async run(i, { db }) {
      let q = db.from("v_suppliers").select("id, name, city, state, segment_names, products_available, lead_time_days, payment_terms, score", { count: "exact" }).eq("active", true);
      for (const w of words(i.texto)) q = q.like("search", `%${w}%`);
      const r = await q.order("name").limit(i.limite);
      return { source: { label: "Fornecedores", href: "/admin/fornecedores" }, data: { encontrados: r.count, fornecedores: check(r).map((s) => ({ nome: s.name, link: `/admin/fornecedores/${s.id}`, cidade: [s.city, s.state].filter(Boolean).join("/"), segmentos: s.segment_names, produtos: s.products_available?.slice(0, 300), prazo_de_entrega_em_dias: s.lead_time_days, pagamento: s.payment_terms, nota_de_1_a_5: s.score })) } };
    },
  }),
];

/** Só o que a pessoa pode ver. As outras consultas nem são oferecidas. */
export const toolsFor = (permissions: readonly string[]) => TOOLS.filter((t) => t.needs.every((p) => hasAny(permissions, p)));
