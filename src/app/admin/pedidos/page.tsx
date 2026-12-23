import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ClipboardCheck, PackageX, Receipt, TrendingUp, type LucideIcon } from "lucide-react";
import { ButtonLink, Card, FloatingSquares, RollingNumber } from "@/components/ui";
import { SearchBox } from "@/components/ui/search-box";
import { TruckScene } from "@/components/ui/truck-scene";
import { can, requireStaff } from "@/lib/auth/session";
import { searchTerm } from "@/lib/crm/leads";
import { ORDER_SITUATIONS, PAYMENTS, shortBRL, type OrdersSummary } from "@/lib/orders";
import { createClient } from "@/lib/supabase/server";
import { cn, formatBRL, formatDate } from "@/lib/utils/format";
import { Avatar } from "../clientes/parts";
import { FilterSelect } from "../funil/filter-select";
import { OrderBadge, PaymentBadge } from "./parts";

export const metadata: Metadata = { title: "Pedidos e vendas" };

const PAGE_SIZE = 24;
const PATH = "/admin/pedidos";
const options = (o: Record<string, { label: string }>) => Object.entries(o).map(([id, s]) => ({ id, name: s.label }));
const SITUATIONS = options(ORDER_SITUATIONS);
const PAYMENT = options(PAYMENTS);

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff("orders.read");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const q = one("q").slice(0, 80);
  const situation = SITUATIONS.find((f) => f.id === one("situacao"))?.id ?? "";
  const payment = PAYMENT.find((f) => f.id === one("pagamento"))?.id ?? "";
  const seller = /^[0-9a-f-]{36}$/i.test(one("vendedor")) ? one("vendedor") : "";
  const missing = one("falta") === "1";
  const page = Math.max(1, Math.trunc(Number(one("pagina"))) || 1);
  const writes = can(session, "crm.write");
  const supabase = await createClient();
  let list = supabase.from("v_orders").select("id, number, customer_name, situation, status, pickup, payment, total, items_count, missing_count, created_at, confirmed_at, seller_id", { count: "exact" });
  if (situation) list = list.eq("situation", situation);
  if (payment) list = list.eq("payment", payment);
  if (seller) list = list.eq("seller_id", seller);
  if (missing) list = list.gt("missing_count", 0);
  for (const word of searchTerm(q).split("%").filter(Boolean).slice(0, 8)) list = list.like("search", `%${word}%`);
  const [{ data, count, error }, summary, team] = await Promise.all([
    list.order("created_at", { ascending: false }).order("id").range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    supabase.rpc("orders_summary"),
    supabase.from("profiles").select("id, full_name, email").eq("kind", "staff").order("full_name"),
  ]);
  // PGRST103: página além do fim (ex.: link antigo). Mostra vazio em vez de erro.
  if (error && error.code !== "PGRST103") throw new Error(error.message);
  if (summary.error ?? team.error) throw new Error((summary.error ?? team.error)!.message);

  const s = summary.data as unknown as OrdersSummary;
  const items = data ?? [];
  const people = team.data!.map((t) => ({ id: t.id, name: t.full_name || String(t.email) }));
  const person = new Map(people.map((t) => [t.id, t.name]));
  const filtered = Boolean(q || situation || payment || seller || missing);
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const filters = { ...(situation && { situacao: situation }), ...(payment && { pagamento: payment }), ...(seller && { vendedor: seller }), ...(missing && { falta: "1" }) };
  const pageHref = (n: number) => `${PATH}?${new URLSearchParams({ ...filters, ...(q && { q }), pagina: String(n) })}`;
  const shown = count ?? 0;

  return (
    <div className="space-y-5">
      <section className="brand-surface relative overflow-hidden rounded-3xl p-6 text-white shadow-card sm:p-8">
        <FloatingSquares />
        <div className="stagger-list relative">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold leading-tight sm:text-4xl">Pedidos e vendas</h1>
              <p className="mt-1.5 text-sm text-navy-100">{s.total ? `${shown.toLocaleString("pt-BR")} ${shown === 1 ? "pedido" : "pedidos"}${filtered ? (shown === 1 ? " encontrado" : " encontrados") : ""}` : "O pedido vira venda quando você confirma."}</p>
            </div>
            {writes && s.total > 0 && <ButtonLink href="/admin/negociacoes/nova?pedido=1">Novo pedido</ButtonLink>}
          </div>
          {s.total > 0 && (
            <div className="mt-5 grid max-w-4xl grid-cols-2 gap-3 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
              <div className="col-span-2 lg:col-span-1"><SearchBox path={PATH} params={filters} q={q} label="Buscar pedido" placeholder="Cliente, número ou rastreio" /></div>
              <div className="col-span-2 lg:col-span-1"><FilterSelect path={PATH} name="situacao" label="Situação" all="Todas" value={situation} options={SITUATIONS} /></div>
              <FilterSelect path={PATH} name="pagamento" label="Pagamento" all="Todos" value={payment} options={PAYMENT} />
              <FilterSelect path={PATH} name="vendedor" label="Vendedor" all="Todos" value={seller} options={people} />
            </div>
          )}
        </div>
      </section>

      {s.total > 0 && (
        <div className="stagger-list grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile icon={TrendingUp} label="Vendido neste mês" value={s.sales_month_value} money note={`${s.sales_month} ${s.sales_month === 1 ? "venda" : "vendas"}`} />
          <Tile icon={ClipboardCheck} label="Aguardando confirmação" value={s.stages.pending ?? 0} note={s.pending_value ? formatBRL(s.pending_value) : undefined} href="situacao=pending" active={situation === "pending"} alert={Boolean(s.stages.pending)} />
          <Tile icon={Receipt} label="A receber" value={s.open_value} money note={s.overdue ? `${formatBRL(s.overdue_value)} em atraso` : undefined} href={s.overdue ? "pagamento=overdue" : "pagamento=open"} active={Boolean(payment) && payment !== "paid"} alert={s.overdue > 0} />
          <Tile icon={PackageX} label="Sem estoque suficiente" value={s.missing} href="falta=1" active={missing} alert={s.missing > 0} />
        </div>
      )}

      {!items.length ? (
        <Card key={`vazio-${filtered}`} className="overflow-hidden px-6 pb-9 pt-7 text-center">
          <TruckScene className="mx-auto w-56" />
          <div className="stagger-list">
            <h2 className="mt-4 text-lg font-semibold text-navy-950">{filtered || page > 1 ? "Nenhum pedido com esses filtros" : "Faça o primeiro pedido"}</h2>
            <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-600">{filtered || page > 1 ? "Mude a busca ou os filtros." : "Escolha o cliente e os produtos, ou gere o pedido a partir de uma proposta aceita. O estoque é reservado na hora."}</p>
            {filtered || page > 1 ? <ButtonLink href={PATH} variant="outline" className="mt-5">Ver todos</ButtonLink> : writes && <ButtonLink href="/admin/negociacoes/nova?pedido=1" className="mt-5">Novo pedido</ButtonLink>}
          </div>
        </Card>
      ) : (
        <ul key={`${q}-${situation}-${payment}-${seller}-${page}`} className="stagger-list grid grid-cols-1 gap-3 lg:grid-cols-2">
          {items.map((o) => (
            <li key={o.id}>
              <Link href={`${PATH}/${o.id}`} className="group flex h-full items-start gap-4 rounded-2xl border border-neutral-200/80 bg-white p-4 shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98]">
                <Avatar name={o.customer_name} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-2"><h2 className="line-clamp-2 min-w-0 break-words text-sm font-semibold leading-snug text-navy-950">{o.customer_name}</h2><ArrowRight aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400 transition group-hover:translate-x-0.5" /></span>
                  <span className="mt-1 block text-lg font-semibold tabular-nums tracking-tight text-navy-950">{formatBRL(o.total)}</span>
                  <span className="mt-1.5 flex flex-wrap gap-1.5"><OrderBadge value={o.situation} pickup={o.pickup} /><PaymentBadge value={o.payment} /></span>
                  <span className="mt-1.5 block text-xs text-neutral-600">{o.number} · {o.items_count} {o.items_count === 1 ? "produto" : "produtos"}</span>
                  <span className="block text-xs text-neutral-600">{o.confirmed_at ? `Venda em ${formatDate(o.confirmed_at)}` : `Criado em ${formatDate(o.created_at)}`} · {person.get(o.seller_id ?? "") ?? "Sem vendedor"}</span>
                  {o.missing_count > 0 && <span className="mt-0.5 block text-xs font-medium text-amber-800">Falta estoque de {o.missing_count} {o.missing_count === 1 ? "produto" : "produtos"}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label="Páginas" className="flex items-center justify-center gap-3 text-sm text-neutral-600">
          {page > 1 && <ButtonLink href={pageHref(page - 1)} variant="outline" size="sm">Anterior</ButtonLink>}
          Página {page} de {pages}
          {page < pages && <ButtonLink href={pageHref(page + 1)} variant="outline" size="sm">Próxima</ButtonLink>}
        </nav>
      )}
    </div>
  );
}

function Tile({ icon: Icon, label, value, money, note, href, active, alert }: { icon: LucideIcon; label: string; value: number; money?: boolean; note?: string; href?: string; active?: boolean; alert?: boolean }) {
  const body = (
    <Card className={cn("group h-full p-4", href && "transition duration-200 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.97]", active && "ring-2 ring-accent-600")}>
      <span aria-hidden className={cn("grid h-9 w-9 place-items-center rounded-xl transition-transform duration-300 group-hover:-rotate-12", alert ? "bg-accent-500 text-navy-950" : "bg-neutral-100 text-neutral-700")}><Icon className="h-[1.125rem] w-[1.125rem]" /></span>
      <p className={cn("mt-3 font-semibold tabular-nums tracking-tight text-navy-950", money ? "text-2xl leading-9" : "text-3xl")}><RollingNumber value={value} format={money ? shortBRL : undefined} /></p>
      <p className="mt-0.5 text-sm text-neutral-600">{label}</p>
      {note && <p className="mt-0.5 text-xs font-medium tabular-nums text-navy-950">{note}</p>}
    </Card>
  );
  return href ? <Link href={`${PATH}?${href}`} className="block h-full rounded-[var(--radius-card)]">{body}</Link> : body;
}
