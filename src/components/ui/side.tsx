import Link from "next/link";
import { Package, ShoppingCart, Users, type LucideIcon } from "lucide-react";
import type { Audience } from "@/lib/acquisition";
import { cn } from "@/lib/utils/format";

/** Cor e ícone de cada lado, iguais no sistema todo: carrinho azul compra da LIBARA, caixa laranja vende para ela. */
export const SIDES: Record<Audience, { one: string; many: string; icon: LucideIcon; solid: string; soft: string }> = {
  buyer: { one: "Lojista", many: "Lojistas", icon: ShoppingCart, solid: "bg-sky-600 text-white", soft: "bg-sky-50 text-sky-800" },
  supplier: { one: "Fornecedor", many: "Fornecedores", icon: Package, solid: "bg-orange-600 text-white", soft: "bg-orange-50 text-orange-800" },
};

export function SideBadge({ side, children }: { side: Audience; children?: React.ReactNode }) {
  const { icon: Icon, one, soft } = SIDES[side];
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium", soft)}><Icon aria-hidden className="h-3.5 w-3.5" />{children ?? one}</span>;
}

/** Só o ícone, para quando o nome do lado já está escrito por perto. */
export function SideIcon({ side, className }: { side: Audience; className?: string }) {
  const { icon: Icon, solid } = SIDES[side];
  return <span aria-hidden className={cn("grid shrink-0 place-items-center rounded-lg", solid, className ?? "h-6 w-6")}><Icon className="h-[62%] w-[62%]" /></span>;
}

export type SideTab = { key: string; label: string; side?: Audience; href: string; on: boolean; count?: number };

/** Escolha do lado, sobre o fundo escuro do topo. */
export function SideTabs({ label, tabs }: { label: string; tabs: SideTab[] }) {
  return (
    <nav aria-label={label} className={cn("grid max-w-xl gap-1.5 rounded-2xl bg-white/10 p-1.5", tabs.length > 2 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2")}>
      {tabs.map((t) => (
        <Link key={t.key} href={t.href} scroll={false} aria-current={t.on ? "page" : undefined}
          className={cn("flex h-11 items-center justify-center gap-2 rounded-xl px-2 text-sm font-medium transition active:scale-95", t.on ? "bg-white text-navy-950 shadow-sm" : "text-white hover:bg-white/10")}>
          {t.side ? <SideIcon side={t.side} /> : <Users aria-hidden className={cn("h-4 w-4 shrink-0", !t.on && "text-navy-200")} />}
          <span>{t.label}</span>
          {t.count !== undefined && <span className={cn("text-xs tabular-nums max-[22.4rem]:sr-only", t.on ? "text-neutral-600" : "text-navy-100")}>{t.count.toLocaleString("pt-BR")}</span>}
        </Link>
      ))}
    </nav>
  );
}
