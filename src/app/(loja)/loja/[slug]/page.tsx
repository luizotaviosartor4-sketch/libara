import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert, Badge, ButtonLink, Card } from "@/components/ui";
import { CartControl } from "@/components/store/cart-control";
import { ResaleNote } from "@/components/store/resale";
import { FavoriteButton } from "@/components/store/favorite-button";
import { CARD_COLUMNS, minText, PriceText, ProductCard, toBuyable } from "@/components/store/product-card";
import { can, getSession } from "@/lib/auth/session";
import { Shelf } from "@/components/store/shelf";
import { formatPercent } from "@/lib/products";
import type { OfferSituation } from "@/lib/offers";
import type { Tier } from "@/lib/store";
import { isBuyer, loadCart, loadFavorites, loadPrices, priceNote } from "@/lib/store-data";
import { createClient } from "@/lib/supabase/server";
import { formatBRL } from "@/lib/utils/format";
import { BuyBar, ResaleBox, ShareButton } from "./extras";
import { Gallery } from "./gallery";
import { OfferBox } from "./offer";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ oferta?: string }> };
const load = cache(async (slug: string) => {
  const { data, error } = await (await createClient()).from("v_catalog").select(`${CARD_COLUMNS}, description, short_description, brand_name, category_id, category_slug, images, specs, public_suggested_retail_price, accepts_offers`).eq("slug", slug).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
});
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load((await params).slug);
  return { title: p?.name ?? "Produto", description: p?.short_description ?? undefined };
}

