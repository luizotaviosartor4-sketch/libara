import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, buttonClass, Card, HeroArt } from "@/components/ui";
import { CountTabs } from "@/components/ui/count-tabs";
import { DealScene } from "@/components/ui/deal-scene";
import { ToastHost } from "@/components/ui/toast-host";
import { can, requireStaff } from "@/lib/auth/session";
import { waLink } from "@/lib/crm/scripts";
import { whatsappUrl } from "@/lib/crm/leads";
import { env } from "@/lib/env";
import { belowStore, deadlineText, isAnswered, isLive, offerMessage, OFFERS, offerText, type OfferSituation } from "@/lib/offers";
import { formatPercent, formatQty, grossMargin } from "@/lib/products";
import { createClient } from "@/lib/supabase/server";
import { cn, formatBRL, formatDateTime } from "@/lib/utils/format";
import { Avatar } from "../../clientes/parts";
import { DealTabs } from "../parts";
import { OfferAnswer } from "./controls";

export const metadata: Metadata = { title: "Ofertas da loja" };
const PATH = "/admin/negociacoes/ofertas", PAGE_SIZE = 20;
const GROUPS = { open: { label: "Para responder", in: ["open"] }, waiting: { label: "Com o lojista", in: ["accepted", "counter"] }, done: { label: "Encerradas", in: ["closed", "refused", "expired", "withdrawn"] } } as const;
type Group = keyof typeof GROUPS;

