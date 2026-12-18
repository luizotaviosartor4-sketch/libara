import Link from "next/link";
import { Badge } from "@/components/ui";
import type { CatalogItem, PriceQuote, Viewer } from "@/lib/catalog";
import { PriceTag } from "./price-tag";
import { ProductImage } from "./product-image";
import { FavoriteButton } from "./favorite-button";
import { AVAILABILITY_LABEL } from "./availability";

export function ProductCard({
  item, quote, viewer, favorite,
}: {
  item: CatalogItem;
  quote?: PriceQuote;
  viewer: Viewer;
  favorite?: boolean;
}) {
  const promo = item.on_promotion || quote?.is_promotion;
  const out = item.availability === "out_of_stock";
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-[var(--radius-card)] border border-neutral-200 bg-white transition-shadow hover:shadow-md">
      <Link href={`/produto/${item.slug}`} className="relative block aspect-square overflow-hidden border-b border-neutral-100">
        <ProductImage path={item.cover_image} alt={item.name} className={`h-full w-full p-4 transition-transform duration-300 group-hover:scale-[1.03] ${out ? "opacity-50" : ""}`} />
        <div className="absolute left-3 top-3 flex flex-col items-start gap-1">
          {promo && <Badge tone="green">Oferta</Badge>}
          {item.is_new && <Badge tone="blue">Lançamento</Badge>}
          {item.availability !== "in_stock" && <Badge tone={out ? "red" : "amber"}>{AVAILABILITY_LABEL[item.availability]}</Badge>}
        </div>
      </Link>
      {(viewer === "approved" || viewer === "pending" || viewer === "blocked") && (
        <div className="absolute right-2 top-2">
          <FavoriteButton productId={item.id} initial={Boolean(favorite)} compact />
        </div>
      )}
      <div className="flex flex-1 flex-col p-4">
        <p className="text-xs text-neutral-500">{item.brand_name ?? item.category_name ?? "\u00a0"}</p>
        <Link href={`/produto/${item.slug}`} className="mt-1 line-clamp-2 text-sm font-medium text-neutral-900 hover:text-accent-700">
          {item.name}
        </Link>
        <p className="mt-1 text-[11px] uppercase tracking-wide text-neutral-400">SKU {item.sku}</p>
        <div className="mt-auto pt-3">
          <PriceTag item={item} quote={quote} viewer={viewer} />
          {(item.min_order_qty > 1 || item.order_multiple > 1) && (
            <p className="mt-1 text-[11px] text-neutral-500">
              {item.min_order_qty > 1 && `Mín. ${item.min_order_qty} ${item.unit}`}
              {item.min_order_qty > 1 && item.order_multiple > 1 && " · "}
              {item.order_multiple > 1 && `Múltiplos de ${item.order_multiple}`}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}

export function ProductGrid({
  items, prices, viewer, favorites,
}: {
  items: CatalogItem[];
  prices: Map<string, PriceQuote>;
  viewer: Viewer;
  favorites: Set<string>;
}) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
      {items.map((item) => (
        <li key={item.id} className="flex">
          <div className="w-full [&>article]:h-full">
            <ProductCard item={item} quote={prices.get(item.id)} viewer={viewer} favorite={favorites.has(item.id)} />
          </div>
        </li>
      ))}
    </ul>
  );
}