export default async function ProductPage({ params, searchParams }: Props) {
  const [session, p] = await Promise.all([getSession(), params.then(({ slug }) => load(slug))]);
  if (!p) notFound();
  const buyer = isBuyer(session);
  const supabase = await createClient();
  const [more, cart, favorites, offer, { oferta }] = await Promise.all([
    p.category_id ? supabase.from("v_catalog").select(CARD_COLUMNS).eq("category_id", p.category_id).neq("id", p.id!).order("availability").order("name").limit(10) : { data: [], error: null },
    buyer ? loadCart() : null,
    loadFavorites(session),
    buyer && p.accepts_offers ? supabase.from("v_lot_offers").select("situation, quantity, unit_price, answer_quantity, answer_price").eq("product_id", p.id!).in("situation", ["open", "accepted", "counter"]).maybeSingle() : { data: null, error: null },
    searchParams,
  ]);
  const failed = more.error ?? offer.error;
  if (failed) throw new Error(failed.message);
  const o = offer.data;
  const prices = await loadPrices(session, [p, ...more.data!]);
  const price = prices.get(p.id!);
  const note = priceNote(session);
  // "Leve mais, pague menos": o preço de cada faixa vem do banco, já com o nível do lojista.
  const breaks = buyer && price ? await supabase.from("quantity_breaks").select("min_quantity").eq("product_id", p.id!).eq("active", true).order("min_quantity").limit(4) : null;
  if (breaks?.error) throw new Error(breaks.error.message);
  const tiers = (await Promise.all([...new Set(breaks?.data.map((x) => x.min_quantity))].map(async (quantity): Promise<Tier[]> => {
    const { data, error } = await supabase.rpc("my_price", { p_product: p.id!, p_qty: quantity });
    if (error) throw new Error(error.message);
    const value = (data as unknown as { unit_price: number }).unit_price;
    return value < price!.value ? [{ quantity, price: value }] : [];
  }))).flat();
  const inCart = new Map(cart?.items.map((i) => [i.id, i.quantity]));
  const b = toBuyable(p);
  const sold = p.availability === "out_of_stock";
  const specs = (p.specs ?? {}) as Record<string, string>;
  const facts = ["Condição", "Validade", "Garantia", "Certificação", "Restrições"].filter((k) => specs[k]);
  const line = cart?.items.find((i) => i.id === p.id);

  return (
    <div className="space-y-8">
      <Link href={p.category_slug ? `/loja?categoria=${p.category_slug}` : "/loja"} className="hit inline-block text-sm font-medium text-accent-700 hover:underline">{p.category_name ? `Ver mais em ${p.category_name}` : "Voltar para a loja"}</Link>
      <div className="grid items-start gap-6 lg:grid-cols-2 lg:gap-10">
        <div className="relative min-w-0">
          <Gallery name={p.name!} images={p.images ?? []} />
          <div className="absolute right-2 top-2 flex">{buyer && <FavoriteButton id={p.id!} name={p.name!} on={favorites.has(p.id!)} />}<ShareButton name={p.name!} /></div>
        </div>
        <div className="stagger-list min-w-0 lg:sticky lg:top-24">
          <p className="flex flex-wrap items-center gap-2 text-sm text-neutral-600">{p.brand_name && <span className="font-medium">{p.brand_name}</span>}<span>Código {p.sku}</span>{sold ? <Badge>Sem estoque</Badge> : p.availability === "low_stock" ? <Badge tone="amber">Últimas unidades</Badge> : <Badge tone="green">Em estoque</Badge>}</p>
          <h1 className="mt-2 break-words text-2xl font-bold leading-tight text-navy-950 sm:text-3xl">{p.name}</h1>
          {specs["Condição"] && specs["Condição"] !== "Novo" && <p className="mt-2 text-sm"><Badge tone="amber">{specs["Condição"]}</Badge></p>}
          {p.short_description && <p className="mt-2 break-words leading-relaxed text-neutral-700">{p.short_description}</p>}
          <Card className="mt-5 space-y-4 p-5">
            <div>
              <PriceText large price={price} unit={p.unit!} note={note} />
              {price && price.list > price.value && <p className="mt-1.5 text-sm font-medium text-accent-700">{formatPercent((1 - price.value / price.list) * 100)} abaixo da tabela{price.promo ? ", em oferta" : ""}</p>}
              {minText(b) && <p className="mt-1.5 text-sm text-neutral-600">{minText(b)}</p>}
            </div>
            {price?.rule && <div className="rounded-2xl bg-amber-50 p-3.5 ring-1 ring-inset ring-amber-200"><h2 className="mb-1.5 text-sm font-semibold text-navy-950">Regra de revenda</h2><ResaleNote rule={price.rule} /></div>}
            {buyer && !sold && price?.blocked && !inCart.get(p.id!) ? <Alert tone="warning" title="Não disponível para a sua loja">{price.blocked}.</Alert> : buyer && !sold && price ? (
              <>
                <BuyBar product={b} quantity={inCart.get(p.id!) ?? 0} price={line?.unit_price ?? price.value} cover={p.cover_image}><div className="space-y-3"><CartControl large product={b} quantity={inCart.get(p.id!) ?? 0} tiers={tiers} /></div></BuyBar>
                {line && <p className="flex flex-wrap items-center justify-between gap-2 text-sm text-neutral-700"><span>No carrinho: <span className="font-semibold tabular-nums text-navy-950">{formatBRL(line.line_total)}</span>{line.unit_price !== null && line.unit_price < price.value && <span className="block text-accent-700">{formatBRL(line.unit_price)} cada, por levar mais</span>}</span><Link href="/loja/carrinho" className="hit font-medium text-accent-700 underline underline-offset-2">Ver carrinho</Link></p>}
                {p.accepts_offers && !price.blocked && <OfferBox product={b} price={line?.unit_price ?? price.value} quantity={inCart.get(p.id!) ?? 0} startOpen={oferta === "1"}
                  live={o && { situation: o.situation as OfferSituation, quantity: o.answer_quantity ?? o.quantity!, price: o.answer_price ?? o.unit_price! }} />}
              </>
            ) : !session ? (
              <div className="flex flex-wrap gap-2.5"><ButtonLink href={`/entrar?next=/loja/${p.slug}`} className="grow">Entrar</ButtonLink><ButtonLink href="/cadastro" variant="outline" className="grow">Cadastrar minha loja</ButtonLink></div>
            ) : sold ? <p className="text-sm text-neutral-700">Este produto acabou. Fale com a LIBARA para saber quando volta.</p>
              : can(session, "products.read") ? <ButtonLink href={`/admin/produtos/${p.id}`} variant="outline" className="w-full">Abrir no painel</ButtonLink> : null}
          </Card>
          {buyer && !sold && price && !price.blocked && <ResaleBox product={b} price={line?.unit_price ?? price.value} quantity={inCart.get(p.id!) ?? 0} suggested={p.public_suggested_retail_price} />}
          {facts.length > 0 && (
            <dl className="mt-5 space-y-2 rounded-2xl border border-neutral-200 bg-white p-4 text-sm">
              {facts.map((k) => <div key={k} className="flex gap-4"><dt className="w-24 shrink-0 text-neutral-600">{k}</dt><dd className="min-w-0 flex-1 whitespace-pre-line break-words font-medium text-neutral-900">{specs[k]}</dd></div>)}
            </dl>
          )}
          {p.description && <div className="mt-6"><h2 className="font-semibold text-navy-950">Sobre o produto</h2><p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-neutral-700">{p.description}</p></div>}
        </div>
      </div>
      {more.data!.length > 0 && (
        <Shelf title="Da mesma categoria" href={p.category_slug ? `/loja?categoria=${p.category_slug}` : undefined}>
          {more.data!.map((x) => <ProductCard key={x.id} p={x} price={prices.get(x.id!)} note={note} quantity={buyer ? inCart.get(x.id!) ?? 0 : undefined} favorite={favorites.has(x.id!)} />)}
        </Shelf>
      )}
    </div>
  );
}
