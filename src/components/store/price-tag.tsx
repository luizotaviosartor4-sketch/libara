import Link from "next/link";
import { Lock } from "lucide-react";
import type { CatalogItem, PriceQuote, Viewer } from "@/lib/catalog";
import { cn, formatBRL } from "@/lib/utils/format";

/**
 * Preço conforme quem vê:
 * - cliente aprovado: preço calculado pelo banco (nível, tabela, promoção), com o de lista riscado;
 * - visitante: preço público só se a configuração permitir, senão convite para entrar;
 * - pendente/bloqueado/equipe: aviso correspondente.
 */
export function PriceTag({
  item, quote, viewer, size = "md",
}: {
  item: Pick<CatalogItem, "public_price" | "public_suggested_retail_price" | "unit">;
  quote?: PriceQuote;
  viewer: Viewer;
  size?: "md" | "lg";
}) {
  const big = size === "lg";
  if (quote) {
    const discounted = Number(quote.unit_price) < Number(quote.list_price);
    return (
      <div>
        {discounted && (
          <p className="text-xs text-neutral-400 line-through tabular-nums">{formatBRL(quote.list_price)}</p>
        )}
        <p className={cn("font-semibold tabular-nums text-navy-950", big ? "text-3xl" : "text-lg")}>
          {formatBRL(quote.unit_price)}
          <span className="ml-1 text-xs font-normal text-neutral-500">/{item.unit}</span>
        </p>
        {discounted && (
          <p className="text-xs font-medium text-accent-700">
            {Number(quote.total_discount).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% de desconto
          </p>
        )}
        {item.public_suggested_retail_price && big && (
          <p className="mt-1 text-xs text-neutral-500">
            Preço sugerido de revenda: {formatBRL(item.public_suggested_retail_price)}
          </p>
        )}
      </div>
    );
  }
  if (item.public_price !== null && item.public_price !== undefined) {
    return (
      <p className={cn("font-semibold tabular-nums text-navy-950", big ? "text-3xl" : "text-lg")}>
        {formatBRL(item.public_price)}
        <span className="ml-1 text-xs font-normal text-neutral-500">/{item.unit}</span>
      </p>
    );
  }
  const text =
    viewer === "visitor" ? "Entre para ver o preço"
    : viewer === "pending" ? "Preço liberado após a aprovação"
    : viewer === "blocked" ? "Fale com a equipe comercial"
    : viewer === "staff" ? "Preço por cliente (simulador)"
    : "Preço indisponível";
  const body = (
    <span className={cn("inline-flex items-center gap-1.5 text-neutral-500", big ? "text-base" : "text-xs")}>
      <Lock className="h-3.5 w-3.5" /> {text}
    </span>
  );
  if (viewer === "visitor") return <Link href="/entrar" className="hover:text-navy-950">{body}</Link>;
  if (viewer === "staff") return <Link href="/admin/precos/simulador" className="hover:text-navy-950">{body}</Link>;
  return body;
}
