import { Package } from "lucide-react";
import { formatPercent, photoUrl } from "@/lib/products";
import { cn } from "@/lib/utils/format";

/** Foto pequena do produto, ou um quadro neutro quando ainda não há foto. */
export function ProductPhoto({ path, alt, className }: { path: string | null; alt: string; className?: string }) {
  return (
    <span className={cn("relative grid aspect-square place-items-center overflow-hidden bg-neutral-100", className)}>
      {path ? <img src={photoUrl(path, true)} alt={alt} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105" />
        : <Package aria-hidden className="h-1/4 w-1/4 text-neutral-400" strokeWidth={1.5} />}
    </span>
  );
}

export const marginTone = (margin: number) => (margin <= 0 ? "red" : "green") as "red" | "green";
export const marginText = (margin: number) => (margin < 0 ? `Prejuízo de ${formatPercent(-margin)}` : `Margem ${formatPercent(margin)}`);
