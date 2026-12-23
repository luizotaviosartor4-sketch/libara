import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Building2, CalendarClock, Check, ClipboardCheck, Handshake, ListChecks, PackageX, Target, Truck, Users, type LucideIcon } from "lucide-react";
import { ButtonLink, Card, FloatingSquares, RollingNumber } from "@/components/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { PERIODS } from "@/lib/crm/dashboard";
import type { OrdersSummary } from "@/lib/orders";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils/format";
import { MonthGoal } from "./month-goal";
import { Performance } from "./performance";
import { DashboardFilters, Sales } from "./sales";

// "absolute": o template do layout só vale para os segmentos filhos.
export const metadata: Metadata = { title: { absolute: "Dashboard · LIBARA OS" } };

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

  const [leads, overdue, approved, pending, team, segments, categories, tasks, company, stock, proposals, orders] = await Promise.all([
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
    seesLeads ? supabase.rpc("proposals_summary") : null,
    can(session, "orders.read") ? supabase.rpc("orders_summary") : null,
  ]);
  if (proposals?.error) throw new Error(proposals.error.message);
  const offers = proposals?.data as { total: number; open: number; pending: number } | undefined;
  if (orders?.error) throw new Error(orders.error.message);
  const deals = orders?.data as unknown as OrdersSummary | undefined;
  const moving = deals ? (deals.stages.confirmed ?? 0) + (deals.stages.picking ?? 0) + (deals.stages.ready ?? 0) + (deals.stages.shipped ?? 0) + (deals.stages.issue ?? 0) : 0;
  if (stock?.error) throw new Error(stock.error.message);
  const goods = stock?.data as { products: number; low: number; out: number } | undefined;
  const restock = goods?.products ? goods.low + goods.out : null;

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
      <section className="brand-surface relative overflow-hidden rounded-3xl p-6 text-white shadow-card sm:p-8">
        <FloatingSquares />
        <div className="stagger-list relative">
          <p className="text-sm text-navy-200">{today}</p>
          <h1 className="mt-1 text-3xl font-bold leading-tight sm:text-4xl">{firstName ? `Olá, ${firstName}` : "Dashboard"}</h1>
          <p className="mt-2 max-w-xl text-sm text-navy-100">
            {overdue === null ? "Situação atual dos cadastros da LIBARA."
              : overdue > 0 ? `Você tem ${overdue} ${overdue === 1 ? "contato atrasado" : "contatos atrasados"} na prospecção.`
              : "Nenhum contato atrasado na prospecção."}
          </p>
          {seesLeads && (
            <div className="mt-6 flex flex-wrap gap-3">
              {can(session, "crm.write") && <ButtonLink href="/admin/aquisicao/novo">Novo lead</ButtonLink>}
              <ButtonLink href={overdue ? "/admin/aquisicao?contato=overdue" : "/admin/aquisicao"} variant="outlineInverted">
                {overdue ? "Ver atrasados" : "Ver leads"}
              </ButtonLink>
            </div>
          )}
        </div>
      </section>

      <div className="stagger-list grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        {leads !== null && <Stat icon={Target} label="Leads em aberto" value={leads} href="/admin/aquisicao" />}
        {overdue !== null && <Stat icon={CalendarClock} label="Contatos atrasados" value={overdue} href="/admin/aquisicao?contato=overdue" highlight={overdue > 0} />}
        {approved !== null && <Stat icon={Building2} label="Clientes ativos" value={approved} href="/admin/clientes?status=approved" />}
        {pending !== null && <Stat icon={ClipboardCheck} label="Cadastros para aprovar" value={pending} href="/admin/clientes?status=pending" highlight={pending > 0} />}
        {offers && offers.total > 0 && <Stat icon={Handshake} label="Propostas aguardando resposta" value={offers.open} href="/admin/negociacoes?situacao=sent" />}
        {deals && deals.total > 0 && <Stat icon={Truck} label="Pedidos em andamento" value={moving} href="/admin/distribuicao" highlight={Boolean(deals.stages.issue)} />}
        {restock !== null && <Stat icon={PackageX} label="Produtos para repor" value={restock} href="/admin/estoque" highlight={restock > 0} />}
        <Stat icon={Users} label="Pessoas na equipe" value={team} href="/admin/equipe/pessoas" />
        <Stat icon={ListChecks} label="Minhas tarefas em aberto" value={tasks} href="/admin/equipe" />
      </div>

      {seesSales && can(session, "reports.view") && <MonthGoal userId={session.userId} />}
      {(seesLeads || seesSales) && <DashboardFilters period={period} owner={id("responsavel")} segment={id("segmento")} />}
      {seesSales && <Sales period={period} owner={id("responsavel")} segment={id("segmento")} canSell={can(session, "crm.write")} />}
      {seesLeads && <Performance period={period} owner={id("responsavel")} segment={id("segmento")} canWrite={can(session, "crm.write")} />}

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

function Stat({ icon: Icon, label, value, href, highlight }: { icon: LucideIcon; label: string; value: number; href?: string; highlight?: boolean }) {
  const body = (
    <Card className={cn("h-full p-4 sm:p-5", href && "group transition duration-200 hover:-translate-y-1 hover:shadow-lg active:scale-[0.97]")}>
      <span aria-hidden className={cn("grid h-9 w-9 place-items-center rounded-xl transition-transform duration-300 group-hover:-rotate-12 group-hover:scale-110", highlight ? "bg-accent-500 text-navy-950" : "bg-neutral-100 text-neutral-700")}>
        <Icon className="h-[1.125rem] w-[1.125rem]" />
      </span>
      <p className="mt-4 text-3xl font-semibold tabular-nums tracking-tight text-navy-950"><RollingNumber value={value} /></p>
      <p className="mt-0.5 text-sm text-neutral-600">{label}</p>
    </Card>
  );
  return href ? <Link href={href} className="block h-full rounded-[var(--radius-card)]">{body}</Link> : body;
}