export default async function StoreOffersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff("sales.write");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? sp[k].trim() : "");
  const id = /^[0-9a-f-]{36}$/i.test(one("oferta")) ? one("oferta") : "", lot = /^[0-9a-f-]{36}$/i.test(one("lote")) ? one("lote") : "";
  const page = Math.max(1, Math.trunc(Number(one("pagina"))) || 1);
  const supabase = await createClient();
  const count = async (g: Group) => {
    let q = supabase.from("v_lot_offers").select("id", { count: "exact", head: true }).in("situation", [...GROUPS[g].in]);
    if (lot) q = q.eq("lot_id", lot);
    const { count, error } = await q;
    if (error) throw new Error(error.message);
    return count ?? 0;
  };
  const [open, waiting, done] = await Promise.all([count("open"), count("waiting"), count("done")]);
  const counts: Record<Group, number> = { open, waiting, done };
  const asked = one("ver");
  const group: Group = Object.hasOwn(GROUPS, asked) ? (asked as Group) : open || !waiting ? "open" : "waiting";
  let list = supabase.from("v_lot_offers").select("*", { count: "exact" });
  if (id) list = list.eq("id", id);
  else {
    list = list.in("situation", [...GROUPS[group].in]);
    if (lot) list = list.eq("lot_id", lot);
  }
  // Para responder: quem espera há mais tempo vem primeiro.
  const { data, count: shown, error } = await list.order("created_at", { ascending: group === "open" }).order("id").range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (error && error.code !== "PGRST103") throw new Error(error.message);
  const items = data ?? [];
  const pages = id ? 1 : Math.max(1, Math.ceil((shown ?? 0) / PAGE_SIZE));
  const href = (g: Group, n = 1) => `${PATH}?${new URLSearchParams({ ver: g, ...(lot && { lote: lot }), ...(n > 1 && { pagina: String(n) }) })}`;
  const url = `${env.siteUrl}/conta/ofertas`;

  return (
    <ToastHost><div className="space-y-5">
      <section className="hero">
        <HeroArt />
        <div className="stagger-list relative">
          <h1 className="text-3xl font-bold leading-tight sm:text-4xl">Ofertas da loja</h1>
          <p className="mt-1.5 max-w-xl text-sm text-navy-100">O lojista diz quanto paga em um lote. Você aceita, recusa ou responde com outro valor.</p>
          <DealTabs on="offers" offers={open} />
        </div>
      </section>
      <CountTabs label="Situação das ofertas" tabs={(Object.keys(GROUPS) as Group[]).map((g) => ({ label: GROUPS[g].label, value: counts[g], href: href(g), on: !id && g === group, alert: g === "open" }))} />
      {(id || lot) && <p className="flex flex-wrap items-center justify-between gap-2 text-sm text-neutral-700">{id ? "Mostrando uma oferta." : "Mostrando as ofertas de um lote."}<Link href={PATH} className={buttonClass("outline", "sm")}>Ver todas</Link></p>}
      {!items.length ? (
        <Card className="px-6 pb-9 pt-7 text-center">
          <DealScene className="mx-auto w-56" />
          <h2 className="mt-4 text-lg font-semibold text-navy-950">{group === "open" ? "Nenhuma oferta para responder" : group === "waiting" ? "Nenhuma resposta esperando o lojista" : "Nenhuma oferta encerrada"}</h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-neutral-600">As ofertas chegam dos lotes que estão na loja. Você recebe um aviso a cada uma.</p>
          <ButtonLink href="/admin/lotes" variant="outline" className="mt-5">Ver os lotes</ButtonLink>
        </Card>
      ) : (
        <ul key={`${group}-${page}-${id}`} className="stagger-list grid gap-3 lg:grid-cols-2">
          {items.map((o) => {
            const situation = o.situation as OfferSituation, s = OFFERS[situation], yes = isAnswered(situation);
            const price = yes ? o.answer_price! : o.unit_price!, margin = grossMargin(price, o.cost);
            const message = situation === "refused" || yes ? offerMessage({ situation, contact: o.contact_name, product: o.product_name!, unit: o.unit!, quantity: o.quantity!, price: o.unit_price!, answerQuantity: o.answer_quantity, answerPrice: o.answer_price, note: o.answer_note, deadline: deadlineText(o.expires_at), url }) : null;
            const wa = message && waLink(whatsappUrl(o.customer_phone) ?? "https://wa.me/", message);
            return (
              <li key={o.id}>
                <Card className="flex h-full flex-col p-4 sm:p-5">
                  <div className="flex items-start gap-3.5">
                    <Avatar name={o.customer_name ?? "?"} side="buyer" />
                    <div className="min-w-0 flex-1">
                      <Badge tone={s.tone}>{s.team}</Badge>
                      <h2 className="mt-1.5 break-words text-sm font-semibold leading-snug text-navy-950">{o.customer_name && can(session, "customers.read") ? <Link href={`/admin/clientes/${o.customer_id}`} className="hit hover:underline">{o.customer_name}</Link> : o.customer_name}</h2>
                      <p className="mt-0.5 break-words text-sm text-neutral-700">{o.lot_id ? <Link href={`/admin/lotes/${o.lot_id}`} className="hit hover:underline">{o.product_name}</Link> : o.product_name}</p>
                    </div>
                  </div>
                  <p className="mt-3 text-2xl font-semibold tabular-nums text-navy-950">{formatBRL(yes ? o.answer_total : o.total)}</p>
                  <p className="text-sm text-neutral-800">{offerText(yes ? o.answer_quantity! : o.quantity!, o.unit!, price)}</p>
                  {situation === "counter" && <p className="text-sm text-neutral-600">Ele ofereceu {offerText(o.quantity!, o.unit!, o.unit_price!)}.</p>}
                  {isLive(situation) && (
                    <p className={cn("mt-1 text-sm", margin !== null && margin <= 0 ? "font-medium text-red-700" : "text-neutral-600")}>
                      {[belowStore(o.list_price!, price), margin !== null && (margin <= 0 ? "sem lucro" : `margem de ${formatPercent(margin)}`), o.available !== null && `${formatQty(o.available, o.unit!)} no lote`].filter(Boolean).join(" · ")}
                    </p>
                  )}
                  {o.note && <p className="mt-3 whitespace-pre-line break-words rounded-xl bg-neutral-50 p-3 text-sm text-neutral-900">“{o.note}”</p>}
                  {!yes && o.answer_note && <p className="mt-3 whitespace-pre-line break-words text-sm text-neutral-800">Resposta: {o.answer_note}</p>}
                  <p className="mt-2 text-xs text-neutral-600">{yes ? `${deadlineText(o.expires_at)} · falta o lojista confirmar` : `Recebida em ${formatDateTime(o.created_at)}`}</p>
                  <div className="mt-auto">
                    {isLive(situation) && (o.lot_id
                      ? <OfferAnswer whatsapp={wa} offer={{ id: o.id!, answered: yes, customer: o.customer_name ?? "", product: o.product_name!, unit: o.unit!, list: o.list_price!, quantity: o.quantity!, price: o.unit_price!, answerQuantity: o.answer_quantity, answerPrice: o.answer_price, answerNote: o.answer_note, cost: o.cost, supplierMin: o.supplier_min, available: o.available }} />
                      : <p className="mt-3 text-sm text-neutral-700">Este produto não está mais ligado a um lote.</p>)}
                    {situation === "refused" && wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={buttonClass("outline", "sm", "mt-3")}>Avisar no WhatsApp</a>}
                    {o.order_id && can(session, "orders.read") && <Link href={`/admin/pedidos/${o.order_id}`} className={buttonClass("outline", "sm", "mt-3")}>Ver pedido</Link>}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label="Páginas" className="flex items-center justify-center gap-3 text-sm text-neutral-600">
          {page > 1 && <ButtonLink href={href(group, page - 1)} variant="outline" size="sm">Anterior</ButtonLink>}Página {page} de {pages}
          {page < pages && <ButtonLink href={href(group, page + 1)} variant="outline" size="sm">Próxima</ButtonLink>}
        </nav>
      )}
    </div></ToastHost>
  );
}
