import Link from "next/link";
import { cn } from "@/lib/utils/format";

/** Pedidos e ofertas moram na mesma aba do lojista. */
export function PurchaseTabs({ on, answered }: { on: "orders" | "offers"; /** respostas esperando o lojista */ answered: number }) {
  return (
    <nav aria-label="Pedidos e ofertas" className="grid max-w-md grid-cols-2 gap-1 rounded-2xl border border-neutral-200/80 bg-white p-1.5 shadow-card">
      {([["orders", "/conta/pedidos", "Pedidos"], ["offers", "/conta/ofertas", "Ofertas"]] as const).map(([key, href, label]) => (
        <Link key={key} href={href} aria-current={on === key ? "page" : undefined}
          className={cn("flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-medium transition active:scale-95", on === key ? "bg-navy-950 text-white" : "text-navy-950 hover:bg-neutral-100")}>
          {label}{key === "offers" && answered > 0 && <span className="animate-pop grid h-5 min-w-5 place-items-center rounded-full bg-accent-500 px-1.5 text-xs font-semibold tabular-nums text-navy-950">{answered}<span className="sr-only"> {answered === 1 ? "resposta nova" : "respostas novas"}</span></span>}
        </Link>
      ))}
    </nav>
  );
}
