import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, ClipboardCheck, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui";
import { formatQty } from "@/lib/products";
import { movementLabel, stockLevel } from "@/lib/stock";
import { cn, formatBRL, formatDateTime } from "@/lib/utils/format";

/** Dias sem saída a partir dos quais a mercadoria é tratada como parada. */
export const IDLE_DAYS = 60;

export function Situation({ value, idle = 0 }: { value: string; idle?: number }) {
  if (value === "ok" && idle >= IDLE_DAYS) return <Badge tone="amber">Parado</Badge>;
  return value === "out" ? <Badge tone="red">Sem estoque</Badge> : value === "low" ? <Badge tone="amber">Estoque baixo</Badge> : <Badge tone="green">Em dia</Badge>;
}

/** Barra do disponível, com a marca do ponto de aviso. */
export function Level({ available, min, className }: { available: number; min: number; className?: string }) {
  const level = stockLevel(available, min);
  if (level === null) return null;
  return (
    <span aria-hidden className={cn("relative block h-2 rounded-r bg-neutral-100", className)}>
      <span className={cn("animate-grow-x block h-full origin-left rounded-r", available <= 0 ? "bg-red-600" : available <= min ? "bg-amber-500" : "bg-chart")} style={{ width: `${level}%` }} />
      <span className="absolute -inset-y-0.5 left-1/3 w-0.5 bg-navy-950/60" />
    </span>
  );
}

export type Movement = {
  id: number; type: string; reason: string | null; quantity: number; unit_cost: number | null; balance_after: number; note: string | null;
  reversal_of: number | null; created_at: string; who: string; supplier?: string; undone?: boolean; product?: { href: string; name: string };
};

export function MovementRow({ m, unit, children }: { m: Movement; unit: string; children?: React.ReactNode }) {
  const enters = m.quantity > 0;
  const Icon = m.reversal_of !== null ? Undo2 : m.type === "inventory" ? ClipboardCheck : enters ? ArrowDownLeft : ArrowUpRight;
  return (
    <li className="animate-enter flex gap-3 py-3.5 text-sm">
      <span aria-hidden className={cn("mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl", enters ? "bg-accent-50 text-accent-700" : "bg-neutral-100 text-neutral-700")}><Icon className="h-[1.125rem] w-[1.125rem]" /></span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 break-words font-medium text-navy-950">{m.product ? <Link href={m.product.href} className="hover:underline">{m.product.name}</Link> : movementLabel(m)}</p>
          <p className={cn("shrink-0 font-semibold tabular-nums", enters ? "text-accent-700" : "text-navy-950", m.undone && "line-through opacity-60")}>{enters ? "+" : "−"}{formatQty(Math.abs(m.quantity), unit)}</p>
        </div>
        <p className="text-neutral-600">
          {[m.product && movementLabel(m), m.unit_cost !== null && `${formatBRL(m.unit_cost)} cada`, m.supplier, `saldo ${formatQty(m.balance_after, unit)}`].filter(Boolean).join(" · ")}
        </p>
        {m.note && m.reversal_of === null && <p className="mt-0.5 whitespace-pre-line break-words text-neutral-800">{m.note}</p>}
        <div className="flex items-center justify-between gap-3 text-neutral-600"><span className="min-w-0 break-words">{formatDateTime(m.created_at)} · {m.who}{m.undone && " · desfeito"}</span>{children}</div>
      </div>
    </li>
  );
}
