import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Building2, CalendarClock, Check, ClipboardCheck, HandCoins, Handshake, ListChecks, PackageX, Target, TriangleAlert, Truck, type LucideIcon } from "lucide-react";
import { Card, HeroArt, RollingNumber } from "@/components/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { PERIODS } from "@/lib/crm/dashboard";
import { monthName } from "@/lib/intel";
import { shortBRL, type OrdersSummary } from "@/lib/orders";
import { createClient } from "@/lib/supabase/server";
import { Fold } from "@/components/ui/fold";
import { cn, formatBRL } from "@/lib/utils/format";
import { MonthGoal } from "./month-goal";
import { Performance } from "./performance";
import { DashboardFilters, Sales } from "./sales";

// "absolute": o template do layout só vale para os segmentos filhos.
export const metadata: Metadata = { title: { absolute: "Início · LIBARA OS" } };

type CountResult = PromiseLike<{ count: number | null; error: { message: string } | null }>;

/** Contagem real do banco. Se a consulta falhar, mostra erro em vez de um "0" falso. */
async function countOf(query: CountResult): Promise<number> {
  const { count, error } = await query;
  if (error || count === null) throw new Error(`Falha ao contar registros: ${error?.message ?? "sem resposta"}`);
  return count;
}

const UUID = /^[0-9a-f-]{36}$/i;

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff();
  const sp = await searchParams;
  const id = (k: string) => (typeof sp[k] === "string" && UUID.test(sp[k]) ? sp[k] : "");
  const period = PERIODS.find((p) => p.id === sp.periodo)?.id ?? "30d";
  const supabase = await createClient();
  const exact = { count: "exact", head: true } as const;
  const seesCustomers = can(session, "customers.read");
  const seesLeads = can(session, "crm.read");
  const seesSales = can(session, "orders.read") && seesCustomers;
  const manages = can(session, "settings.write");

  const [leads, overdue, approved, pending, team, segments, categories, tasks, company, stock, proposals, orders, bids] = await Promise.all([
    seesLeads ? countOf(supabase.from("leads").select("id", exact).eq("status", "open")) : null,
    seesLeads ? countOf(supabase.from("leads").select("id", exact).eq("status", "open").lt("next_contact_at", new Date().toISOString())) : null,
    seesCustomers ? countOf(supabase.from("customers").select("id", exact).eq("status", "approved")) : null,
    seesCustomers ? countOf(supabase.from("customers").select("id", exact).eq("status", "pending")) : null,
    countOf(supabase.from("profiles").select("id", exact).eq("kind", "staff").eq("is_active", true)),
    countOf(supabase.from("segments").select("id", exact).eq("active", true)),
    countOf(supabase.from("categories").select("id", exact).eq("active", true)),
    countOf(supabase.from("tasks").select("id", exact).eq("assignee_id", session.userId).in("status", ["todo", "in_progress"])),
    manages ? supabase.from("settings").select("value").eq("key", "company").maybeSingle() : null,
    can(session, "inventory.read") ? supabase.rpc("stock_summary") : null,
    can(session, "sales.write") ? supabase.rpc("proposals_summary") : null,
    can(session, "orders.read") ? supabase.rpc("orders_summary") : null,
    can(session, "sales.write") ? countOf(supabase.from("lot_offers").select("id", exact).eq("status", "open")) : 0,
  ]);
  if (proposals?.error) throw new Error(proposals.error.message);
  const offers = proposals?.data as { total: number; open: number; pending: number } | undefined;
  if (orders?.error) throw new Error(orders.error.message);
  const deals = orders?.data as unknown as OrdersSummary | undefined;
  const moving = deals ? (deals.stages.confirmed ?? 0) + (deals.stages.picking ?? 0) + (deals.stages.ready ?? 0) + (deals.stages.shipped ?? 0) + (deals.stages.issue ?? 0) : 0;
  if (stock?.error) throw new Error(stock.error.message);
  const goods = stock?.data as { products: number; low: number; out: number } | undefined;
  const restock = goods?.products ? goods.low + goods.out : null;

  const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
  const stats = [
    ...(leads !== null ? [{ icon: Target, label: "Leads em aberto", value: leads, href: "/admin/aquisicao" }] : []),
    ...(approved !== null ? [{ icon: Building2, label: "Clientes ativos", value: approved, href: "/admin/clientes?status=approved" }] : []),
    ...(offers ? [{ icon: Handshake, label: "Propostas sem resposta", value: offers.open, href: "/admin/negociacoes?situacao=sent" }] : []),
    ...(deals ? [{ icon: Truck, label: "Pedidos em andamento", value: moving, href: "/admin/distribuicao" }] : []),
  ];
  const issues = deals?.stages.issue ?? 0;
  // Só o que pede uma atitude. O que está em zero não ocupa a tela.
  const todo = [
    { icon: HandCoins, count: bids, text: plural(bids, "oferta de lojista para responder", "ofertas de lojistas para responder"), href: "/admin/negociacoes/ofertas", urgent: true },
    { icon: TriangleAlert, count: issues, text: plural(issues, "entrega com problema", "entregas com problema"), href: "/admin/distribuicao?etapa=issue", urgent: true },
    { icon: CalendarClock, count: overdue ?? 0, text: plural(overdue ?? 0, "contato atrasado na prospecção", "contatos atrasados na prospecção"), href: "/admin/aquisicao?contato=overdue", urgent: true },
    { icon: ClipboardCheck, count: pending ?? 0, text: plural(pending ?? 0, "cadastro de cliente para aprovar", "cadastros de clientes para aprovar"), href: "/admin/clientes?status=pending", urgent: true },
    { icon: PackageX, count: restock ?? 0, text: plural(restock ?? 0, "produto para repor no estoque", "produtos para repor no estoque"), href: "/admin/estoque", urgent: false },
    { icon: ListChecks, count: tasks, text: plural(tasks, "tarefa sua em aberto", "tarefas suas em aberto"), href: "/admin/equipe", urgent: false },
  ].filter((x) => x.count > 0);

  const companyFilled = Boolean((company?.data?.value as { legal_name?: string } | null)?.legal_name);
  const steps = manages
    ? [
        { done: companyFilled, label: "Preencher os dados da empresa", href: "/admin/configuracoes/empresa" },
        { done: segments > 0, label: "Cadastrar os segmentos em que a LIBARA atua", href: "/admin/configuracoes/segmentos" },
        { done: categories > 0, label: "Criar categorias e subcategorias de produtos", href: "/admin/configuracoes/categorias" },
        { done: team > 1, label: "Dar acesso à equipe", href: "/admin/equipe/pessoas" },
      ]
    : [];
  const pendingSteps = steps.filter((s) => !s.done).length;
  const firstName = session.profile.full_name.split(" ")[0];
  const today = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Sao_Paulo" }).format(new Date());

  return (
    <div className="space-y-6">
      <section className="hero">
        <HeroArt />
        <div className="stagger-list relative">
          <p className="text-sm text-navy-200">{today}</p>
          <h1 className="mt-0.5 pr-16 text-2xl font-bold leading-tight sm:text-3xl">{firstName ? `Olá, ${firstName}` : "Início"}</h1>
          {seesSales && deals ? (
            <div className="mt-6">
              <p className="text-sm text-navy-100">Vendido em {monthName(new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }))}</p>
              <p className="mt-1 font-brand text-[2.5rem] font-semibold leading-none tracking-tight tabular-nums sm:text-6xl"><RollingNumber value={deals.sales_month_value} format={shortBRL} /></p>
              <p className="mt-2.5 text-sm text-navy-100">
                {deals.sales_month ? `${deals.sales_month} ${deals.sales_month === 1 ? "venda confirmada" : "vendas confirmadas"}` : "Nenhuma venda confirmada ainda"}
                {deals.open_value > 0 && ` · ${formatBRL(deals.open_value)} a receber`}
              </p>
            </div>
          ) : <p className="mt-2 max-w-xl text-sm text-navy-100">O que está acontecendo na LIBARA hoje.</p>}
        </div>
      </section>

      {stats.length > 0 && (
        <div className={cn("lift stagger-list grid grid-cols-2 gap-3", stats.length > 2 && "lg:grid-cols-4")}>
          {stats.map((x) => <Stat key={x.label} {...x} />)}
        </div>
      )}

      <section aria-labelledby="resolver">
        <h2 id="resolver" className="pb-3 pt-1 text-xl font-semibold text-navy-950">Para resolver</h2>
        {todo.length ? (
          <ul className="stagger-list grid grid-cols-1 gap-2.5 lg:grid-cols-2">
            {todo.map(({ icon: Icon, count, text, href, urgent }) => (
              <li key={href}>
                <Link href={href} className="group flex items-center gap-3.5 rounded-2xl border border-neutral-200/80 bg-white p-3.5 shadow-card transition duration-200 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98]">
                  <span aria-hidden className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-xl transition-transform duration-300 group-hover:-rotate-12", urgent ? "bg-accent-500 text-navy-950" : "bg-navy-950 text-white")}><Icon className="h-5 w-5" /></span>
                  <span className="min-w-0 flex-1 text-sm font-medium leading-snug text-navy-950"><span className="font-semibold tabular-nums">{count.toLocaleString("pt-BR")}</span> {text}</span>
                  <ArrowRight aria-hidden className="h-4 w-4 shrink-0 text-neutral-400 transition group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Card className="flex items-center gap-4 p-4">
            <span aria-hidden className="animate-pop grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent-100 text-accent-700"><Check className="h-5 w-5" strokeWidth={2.5} /></span>
            <p className="text-sm text-neutral-700"><span className="block font-semibold text-navy-950">Tudo em dia</span>Nada atrasado nem esperando por você.</p>
          </Card>
        )}
      </section>

      {seesSales && can(session, "reports.view") && <MonthGoal userId={session.userId} />}
      {(seesLeads || seesSales) && (
        // Com filtro no endereço, a pessoa estava olhando os números: continua aberto.
        <Fold plain title="Números em detalhe" note={[seesSales && "Vendas", seesSales && "produtos", seesSales && "clientes", seesLeads && (seesSales ? "funil" : "Funil"), "equipe"].filter(Boolean).join(", ")} open={["periodo", "responsavel", "segmento"].some((k) => k in sp)}>
          <div className="space-y-6">
            <DashboardFilters period={period} owner={id("responsavel")} segment={id("segmento")} />
            {seesSales && <Sales period={period} owner={id("responsavel")} segment={id("segmento")} canSell={can(session, "sales.write")} />}
            {seesLeads && <Performance period={period} owner={id("responsavel")} segment={id("segmento")} canWrite={can(session, "crm.write")} />}
          </div>
        </Fold>
      )}

      {pendingSteps > 0 && (
        <Card className="p-6">
          <h2 className="font-semibold text-navy-950">Prepare o LIBARA OS</h2>
          <p className="mt-1 text-sm text-neutral-600">
            {steps.length - pendingSteps} de {steps.length} passos concluídos. Os próximos módulos usam estes cadastros.
          </p>
          <ul className="mt-4 divide-y divide-neutral-100">
            {steps.map((s) => (
              <li key={s.href}>
                <Link href={s.href} className="group flex items-center gap-3 py-3 text-sm">
                  <span aria-hidden className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-full border",
                    s.done ? "border-accent-600 bg-accent-500 text-navy-950" : "border-neutral-300")}>
                    {s.done && <Check className="h-3 w-3" strokeWidth={3} />}
                  </span>
                  <span className={cn("flex-1", s.done ? "text-neutral-500" : "font-medium text-neutral-900 group-hover:underline")}>
                    {s.label}<span className="sr-only">{s.done ? " (concluído)" : " (pendente)"}</span>
                  </span>
                  {!s.done && <ArrowRight aria-hidden className="h-4 w-4 text-neutral-400" />}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function Stat({ icon: Icon, label, value, href }: { icon: LucideIcon; label: string; value: number; href: string }) {
  return (
    <Link href={href} className="block h-full rounded-[var(--radius-card)]">
      <Card className="group h-full p-4 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.97]">
        <span aria-hidden className="grid h-9 w-9 place-items-center rounded-xl bg-neutral-100 text-neutral-700 transition-transform duration-300 group-hover:-rotate-12"><Icon className="h-[1.125rem] w-[1.125rem]" /></span>
        <p className="mt-3 text-3xl font-semibold tabular-nums tracking-tight text-navy-950"><RollingNumber value={value} /></p>
        <p className="mt-0.5 text-sm leading-snug text-neutral-600">{label}</p>
      </Card>
    </Link>
  );
}
