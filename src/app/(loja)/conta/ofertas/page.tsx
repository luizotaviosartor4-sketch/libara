import type { Metadata } from "next";
import Link from "next/link";
import { ProductPhoto } from "@/app/admin/produtos/parts";
import { Badge, ButtonLink, Card } from "@/components/ui";
import { DealScene } from "@/components/ui/deal-scene";
import { ToastHost } from "@/components/ui/toast-host";
import { Fold } from "@/components/ui/fold";
import { PageHeader } from "@/components/ui/page-header";
import { requireCustomer } from "@/lib/auth/session";
import { deadlineText, isAnswered, isLive, OFFERS, offerText, type OfferSituation } from "@/lib/offers";
import { addressLines } from "@/lib/orders";
import { answeredOffers, isBuyer, loadRules, storeIsOpen } from "@/lib/store-data";
import { createClient } from "@/lib/supabase/server";
import { formatBRL, formatDate } from "@/lib/utils/format";
import { PurchaseTabs } from "../purchase-tabs";
import { OfferControls } from "./controls";

export const metadata: Metadata = { title: "Minhas ofertas", robots: { index: false } };

export default async function MyOffersPage() {
  const session = await requireCustomer();
  const supabase = await createClient();
  const [offers, addresses, open, answered] = await Promise.all([
    supabase.from("v_lot_offers").select("id, product_id, product_name, unit, quantity, unit_price, total, note, answer_quantity, answer_price, answer_total, answer_note, expires_at, situation, order_id, created_at").order("created_at", { ascending: false }).limit(60),
    supabase.from("customer_addresses").select("*").order("is_default_shipping", { ascending: false }).order("created_at"),
    storeIsOpen(), answeredOffers(session),
  ]);
  const failed = offers.error ?? addresses.error;
  if (failed) throw new Error(failed.message);
  const live = offers.data!.filter((o) => isLive(o.situation)), past = offers.data!.filter((o) => !isLive(o.situation));
  const ids = [...new Set(live.map((o) => o.product_id!))];
  // Só o que ainda está à venda aparece no catálogo.
  const [onSale, rules] = await Promise.all([ids.length ? supabase.from("v_catalog").select("id, slug, cover_image, accepts_offers").in("id", ids) : { data: [], error: null }, loadRules(ids)]);
  if (onSale.error) throw new Error(onSale.error.message);
  const products = new Map(onSale.data!.map((p) => [p.id, p]));
  const places = addresses.data!.map((a) => ({ id: a.id, label: a.label, lines: [a.recipient, ...addressLines(a)] }));
  const canBuy = isBuyer(session) && open;
  return (
    <ToastHost><div className="space-y-5">
      <PageHeader title="Minhas ofertas" description="Você diz quanto paga. A LIBARA aceita, recusa ou responde com outro valor." />
      <PurchaseTabs on="offers" answered={answered} />
      {live.length > 0 && (
        <ul className="stagger-list grid gap-3 lg:grid-cols-2">
          {live.map((o) => {
            const s = OFFERS[o.situation as OfferSituation], yes = isAnswered(o.situation), p = products.get(o.product_id);
            const quantity = yes ? o.answer_quantity! : o.quantity!, price = yes ? o.answer_price! : o.unit_price!, resale = rules.get(o.product_id!), text = offerText(quantity, o.unit!, price);
            return (
              <li key={o.id}>
                <Card className="flex h-full flex-col p-4 sm:p-5">
                  <div className="flex gap-3.5">
                    <ProductPhoto path={p?.cover_image ?? null} alt="" className="w-16 shrink-0 rounded-2xl" />
                    <div className="min-w-0 flex-1">
                      <Badge tone={s.tone}>{s.mine}</Badge>
                      <h2 className="mt-1.5 break-words text-sm font-semibold leading-snug text-navy-950">{p ? <Link href={`/loja/${p.slug}`} className="hit hover:underline">{o.product_name}</Link> : o.product_name}</h2>
                    </div>
                  </div>
                  <p className="mt-3 text-2xl font-semibold tabular-nums text-navy-950">{formatBRL(yes ? o.answer_total : o.total)}</p>
                  <p className="text-sm text-neutral-700">{text}</p>
                  {o.situation === "counter" && <p className="mt-1 text-sm text-neutral-600">Você ofereceu {offerText(o.quantity!, o.unit!, o.unit_price!)}.</p>}
                  {yes && o.answer_note && <p className="mt-3 whitespace-pre-line break-words rounded-xl bg-neutral-50 p-3 text-sm text-neutral-900">{o.answer_note}</p>}
                  <p className="mt-2 text-sm font-medium text-neutral-800">{!p ? "Este produto não está mais à venda." : resale?.blocked ? `${resale.blocked}.` : yes ? `${deadlineText(o.expires_at)}. A mercadoria só fica separada quando você fecha.` : `Enviada em ${formatDate(o.created_at)}.`}</p>
                  <div className="mt-auto"><OfferControls id={o.id!} name={o.product_name!} text={text} quantity={quantity} price={price} answered={yes} canClose={canBuy && Boolean(p) && !resale?.blocked} rule={resale?.rule ?? null} again={canBuy && p?.accepts_offers && !resale?.blocked ? `/loja/${p.slug}?oferta=1` : null}
                    addresses={places} recipient={session.customer!.trade_name || session.customer!.legal_name} /></div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      {!offers.data!.length && (
        <Card className="px-6 pb-9 pt-7 text-center">
          <DealScene className="mx-auto w-56" />
          <h2 className="mt-4 text-lg font-semibold text-navy-950">Nenhuma oferta ainda</h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-neutral-600">Achou um lote interessante? Abra o produto e toque em “Fazer uma oferta”.</p>
          <ButtonLink href="/loja" className="mt-5">Ver a loja</ButtonLink>
        </Card>
      )}
      {past.length > 0 && (
        <Fold title="Ofertas anteriores" note={`${past.length} ${past.length === 1 ? "encerrada" : "encerradas"}`} open={!live.length}>
          <ul className="divide-y divide-neutral-100">
            {past.map((o) => {
              const s = OFFERS[o.situation as OfferSituation];
              return (
                <li key={o.id} className="flex items-start justify-between gap-3 py-3.5 text-sm">
                  <span className="min-w-0"><span className="block break-words font-medium text-navy-950">{o.product_name}</span><span className="block text-neutral-600">{offerText(o.answer_quantity ?? o.quantity!, o.unit!, o.answer_price ?? o.unit_price!)} · {formatDate(o.created_at)}</span>
                    {o.answer_note && <span className="mt-1 block break-words text-neutral-800">{o.answer_note}</span>}
                    {o.order_id && <Link href={`/conta/pedidos/${o.order_id}`} className="hit mt-1 inline-block font-medium text-accent-700 hover:underline">Ver pedido</Link>}</span>
                  <span className="shrink-0"><Badge tone={s.tone}>{s.mine}</Badge></span>
                </li>
              );
            })}
          </ul>
        </Fold>
      )}
    </div></ToastHost>
  );
}
