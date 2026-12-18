import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Card } from "@/components/ui";
import { Availability } from "@/components/store/availability";
import { FavoriteButton } from "@/components/store/favorite-button";
import { PriceTag } from "@/components/store/price-tag";
import { ProductGallery } from "@/components/store/product-gallery";
import { ProductGrid } from "@/components/store/product-card";
import {
  favoriteIds, getViewer, pricesFor, searchCatalog, type CatalogItem, type PriceQuote,
} from "@/lib/catalog";
import { createClient } from "@/lib/supabase/server";
import { formatBRL } from "@/lib/utils/format";
import { QuantitySimulator } from "./quantity-simulator";

type Product = CatalogItem & { description: string | null; specs: Record<string, string> };

async function loadProduct(slug: string): Promise<Product | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("v_catalog").select("*").eq("slug", slug).maybeSingle();
  if (!data) return null;
  const { search: _search, ...rest } = data as Product & { search?: unknown };
  return { ...rest, on_promotion: false, is_new: false } as Product;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await loadProduct((await params).slug);
  if (!p) return { title: "Produto não encontrado" };
  return { title: p.name, description: p.short_description ?? undefined };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await loadProduct(slug);
  if (!product) notFound();

  const supabase = await createClient();
  const { viewer } = await getViewer();

  const [{ data: images }, promoRes, related, favorites, prices, breaks] = await Promise.all([
    supabase.from("product_images").select("id, storage_path, alt").eq("product_id", product.id).order("sort_order"),
    supabase.rpc("product_on_promotion", { p_product: product.id }),
    product.category_slug ? searchCatalog({ category: product.category_slug, inStock: true, limit: 5 }) : Promise.resolve({ items: [] as CatalogItem[], total: 0 }),
    favoriteIds(viewer),
    pricesFor([product.id], viewer),
    viewer === "approved" ? quantityTiers(product) : Promise.resolve([] as PriceQuote[]),
  ]);

  const quote = prices.get(product.id);
  const promo = Boolean(promoRes.data) || Boolean(quote?.is_promotion);
  const relatedItems = related.items.filter((i) => i.id !== product.id).slice(0, 4);
  const relatedPrices = await pricesFor(relatedItems.map((i) => i.id), viewer);
  const specs = Object.entries(product.specs ?? {});
  const canFavorite = viewer === "approved" || viewer === "pending" || viewer === "blocked";

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <nav aria-label="Trilha" className="text-xs text-neutral-500">
        <Link href="/" className="hover:text-navy-950">Início</Link> <span aria-hidden>/</span>{" "}
        <Link href="/produtos" className="hover:text-navy-950">Produtos</Link>
        {product.category_slug && (
          <> <span aria-hidden>/</span>{" "}
            <Link href={`/produtos?categoria=${product.category_slug}`} className="hover:text-navy-950">{product.category_name}</Link>
          </>
        )}
      </nav>

      <div className="mt-6 grid gap-10 lg:grid-cols-2">
        <ProductGallery images={(images ?? []) as { id: string; storage_path: string; alt: string | null }[]} name={product.name} />

        <div>
          <div className="flex flex-wrap gap-2">
            {promo && <Badge tone="green">Oferta</Badge>}
            <Availability value={product.availability} />
          </div>
          {product.brand_name && (
            <Link href={`/produtos?marca=${product.brand_slug}`} className="mt-4 block text-sm font-medium text-accent-700 hover:underline">
              {product.brand_name}
            </Link>
          )}
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-navy-950">{product.name}</h1>
          <p className="mt-2 text-xs uppercase tracking-wide text-neutral-400">SKU {product.sku}</p>
          {product.short_description && <p className="mt-4 leading-relaxed text-neutral-600">{product.short_description}</p>}

          <Card className="mt-6 p-5">
            <PriceTag item={product} quote={quote} viewer={viewer} size="lg" />
            {quote?.rule_name && quote.rule_discount > 0 && (
              <p className="mt-2 text-xs text-neutral-500">Condição aplicada: {quote.rule_name}</p>
            )}
            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-neutral-100 pt-4 text-sm">
              <div><dt className="text-neutral-500">Venda mínima</dt><dd className="font-medium">{product.min_order_qty} {product.unit}</dd></div>
              <div><dt className="text-neutral-500">Múltiplo</dt><dd className="font-medium">{product.order_multiple > 1 ? `De ${product.order_multiple} em ${product.order_multiple}` : "Unitário"}</dd></div>
            </dl>

            {breaks.length > 0 && (
              <div className="mt-4 border-t border-neutral-100 pt-4">
                <p className="text-sm font-medium text-navy-950">Desconto por quantidade</p>
                <table className="mt-2 w-full text-sm">
                  <tbody className="divide-y divide-neutral-100">
                    {breaks.map((b) => (
                      <tr key={b.quantity}>
                        <td className="py-1.5 text-neutral-600">A partir de {b.quantity} {product.unit}</td>
                        <td className="py-1.5 text-right font-medium tabular-nums">{formatBRL(b.unit_price)}/{product.unit}</td>
                        <td className="py-1.5 pl-3 text-right text-xs text-accent-700">−{Number(b.quantity_discount).toLocaleString("pt-BR")}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {viewer === "approved" && product.availability !== "out_of_stock" && (
              <QuantitySimulator productId={product.id} unit={product.unit} min={product.min_order_qty} step={product.order_multiple} />
            )}

            <div className="mt-5 flex flex-wrap gap-2">
              {canFavorite && <FavoriteButton productId={product.id} initial={favorites.has(product.id)} />}
              {viewer === "visitor" && (
                <Link href={`/entrar?next=/produto/${product.slug}`} className="inline-flex h-10 items-center rounded-lg bg-accent-500 px-4 text-sm font-semibold text-navy-950 hover:bg-accent-400">
                  Entrar para comprar
                </Link>
              )}
            </div>
            {viewer === "approved" && (
              <p className="mt-3 text-xs text-neutral-500">O carrinho e o fechamento de pedidos online entram na próxima etapa do sistema.</p>
            )}
          </Card>
        </div>
      </div>

      {(product.description || specs.length > 0) && (
        <div className="mt-12 grid gap-8 lg:grid-cols-2">
          {product.description && (
            <section>
              <h2 className="text-lg font-semibold text-navy-950">Descrição</h2>
              <div className="mt-3 whitespace-pre-line leading-relaxed text-neutral-700">{product.description}</div>
            </section>
          )}
          {specs.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold text-navy-950">Especificações técnicas</h2>
              <dl className="mt-3 divide-y divide-neutral-100 rounded-xl border border-neutral-200 text-sm">
                {specs.map(([k, v]) => (
                  <div key={k} className="grid grid-cols-2 gap-4 px-4 py-2.5">
                    <dt className="text-neutral-500">{k}</dt>
                    <dd className="font-medium text-neutral-900">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </div>
      )}

      {relatedItems.length > 0 && (
        <section className="mt-14">
          <h2 className="mb-5 text-lg font-semibold text-navy-950">Da mesma categoria</h2>
          <ProductGrid items={relatedItems} prices={relatedPrices} viewer={viewer} favorites={favorites} />
        </section>
      )}
    </div>
  );
}

/** Preço real em cada faixa de quantidade que vale para o produto (calculado pelo banco). */
async function quantityTiers(product: Product): Promise<PriceQuote[]> {
  const supabase = await createClient();
  const [{ data: breaks }, { data: ancestors }] = await Promise.all([
    supabase.from("quantity_breaks").select("product_id, category_id, min_quantity").eq("active", true),
    product.category_id ? supabase.rpc("category_ancestors", { p_category: product.category_id }) : Promise.resolve({ data: [] }),
  ]);
  const cats = new Set(((ancestors ?? []) as unknown[]).map((a) => (typeof a === "string" ? a : (a as { category_ancestors: string }).category_ancestors)));
  const qtys = Array.from(new Set(
    ((breaks ?? []) as { product_id: string | null; category_id: string | null; min_quantity: number }[])
      .filter((b) => b.product_id === product.id || (b.category_id && cats.has(b.category_id)) || (!b.product_id && !b.category_id))
      .map((b) => b.min_quantity),
  )).sort((a, b) => a - b).slice(0, 5);

  const quotes = await Promise.all(qtys.map((q) => supabase.rpc("my_price", { p_product: product.id, p_qty: q })));
  return quotes.map((r) => r.data as PriceQuote | null).filter((q): q is PriceQuote => Boolean(q) && Number(q!.quantity_discount) > 0);
}
