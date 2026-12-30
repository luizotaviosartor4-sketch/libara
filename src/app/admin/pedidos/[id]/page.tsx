import { ResaleNote } from "@/components/store/resale";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert, Card, HeroArt } from "@/components/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { whatsappUrl } from "@/lib/crm/leads";
import { addressLines, orderMessage, PAYMENT_METHODS, situationLabel, type Address, type OrderSituation, type OrderStatus } from "@/lib/orders";
import { formatPercent, formatQty, grossMargin } from "@/lib/products";
import { createClient } from "@/lib/supabase/server";
import { formatBRL, formatDateTime } from "@/lib/utils/format";
import { ProposalDocument } from "../../negociacoes/[id]/document";
import { seesCost } from "../../produtos/access";
import { ProductPhoto } from "../../produtos/parts";
import { OrderBadge, OrderPath, PaymentBadge } from "../parts";
import { DeliveryCard, NoteForm, OrderControls, PaymentCard, ReserveButton, ShippingCard } from "./controls";

const UUID = /^[0-9a-f-]{36}$/i;
/** O navegador usa o título como nome do PDF. */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!UUID.test(id)) return { title: "Pedido" };
  const { data } = await (await createClient()).from("v_orders").select("number").eq("id", id).maybeSingle();
  return { title: data ? `Pedido ${data.number}` : "Pedido" };
}

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff("orders.read");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const supabase = await createClient();
  const cost = seesCost(session);
  const seesCustomer = can(session, "customers.read");
  const [order, items, reserved, parcels, history, notes, team, company, costs] = await Promise.all([
    supabase.from("v_orders").select("*").eq("id", id).maybeSingle(),
    supabase.from("order_items").select("id, product_id, sku, product_name, quantity, unit_list_price, unit_price, line_total, resale_rule, products(unit)").eq("order_id", id).order("product_name"),
    supabase.from("stock_reservations").select("product_id, quantity").eq("order_id", id).eq("status", "active"),
    supabase.from("receivables").select("id, amount, paid_amount, due_date, status, installment, installments, paid_at").eq("order_id", id).order("installment"),
    supabase.from("order_status_history").select("id, from_status, to_status, changed_by, note, created_at").eq("order_id", id).order("created_at"),
    supabase.from("order_notes").select("id, kind, note, created_by, created_at").eq("order_id", id).order("created_at"),
    supabase.from("profiles").select("id, full_name, email").eq("kind", "staff"),
    supabase.from("settings").select("value").eq("key", "company").maybeSingle(),
    cost ? supabase.from("order_item_costs").select("order_item_id, unit_cost, order_items!inner(order_id)").eq("order_items.order_id", id) : { data: [], error: null },
  ]);
  const failed = [order, items, reserved, parcels, history, notes, team, company, costs].find((r) => r.error)?.error;
  if (failed) throw new Error(failed.message);
  const o = order.data;
  if (!o) notFound();
  const [covers, customer, deal] = await Promise.all([
    can(session, "products.read") ? supabase.from("v_products").select("id, cover").in("id", items.data!.map((i) => i.product_id)) : { data: [], error: null },
    seesCustomer ? supabase.from("customers").select("status, document").eq("id", o.customer_id).maybeSingle() : { data: null, error: null },
    o.opportunity_id ? supabase.from("opportunities").select("sdr_id").eq("id", o.opportunity_id).maybeSingle() : { data: null, error: null },
  ]);
  if (deal.error) throw new Error(deal.error.message);
  const sdr = deal.data?.sdr_id;
  if (covers.error ?? customer.error) throw new Error((covers.error ?? customer.error)!.message);

  const status = o.status as OrderStatus;
  const cancelled = status === "cancelled";
  const issue = o.situation === "issue";
  const person = new Map(team.data!.map((t) => [t.id, t.full_name || String(t.email)]));
  // Pedido sem proposta foi feito pelo lojista na loja.
  const fromStore = !o.proposal_id;
  const who = (user: string | null) => person.get(user ?? "") ?? (user && fromStore ? "Cliente" : "Sistema");
  const cover = new Map(covers.data!.map((x) => [x.id, x.cover]));
  const held = new Map<string, number>();
  for (const r of reserved.data!) held.set(r.product_id, (held.get(r.product_id) ?? 0) + r.quantity);
  const waiting = status === "pending" || status === "confirmed" || status === "picking" || status === "ready";
  const rows = items.data!.map((i) => ({ id: i.id, productId: i.product_id, name: i.product_name, sku: i.sku, unit: i.products?.unit ?? "un", quantity: i.quantity, price: i.unit_price, list: i.unit_list_price, total: i.line_total, rule: i.resale_rule, missing: waiting ? Math.max(0, i.quantity - (held.get(i.product_id) ?? 0)) : 0 }));
  const unitCost = new Map(costs.data!.map((c) => [c.order_item_id, c.unit_cost]));
  const itemsTotal = rows.reduce((n, r) => n + r.total, 0);
  const margin = !cancelled && rows.length > 0 && rows.every((r) => unitCost.has(r.id)) ? grossMargin(itemsTotal, rows.reduce((n, r) => n + unitCost.get(r.id)! * r.quantity, 0)) : null;
  const info = (company.data?.value ?? {}) as Record<string, string | undefined>;
  const address = (o.shipping_address ?? {}) as Address;
  const installments = parcels.data!.map((p) => ({ id: p.id, due_date: p.due_date, amount: p.amount, paid: p.paid_amount, open: p.status === "open" || p.status === "partial" ? p.amount - p.paid_amount : 0, status: p.status, label: p.installments > 1 ? `Parcela ${p.installment} de ${p.installments}` : "Parcela única", paidAt: p.paid_at }));
  const message = orderMessage({ number: o.number, contact: o.contact_name, company: info.name || "LIBARA", status, pickup: o.pickup, total: o.total, items: rows.map((r) => ({ name: r.name, quantity: formatQty(r.quantity, r.unit) })), carrier: o.carrier, tracking: o.tracking_code, installments });
  const canSell = can(session, "sales.write");
  const canMove = can(session, "orders.write");
  const pendingCustomer = customer.data?.status === "pending";
  const events = [
    // Na retirada, "enviado" é só a baixa do estoque: não interessa ao histórico.
    ...history.data!.filter((h) => !(o.pickup && h.to_status === "shipped")).map((h) => ({ key: `h${h.id}`, at: h.created_at, by: h.changed_by, title: h.from_status === null ? "Pedido criado" : h.to_status === "confirmed" && h.from_status === "pending" ? "Venda confirmada" : situationLabel(h.to_status as OrderSituation, o.pickup), text: h.note })),
    ...notes.data!.map((n) => ({ key: n.id, at: n.created_at, by: n.created_by, title: n.kind === "issue" ? "Ocorrência" : n.kind === "solved" ? "Ocorrência resolvida" : "Anotação", text: n.note })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <>
      <div className="space-y-5 print:hidden">
        <Link href="/admin/pedidos" className="back-link">Voltar para os pedidos</Link>
        <section className="hero">
          <HeroArt />
          <div className="stagger-list relative">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5"><p className="text-sm text-navy-100">Pedido {o.number}</p><OrderBadge value={o.situation} pickup={o.pickup} /><PaymentBadge value={o.payment} /></div>
            <h1 className="mt-1.5 break-words text-2xl font-bold leading-tight sm:text-3xl">{seesCustomer ? <Link href={`/admin/clientes/${o.customer_id}`} className="hover:underline">{o.customer_name}</Link> : o.customer_name}</h1>
            <p className="mt-4 text-4xl font-semibold tabular-nums tracking-tight">{formatBRL(o.total)}</p>
            <p className="mt-1 text-sm text-navy-100">{o.seller_id ? `${sdr ? "Closer" : "Vendedor"}: ${who(o.seller_id)}` : "Sem vendedor"}{sdr && ` · SDR: ${who(sdr)}`}{o.proposal_id && can(session, "sales.write") && <> · <Link href={`/admin/negociacoes/${o.proposal_id}`} className="whitespace-nowrap underline underline-offset-2">Proposta {o.proposal_number}</Link></>}</p>
            {!cancelled && <OrderPath status={status} pickup={o.pickup} issue={issue} />}
            <OrderControls order={{ id, number: o.number, party: o.customer_name, status, pickup: o.pickup, hasAddress: Boolean(address.street), issue: issue ? o.issue_reason ?? "Sem detalhes" : null, carrier: o.carrier, tracking: o.tracking_code }}
              total={o.total} terms={o.payment_terms} canSell={canSell} canMove={canMove} blocked={pendingCustomer} whatsapp={whatsappUrl(o.customer_phone)} message={message} />
          </div>
        </section>

        {issue && <Alert tone="error" title="Ocorrência em aberto">{o.issue_reason}</Alert>}
        {cancelled && <Alert tone="warning" title="Pedido cancelado">{o.cancel_reason}{Number(o.paid_total) > 0 && ` O cliente já tinha pago ${formatBRL(o.paid_total)}: combine a devolução com ele.`}</Alert>}
        {status === "pending" && pendingCustomer && <Alert tone="warning" title="Cadastro aguardando aprovação">Aprove o cliente em Clientes para poder confirmar a venda. <Link href={`/admin/clientes/${o.customer_id}`} className="font-medium underline">Abrir cliente</Link></Alert>}
        {status === "pending" && !pendingCustomer && <Alert tone="info" title={fromStore ? "Pedido feito na loja" : "Ainda não é venda"}>{fromStore ? "Combine o frete e o pagamento com o lojista e confirme a venda. O estoque já está reservado." : "Só entra no faturamento quando você confirma. O estoque disponível já está reservado."}</Alert>}
        {o.missing_count > 0 && <Alert tone="warning" title={`Falta mercadoria de ${o.missing_count} ${o.missing_count === 1 ? "produto" : "produtos"}`}><span className="block">Quando a mercadoria entrar no estoque, reserve para este pedido.</span>{(canSell || canMove) && <ReserveButton id={id} />}</Alert>}

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_1fr]">
            <Card className="min-w-0 p-5">
              <h2 className="font-semibold text-navy-950">{rows.length === 1 ? "1 produto" : `${rows.length} produtos`}</h2>
              <ul className="divide-y divide-neutral-100">
                {rows.map((r) => (
                  <li key={r.id} className="animate-enter flex items-start gap-3 py-4 text-sm">
                    <ProductPhoto path={cover.get(r.productId) ?? null} alt="" className="w-14 shrink-0 rounded-xl" />
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-medium text-navy-950">{r.name}</p>
                      <p className="tabular-nums text-neutral-600">{formatQty(r.quantity, r.unit)} × {r.list > r.price && <s className="text-neutral-500">{formatBRL(r.list)}</s>} {formatBRL(r.price)}</p>
                      <p className="text-xs text-neutral-600">{r.sku}</p>
                      {r.rule && <ResaleNote rule={r.rule} className="mt-1.5 text-xs" />}
                      {r.missing > 0 && <p className="text-xs font-medium text-amber-800">{r.missing < r.quantity ? `Reservado em parte: faltam ${formatQty(r.missing, r.unit)}` : "Nada reservado: sem estoque"}</p>}
                    </div>
                    <p className="shrink-0 font-semibold tabular-nums text-navy-950">{formatBRL(r.total)}</p>
                  </li>
                ))}
              </ul>
              <dl className="space-y-2 border-t border-neutral-100 pt-4 text-sm">
                {o.discount_total > 0 && <Line label="Desconto">−{formatBRL(o.discount_total)}</Line>}
                {o.shipping_total > 0 && <Line label="Frete">{formatBRL(o.shipping_total)}</Line>}
                {margin !== null && <Line label="Margem bruta"><span className={margin < 0 ? "text-red-700" : undefined}>{formatPercent(margin)}</span></Line>}
                <div className="flex items-end justify-between gap-3 pt-1"><dt className="text-neutral-600">Total</dt><dd className="text-xl font-semibold tabular-nums text-navy-950">{formatBRL(o.total)}</dd></div>
              </dl>
              {rows.some((r) => r.rule) && <p className="mt-4 border-t border-neutral-100 pt-4 text-sm text-neutral-800">{o.resale_accepted_at ? `O lojista aceitou a regra de revenda em ${formatDateTime(o.resale_accepted_at)}.` : "O lojista não marcou o aceite da regra de revenda, porque a equipe fez este pedido. Avise antes de entregar: a regra também sai no comprovante."}</p>}
              {o.customer_notes && <p className="mt-4 whitespace-pre-line break-words border-t border-neutral-100 pt-4 text-sm text-neutral-800"><span className="block text-neutral-600">Observações</span>{o.customer_notes}</p>}
            </Card>
          {/* No celular, pagamento e entrega vêm antes do histórico. */}
          <div className="space-y-5 lg:row-span-2">
            <PaymentCard installments={installments} method={o.payment_method && PAYMENT_METHODS[o.payment_method]} terms={o.payment_terms} canReceive={can(session, "finance.write") && !cancelled} confirmed={Boolean(o.confirmed_at)} />
            <DeliveryCard id={id} pickup={o.pickup} address={address} lines={addressLines(address)} contact={o.contact_name ?? ""} terms={o.delivery_terms} carrier={o.carrier} tracking={o.tracking_code} canEdit={waiting && (canSell || canMove)} />
            {fromStore && status === "pending" && canSell && !o.pickup && <ShippingCard id={id} amount={o.shipping_total ?? 0} />}
          </div>
            <Card className="min-w-0 p-5">
              <h2 className="font-semibold text-navy-950">Histórico</h2>
              {(canSell || canMove || can(session, "finance.write")) && <NoteForm id={id} />}
              <ol className="mt-2 divide-y divide-neutral-100 text-sm">
                {events.map((e) => (
                  <li key={e.key} className="animate-enter py-3"><p className="font-medium text-navy-950">{e.title}</p>{e.text && <p className="whitespace-pre-line break-words text-neutral-800">{e.text}</p>}<p className="text-xs text-neutral-600">{formatDateTime(e.at)} · {who(e.by)}</p></li>
                ))}
              </ol>
            </Card>
        </div>
      </div>
      <ProposalDocument title={`Pedido ${o.number}`} receipt company={info} p={{ number: o.number, party: o.customer_name, contact: o.contact_name, document: customer.data?.document ?? null, phone: o.customer_phone, draft: false, date: o.confirmed_at ?? o.created_at, validUntil: null, items: rows,
        discount: o.subtotal ? (o.discount_total / o.subtotal) * 100 : 0, listTotal: o.subtotal, itemsTotal: o.subtotal - o.discount_total, shipping: o.shipping_total, total: o.total,
        payment: installments.length ? [o.payment_method && PAYMENT_METHODS[o.payment_method], ...installments.map((i) => `${i.due_date.split("-").reverse().join("/")}: ${formatBRL(i.amount)}`)].filter(Boolean).join("\n") : o.payment_terms,
        delivery: o.pickup ? "O cliente retira" : [...addressLines(address), o.delivery_terms].filter(Boolean).join("\n") || null, conditions: o.customer_notes }} />
    </>
  );
}

const Line = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="flex justify-between gap-3"><dt className="text-neutral-600">{label}</dt><dd className="font-medium tabular-nums text-neutral-900">{children}</dd></div>;
