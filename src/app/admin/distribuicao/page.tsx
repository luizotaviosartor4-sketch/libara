import type { Metadata } from "next";
import Link from "next/link";
import { CircleAlert, ClipboardList, House, PackageCheck, PackageOpen, Truck } from "lucide-react";
import { ButtonLink, Card, FloatingSquares, RollingNumber } from "@/components/ui";
import { SearchBox } from "@/components/ui/search-box";
import { TruckScene } from "@/components/ui/truck-scene";
import { can, requireStaff } from "@/lib/auth/session";
import { searchTerm } from "@/lib/crm/leads";
import { ORDER_SITUATIONS, type Address, type OrdersSummary, type OrderSituation, type OrderStatus } from "@/lib/orders";
import { formatQty } from "@/lib/products";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils/format";
import { Board, type BoardOrder } from "./board";

export const metadata: Metadata = { title: "Distribuição" };

const PATH = "/admin/distribuicao";
const LIMIT = 60;
const STAGES = [
  { id: "confirmed", icon: ClipboardList }, { id: "picking", icon: PackageOpen }, { id: "ready", icon: PackageCheck },
  { id: "shipped", icon: Truck }, { id: "delivered", icon: House }, { id: "issue", icon: CircleAlert },
] as const;
type Stage = (typeof STAGES)[number]["id"];
const EMPTY: Record<Stage, string> = {
  confirmed: "Vendas confirmadas aparecem aqui para separar.", picking: "Nenhum pedido sendo separado agora.", ready: "Nenhum pedido esperando para sair.",
  shipped: "Nenhum pedido a caminho.", delivered: "As entregas concluídas aparecem aqui.", issue: "Nenhuma ocorrência em aberto.",
};

export default async function DistributionPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff("orders.read");
  const sp = await searchParams;
  const q = (typeof sp.q === "string" ? sp.q : "").trim().slice(0, 80);
  const supabase = await createClient();
  const summary = await supabase.rpc("orders_summary");
  if (summary.error) throw new Error(summary.error.message);
  const count = (summary.data as unknown as OrdersSummary).stages;
  // Sem escolha: a primeira etapa com trabalho a fazer, começando pelas ocorrências.
  const order: Stage[] = ["issue", "confirmed", "picking", "ready", "shipped"];
  const stage = STAGES.find((s) => s.id === sp.etapa)?.id ?? order.find((s) => count[s]) ?? "confirmed";
  const active = order.reduce((n, s) => n + (count[s] ?? 0), 0);

  let list = supabase.from("v_orders").select("id, number, customer_name, status, pickup, issue_reason, missing_count, shipping_address, carrier, tracking_code, confirmed_at, shipped_at, delivered_at", { count: "exact" }).eq("situation", stage);
  for (const word of searchTerm(q).split("%").filter(Boolean).slice(0, 8)) list = list.like("search", `%${word}%`);
  // Fila: quem comprou primeiro, sai primeiro. Entregues: o mais recente em cima.
  const orders = await (stage === "delivered" ? list.order("delivered_at", { ascending: false }) : list.order("confirmed_at")).order("id").limit(LIMIT);
  if (orders.error) throw new Error(orders.error.message);
  const items = orders.data.length ? await supabase.from("order_items").select("order_id, product_name, quantity, products(unit)").in("order_id", orders.data.map((o) => o.id)).order("product_name") : { data: [], error: null };
  if (items.error) throw new Error(items.error.message);

  const cards = orders.data.map((o): BoardOrder => {
    const a = (o.shipping_address ?? {}) as Address;
    return { id: o.id, number: o.number, party: o.customer_name, status: o.status as OrderStatus, pickup: o.pickup, hasAddress: Boolean(a.street), issue: stage === "issue" ? o.issue_reason ?? "Sem detalhes" : null, carrier: o.carrier, tracking: o.tracking_code,
      missing: o.missing_count, place: o.pickup ? "O cliente retira" : a.street ? `${a.district}, ${a.city}/${a.state}` : null, since: (stage === "delivered" ? o.delivered_at : stage === "shipped" ? o.shipped_at : o.confirmed_at) ?? "",
      items: items.data!.filter((i) => i.order_id === o.id).map((i) => `${formatQty(i.quantity, i.products?.unit ?? "un")} de ${i.product_name}`) };
  });

  return (
    <div className="space-y-5">
      <section className="brand-surface relative overflow-hidden rounded-3xl p-6 text-white shadow-card sm:p-8">
        <FloatingSquares />
        <div className="stagger-list relative">
          <h1 className="text-3xl font-bold leading-tight sm:text-4xl">Distribuição</h1>
          <p className="mt-1.5 text-sm text-navy-100">{active ? `${active} ${active === 1 ? "pedido em andamento" : "pedidos em andamento"}` : "Nenhum pedido em andamento"}</p>
          <nav aria-label="Etapas" className="mt-5 grid grid-cols-3 gap-2 lg:grid-cols-6">
            {STAGES.map(({ id, icon: Icon }) => (
              <Link key={id} href={`${PATH}?${new URLSearchParams({ etapa: id, ...(q && { q }) })}`} scroll={false} aria-current={id === stage ? "page" : undefined}
                className={cn("group rounded-2xl p-3 transition duration-200 active:scale-95", id === stage ? "bg-accent-500 text-navy-950" : "bg-white/10 text-white ring-1 ring-inset ring-white/10 hover:bg-white/15")}>
                <span className="flex items-center justify-between gap-1"><Icon aria-hidden className={cn("h-[1.125rem] w-[1.125rem] transition-transform duration-300 group-hover:-rotate-12", id === "issue" && Boolean(count.issue) && id !== stage && "text-red-300")} /><span className="text-2xl font-semibold tabular-nums tracking-tight"><RollingNumber value={count[id] ?? 0} /></span></span>
                <span className="mt-1.5 block text-xs font-medium leading-tight">{ORDER_SITUATIONS[id as OrderSituation].label}</span>
              </Link>
            ))}
          </nav>
          <div className="mt-4 max-w-xl"><SearchBox path={PATH} params={{ etapa: stage }} q={q} label="Buscar nesta etapa" placeholder="Cliente, número ou rastreio" /></div>
        </div>
      </section>
      <Board stage={stage} orders={cards} canMove={can(session, "orders.write")} />
      {!cards.length && (
        <Card key={`${stage}-${q}`} className="overflow-hidden px-6 pb-9 pt-7 text-center">
          <TruckScene className="mx-auto w-56" />
          <div className="stagger-list">
            <h2 className="mt-4 text-lg font-semibold text-navy-950">{q ? "Nenhum pedido encontrado nesta etapa" : "Tudo em dia por aqui"}</h2>
            <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-600">{q ? "Mude a busca ou escolha outra etapa." : EMPTY[stage]}</p>
            <ButtonLink href={q ? `${PATH}?etapa=${stage}` : "/admin/pedidos"} variant="outline" className="mt-5">{q ? "Limpar busca" : "Ver pedidos"}</ButtonLink>
          </div>
        </Card>
      )}
      {(orders.count ?? 0) > LIMIT && <p className="text-center text-sm text-neutral-600">Mostrando {LIMIT} de {orders.count}. Use a busca para achar os outros.</p>}
    </div>
  );
}
