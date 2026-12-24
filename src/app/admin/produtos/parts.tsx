import { Package } from "lucide-react";
import { formatPercent, photoUrl } from "@/lib/products";
import { cn } from "@/lib/utils/format";

/** Foto pequena do produto, ou uma caixinha da marca quando ainda não há foto. */
export function ProductPhoto({ path, alt, className }: { path: string | null; alt: string; className?: string }) {
  return (
    <span className={cn("relative grid aspect-square place-items-center overflow-hidden", !path && "bg-linear-to-br from-neutral-100 to-accent-100", className)}>
      {path ? <img src={photoUrl(path, true)} alt={alt} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105" />
        : (
          <span aria-hidden className="relative grid h-1/2 w-1/2 rotate-[-8deg] place-items-center rounded-[24%] bg-white shadow-lg shadow-navy-950/10 transition duration-500 group-hover:rotate-0">
            <Package className="h-1/2 w-1/2 text-navy-950" strokeWidth={1.5} />
            <span className="absolute -right-[8%] -top-[8%] h-1/4 w-1/4 rounded-[24%] bg-accent-500" />
          </span>
        )}
    </span>
  );
}

export const marginTone = (margin: number) => (margin <= 0 ? "red" : "green") as "red" | "green";
export const marginText = (margin: number) => (margin < 0 ? `Prejuízo de ${formatPercent(-margin)}` : `Margem ${formatPercent(margin)}`);
