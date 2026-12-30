import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Badge, ButtonLink, Card } from "@/components/ui";
import { PageHeader } from "@/components/ui/page-header";
import { TruckScene } from "@/components/ui/truck-scene";
import { requireCustomer } from "@/lib/auth/session";
import type { OrderStatus } from "@/lib/orders";
import { MY_ORDER } from "@/lib/store";
import { answeredOffers } from "@/lib/store-data";
import { createClient } from "@/lib/supabase/server";
import { formatBRL, formatDate } from "@/lib/utils/format";
import { PurchaseTabs } from "../purchase-tabs";

export const metadata: Metadata = { title: "Meus pedidos", robots: { index: false } };
const PAGE_SIZE = 20;

export default async function MyOrdersPage({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const session = await requireCustomer();
  const page = Math.max(1, Math.trunc(Number((await searchParams).pagina)) || 1);
  const { data, count, error } = await (await createClient()).from("orders").select("id, number, status, total, created_at, order_items(product_name)", { count: "exact" })
    .order("created_at", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (error && error.code !== "PGRST103") throw new Error(error.message);
  const answered = await answeredOffers(session);
  const orders = data ?? [];
  const pages = Math.ceil((count ?? 0) / PAGE_SIZE);
  return (
    <div className="space-y-5">
      <PageHeader title="Meus pedidos" description={count ? `${count} ${count === 1 ? "pedido" : "pedidos"}. Toque para acompanhar ou comprar de novo.` : "Acompanhe suas compras do pedido até a entrega."} />
      <PurchaseTabs on="orders" answered={answered} />
      {orders.length ? (
        <ul className="stagger-list space-y-3">
          {orders.map((o) => {
            const s = MY_ORDER[o.status as OrderStatus];
            const names = o.order_items.map((i) => i.product_name);
            return (
              <li key={o.id}>
                <Link href={`/conta/pedidos/${o.id}`} className="group flex items-center gap-4 rounded-2xl border border-neutral-200/80 bg-white p-4 shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.99]">
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2"><span className="text-lg font-semibold tabular-nums text-navy-950">{formatBRL(o.total)}</span><Badge tone={s.tone}>{s.label}</Badge></span>
                    <span className="mt-1 block truncate text-sm text-neutral-800">{names.slice(0, 2).join(", ")}{names.length > 2 && ` e mais ${names.length - 2}`}</span>
                    <span className="block text-xs text-neutral-600">{o.number} · {formatDate(o.created_at)}</span>
                  </span>
                  <ArrowRight aria-hidden className="h-4 w-4 shrink-0 text-neutral-400 transition group-hover:translate-x-0.5" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <Card className="px-6 pb-9 pt-7 text-center"><TruckScene className="mx-auto w-56" /><h2 className="mt-4 text-lg font-semibold text-navy-950">Nenhum pedido ainda</h2><ButtonLink href="/loja" className="mt-5">Ver a loja</ButtonLink></Card>
      )}
      {pages > 1 && (
        <nav aria-label="Páginas" className="flex items-center justify-center gap-3 text-sm text-neutral-600">
          {page > 1 && <ButtonLink href={`/conta/pedidos?pagina=${page - 1}`} variant="outline" size="sm">Anterior</ButtonLink>}Página {page} de {pages}
          {page < pages && <ButtonLink href={`/conta/pedidos?pagina=${page + 1}`} variant="outline" size="sm">Próxima</ButtonLink>}
        </nav>
      )}
    </div>
  );
}
