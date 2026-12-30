import Link from "next/link";
import { Badge } from "@/components/ui";
import { ProductPhoto } from "@/app/admin/produtos/parts";
import { formatQty, unitLabel } from "@/lib/products";
import type { Buyable } from "@/lib/store";
import type { Price } from "@/lib/store-data";
import { cn, formatBRL } from "@/lib/utils/format";
import { CartControl } from "./cart-control";
import { FavoriteButton } from "./favorite-button";

/** Colunas da vitrine usadas nos cartões. */
export const CARD_COLUMNS = "id, name, slug, sku, unit, allow_fraction, min_order_qty, order_multiple, category_name, availability, cover_image, public_price";
export type CardRow = {
  id: string | null; name: string | null; slug: string | null; sku: string | null; unit: string | null; allow_fraction: boolean | null; min_order_qty: number | null; order_multiple: number | null;
  category_name: string | null; availability: string | null; cover_image: string | null; public_price: number | null;
};
export const toBuyable = (p: Pick<CardRow, "id" | "name" | "unit" | "allow_fraction" | "min_order_qty" | "order_multiple">): Buyable =>
  ({ id: p.id!, name: p.name!, unit: p.unit!, fraction: Boolean(p.allow_fraction), min: Number(p.min_order_qty), multiple: Number(p.order_multiple) });
/** "Compra mínima: 6 unidades", quando não for uma só. */
export const minText = (b: Buyable) => [b.min > 1 || (b.fraction && b.min !== 1) ? `Mínimo ${formatQty(b.min, b.unit)}` : "", !b.fraction && b.multiple > 1 ? `de ${b.multiple} em ${b.multiple}` : ""].filter(Boolean).join(", ");

export function PriceText({ price, unit, note, large }: { price: Price | undefined; unit: string; note: string; large?: boolean }) {
  if (!price) return <span className={cn("font-medium text-neutral-600", large ? "text-base" : "text-sm")}>{note}</span>;
  return (
    <span className="flex flex-wrap items-baseline gap-x-1.5">
      {price.list > price.value && <s className="w-full text-xs text-neutral-500">{formatBRL(price.list)}</s>}
      <span className={cn("font-semibold leading-tight tabular-nums text-navy-950", large ? "text-3xl" : "text-lg")}>{formatBRL(price.value)}</span>
      <span className={cn("text-neutral-600", large ? "text-sm" : "text-xs")}>/ {unitLabel(unit)}</span>
    </span>
  );
}

export function ProductCard({ p, price, note, quantity, favorite }: { p: CardRow; price: Price | undefined; note: string; /** Ausente: quem olha não pode comprar. */ quantity?: number; favorite?: boolean }) {
  const sold = p.availability === "out_of_stock";
  const b = toBuyable(p);
  return (
    <li className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-neutral-200/80 bg-white shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-lg">
      <Link href={`/loja/${p.slug}`} className="flex flex-1 flex-col transition active:scale-[0.98]">
        <span className="relative block">
          <ProductPhoto path={p.cover_image} alt="" className={cn(sold && "opacity-60 grayscale")} />
          {(sold || price?.promo) && <span className="absolute left-2.5 top-2.5">{sold ? <Badge>Sem estoque</Badge> : <span className="animate-pop inline-flex rounded-full bg-accent-500 px-2.5 py-0.5 text-xs font-semibold text-navy-950">Oferta</span>}</span>}
        </span>
        <span className="flex flex-1 flex-col p-3.5 pb-3">
          <span className="truncate text-xs text-neutral-600">{p.category_name ?? "Produto"}</span>
          <h2 className="mt-0.5 line-clamp-2 break-words text-sm font-semibold leading-snug text-navy-950">{p.name}</h2>
          <span className="mt-auto pt-2.5"><PriceText price={price} unit={p.unit!} note={note} /></span>
          {minText(b) && <span className="mt-1 text-xs text-neutral-600">{minText(b)}</span>}
        </span>
      </Link>
      {quantity !== undefined && <FavoriteButton id={p.id!} name={p.name!} on={Boolean(favorite)} className="absolute right-1 top-1" />}
      {quantity !== undefined && !sold && price && <div className="px-3.5 pb-3.5">{price.blocked && !quantity ? <p className="rounded-xl bg-neutral-100 px-3 py-2.5 text-center text-xs font-medium text-neutral-700">Não disponível para a sua loja</p> : <CartControl product={b} quantity={quantity} />}</div>}
    </li>
  );
}
