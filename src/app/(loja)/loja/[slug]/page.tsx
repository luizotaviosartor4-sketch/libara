import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, ButtonLink, Card } from "@/components/ui";
import { CartControl } from "@/components/store/cart-control";
import { CARD_COLUMNS, minText, PriceText, ProductCard, toBuyable } from "@/components/store/product-card";
import { can, getSession } from "@/lib/auth/session";
import { formatPercent } from "@/lib/products";
import { isBuyer, loadCart, loadPrices, priceNote } from "@/lib/store-data";
import { createClient } from "@/lib/supabase/server";
import { formatBRL } from "@/lib/utils/format";
import { Gallery } from "./gallery";

type Props = { params: Promise<{ slug: string }> };
const load = cache(async (slug: string) => {
  const { data, error } = await (await createClient()).from("v_catalog").select(`${CARD_COLUMNS}, description, short_description, brand_name, category_id, category_slug, images`).eq("slug", slug).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
});
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load((await params).slug);
  return { title: p?.name ?? "Produto", description: p?.short_description ?? undefined };
}

export default async function ProductPage({ params }: Props) {
  const [session, p] = await Promise.all([getSession(), params.then(({ slug }) => load(slug))]);
  if (!p) notFound();
  const buyer = isBuyer(session);
  const supabase = await createClient();
  const [more, cart] = await Promise.all([
    p.category_id ? supabase.from("v_catalog").select(CARD_COLUMNS).eq("category_id", p.category_id).neq("id", p.id!).order("availability").order("name").limit(4) : { data: [], error: null },
    buyer ? loadCart() : null,
  ]);
  if (more.error) throw new Error(more.error.message);
  const prices = await loadPrices(session, [p, ...more.data!]);
  const price = prices.get(p.id!);
  const note = priceNote(session);
  const inCart = new Map(cart?.items.map((i) => [i.id, i.quantity]));
  const b = toBuyable(p);
  const sold = p.availability === "out_of_stock";
  const line = cart?.items.find((i) => i.id === p.id);

  return (
    <div className="space-y-8">
      <Link href={p.category_slug ? `/loja?categoria=${p.category_slug}` : "/loja"} className="inline-block text-sm font-medium text-accent-700 hover:underline">{p.category_name ? `Ver mais em ${p.category_name}` : "Voltar para a loja"}</Link>
      <div className="grid items-start gap-6 lg:grid-cols-2 lg:gap-10">
        <Gallery name={p.name!} images={p.images ?? []} />
        <div className="stagger-list min-w-0 lg:sticky lg:top-24">
          <p className="flex flex-wrap items-center gap-2 text-sm text-neutral-600">{p.brand_name && <span className="font-medium">{p.brand_name}</span>}<span>Código {p.sku}</span>{sold ? <Badge>Sem estoque</Badge> : p.availability === "low_stock" ? <Badge tone="amber">Últimas unidades</Badge> : <Badge tone="green">Em estoque</Badge>}</p>
          <h1 className="mt-2 break-words text-2xl font-bold leading-tight text-navy-950 sm:text-3xl">{p.name}</h1>
          {p.short_description && <p className="mt-2 break-words leading-relaxed text-neutral-700">{p.short_description}</p>}
          <Card className="mt-5 space-y-4 p-5">
            <div>
              <PriceText large price={price} unit={p.unit!} note={note} />
              {price && price.list > price.value && <p className="mt-1.5 text-sm font-medium text-accent-700">{formatPercent((1 - price.value / price.list) * 100)} abaixo da tabela{price.promo ? ", em oferta" : ""}</p>}
              {minText(b) && <p className="mt-1.5 text-sm text-neutral-600">{minText(b)}</p>}
            </div>
            {buyer && !sold && price ? (
              <>
                <CartControl large product={b} quantity={inCart.get(p.id!) ?? 0} />
                {line && <p className="flex flex-wrap items-center justify-between gap-2 text-sm text-neutral-700"><span>No carrinho: <span className="font-semibold tabular-nums text-navy-950">{formatBRL(line.line_total)}</span></span><Link href="/loja/carrinho" className="font-medium text-accent-700 underline underline-offset-2">Ver carrinho</Link></p>}
              </>
            ) : !session ? (
              <div className="flex flex-wrap gap-2.5"><ButtonLink href={`/entrar?next=/loja/${p.slug}`} className="grow">Entrar</ButtonLink><ButtonLink href="/cadastro" variant="outline" className="grow">Cadastrar minha loja</ButtonLink></div>
            ) : sold ? <p className="text-sm text-neutral-700">Este produto acabou. Fale com a LIBARA para saber quando volta.</p>
              : can(session, "products.read") ? <ButtonLink href={`/admin/produtos/${p.id}`} variant="outline" className="w-full">Abrir no painel</ButtonLink> : null}
          </Card>
          {p.description && <div className="mt-6"><h2 className="font-semibold text-navy-950">Sobre o produto</h2><p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-neutral-700">{p.description}</p></div>}
        </div>
      </div>
      {more.data!.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold text-navy-950">Da mesma categoria</h2>
          <ul className="stagger-list mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">{more.data!.map((x) => <ProductCard key={x.id} p={x} price={prices.get(x.id!)} note={note} quantity={buyer ? inCart.get(x.id!) ?? 0 : undefined} />)}</ul>
        </section>
      )}
    </div>
  );
}
