import { ResaleNote } from "@/components/store/resale";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { OrderPath } from "@/app/admin/pedidos/parts";
import { ProductPhoto } from "@/app/admin/produtos/parts";
import { Alert, Badge, Card, HeroArt } from "@/components/ui";
import { Confetti } from "@/components/ui/confetti";
import { requireCustomer } from "@/lib/auth/session";
import { whatsappUrl } from "@/lib/crm/leads";
import { addressLines, PAYMENT_METHODS, type Address, type OrderStatus } from "@/lib/orders";
import { formatQty } from "@/lib/products";
import { dayText } from "@/lib/proposals";
import { MY_ORDER } from "@/lib/store";
import { companyInfo, isBuyer, storeIsOpen } from "@/lib/store-data";
import { createClient } from "@/lib/supabase/server";
import { formatBRL, formatDateTime } from "@/lib/utils/format";
import { MyOrderActions } from "./actions-bar";

export const metadata: Metadata = { title: "Pedido", robots: { index: false } };

export default async function MyOrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ novo?: string }> }) {
  const session = await requireCustomer();
  const [{ id }, { novo }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  // As políticas do banco só devolvem pedidos da empresa de quem está logado.
  const [order, items, parcels, company, open] = await Promise.all([
    supabase.from("orders").select("id, number, status, subtotal, discount_total, shipping_total, total, pickup, shipping_address, carrier, tracking_code, customer_notes, cancel_reason, payment_method, payment_terms, delivery_terms, proposal_id, created_at").eq("id", id).maybeSingle(),
    supabase.from("order_items").select("id, product_id, product_name, quantity, unit_price, line_total, resale_rule").eq("order_id", id).order("product_name"),
    supabase.from("receivables").select("id, amount, paid_amount, due_date, status, installment, installments").eq("order_id", id).neq("status", "cancelled").order("installment"),
    companyInfo(), storeIsOpen(),
  ]);
  const failed = [order, items, parcels].find((r) => r.error)?.error;
  if (failed) throw new Error(failed.message);
  const o = order.data;
  if (!o) notFound();
  const products = await supabase.from("v_catalog").select("id, slug, unit, cover_image").in("id", items.data!.map((i) => i.product_id));
  if (products.error) throw new Error(products.error.message);
  const product = new Map(products.data.map((p) => [p.id, p]));

  const status = o.status as OrderStatus;
  const s = MY_ORDER[status];
  const address = addressLines((o.shipping_address ?? {}) as Address);
  const fresh = Boolean(novo) && status === "pending";
  const wa = whatsappUrl(company.whatsapp ?? null);
  const row = "flex justify-between gap-3";

  return (
    <div className="space-y-5">
      <Link href="/conta/pedidos" className="back-link">Voltar para os pedidos</Link>
      <section className="hero">
        <HeroArt />
        {fresh && <Confetti />}
        <div className="stagger-list relative">
          <div className="flex flex-wrap items-center gap-3"><p className="text-sm text-navy-100">Pedido {o.number}</p><Badge tone={s.tone}>{s.label}</Badge></div>
          <h1 className="mt-1.5 pr-10 text-2xl font-bold leading-tight sm:text-3xl">{fresh ? "Pedido enviado!" : status === "ready" ? (o.pickup ? "Pronto para retirar" : "Pronto para sair") : s.label}</h1>
          <p className="mt-1.5 max-w-md text-sm text-navy-100">{s.text}</p>
          <p className="mt-4 text-4xl font-semibold tabular-nums tracking-tight">{formatBRL(o.total)}</p>
          {status !== "cancelled" && <OrderPath status={status} pickup={o.pickup} issue={false} />}
          <div className="mt-6 flex flex-wrap gap-2 [&>*]:grow sm:[&>*]:grow-0">
            <MyOrderActions id={id} canRepeat={isBuyer(session) && open} canCancel={status === "pending" && !o.proposal_id} />
            {wa && <a href={`${wa}?text=${encodeURIComponent(`Olá! Quero falar sobre o pedido ${o.number}.`)}`} target="_blank" rel="noopener noreferrer" className="flex h-12 items-center justify-center gap-2 rounded-xl bg-white/10 px-4 text-sm font-semibold text-white ring-1 ring-inset ring-white/15 transition hover:bg-white/20 active:scale-95"><MessageCircle aria-hidden className="h-[1.125rem] w-[1.125rem]" />Falar com a LIBARA</a>}
          </div>
        </div>
      </section>
      {status === "cancelled" && o.cancel_reason && <Alert tone="warning" title="Pedido cancelado">{o.cancel_reason}</Alert>}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card className="min-w-0 p-5">
          <h2 className="font-semibold text-navy-950">{items.data!.length === 1 ? "1 produto" : `${items.data!.length} produtos`}</h2>
          <ul className="divide-y divide-neutral-100">
            {items.data!.map((i) => {
              const p = product.get(i.product_id);
              return (
                <li key={i.id} className="flex items-start gap-3 py-4 text-sm">
                  <ProductPhoto path={p?.cover_image ?? null} alt="" className="w-14 shrink-0 rounded-xl" />
                  <div className="min-w-0 flex-1">
                    <p className="break-words font-medium text-navy-950">{p?.slug ? <Link href={`/loja/${p.slug}`} className="hover:underline">{i.product_name}</Link> : i.product_name}</p>
                    <p className="mt-0.5 flex flex-wrap justify-between gap-x-3 tabular-nums text-neutral-600"><span>{formatQty(i.quantity, p?.unit ?? "un")} × {formatBRL(i.unit_price)}</span><span className="font-semibold text-navy-950">{formatBRL(i.line_total)}</span></p>
                    {i.resale_rule && <ResaleNote rule={i.resale_rule} className="mt-1.5 text-xs" />}
                  </div>
                </li>
              );
            })}
          </ul>
          <dl className="space-y-2 border-t border-neutral-100 pt-4 text-sm">
            {o.discount_total > 0 && <div className={row}><dt className="text-neutral-600">Desconto</dt><dd className="tabular-nums text-accent-700">−{formatBRL(o.discount_total)}</dd></div>}
            {!o.pickup && <div className={row}><dt className="text-neutral-600">Frete</dt><dd className="tabular-nums text-neutral-900">{o.shipping_total > 0 ? formatBRL(o.shipping_total) : status === "pending" ? "A combinar" : "Sem custo"}</dd></div>}
            <div className={`${row} items-end`}><dt className="text-neutral-600">Total</dt><dd className="text-xl font-semibold tabular-nums text-navy-950">{formatBRL(o.total)}</dd></div>
          </dl>
          {o.customer_notes && <p className="mt-4 whitespace-pre-line break-words border-t border-neutral-100 pt-4 text-sm text-neutral-800"><span className="block text-neutral-600">Observações</span>{o.customer_notes}</p>}
        </Card>
        <div className="space-y-5">
          <Card className="p-5 text-sm">
            <h2 className="text-base font-semibold text-navy-950">Pagamento</h2>
            {parcels.data!.length ? (
              <ul className="mt-2 divide-y divide-neutral-100">{parcels.data!.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2.5"><span><span className="block font-semibold tabular-nums text-navy-950">{formatBRL(p.amount)}</span><span className="text-neutral-600">{p.installments > 1 && `${p.installment} de ${p.installments} · `}vence {dayText(p.due_date)}</span></span>{p.status === "paid" ? <Badge tone="green">Paga</Badge> : <Badge>Em aberto</Badge>}</li>
              ))}</ul>
            ) : <p className="mt-2 text-neutral-600">{status === "pending" ? "A LIBARA combina com você antes de confirmar." : "Combinado com a equipe."}{o.payment_terms && ` Seu prazo: ${o.payment_terms}.`}</p>}
            {o.payment_method && <p className="mt-2 text-neutral-600">Forma: {PAYMENT_METHODS[o.payment_method]}</p>}
          </Card>
          <Card className="p-5 text-sm">
            <h2 className="text-base font-semibold text-navy-950">Entrega</h2>
            <div className="mt-2 break-words text-neutral-800">{o.pickup ? <p>Você retira na LIBARA.{company.address && ` ${company.address}`}</p> : address.length ? address.map((l) => <p key={l}>{l}</p>) : <p>A combinar com a equipe.</p>}</div>
            {o.carrier && <p className="mt-2 text-neutral-600">Quem leva: <span className="text-neutral-900">{o.carrier}</span></p>}
            {o.tracking_code && <p className="text-neutral-600">Rastreio: <span className="select-all break-all text-neutral-900">{o.tracking_code}</span></p>}
          </Card>
          <p className="px-1 text-xs text-neutral-600">Pedido feito em {formatDateTime(o.created_at)}</p>
        </div>
      </div>
    </div>
  );
}
