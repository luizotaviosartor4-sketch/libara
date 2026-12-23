import Link from "next/link";
import { ArrowRight, Check, Truck, X } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { ORDER_SITUATIONS, PAYMENTS, situationLabel, STEPS, type OrderSituation, type OrderStatus, type PaymentSituation } from "@/lib/orders";
import { createClient } from "@/lib/supabase/server";
import { cn, formatBRL, formatDate } from "@/lib/utils/format";

export const OrderBadge = ({ value, pickup }: { value: string | null; pickup?: boolean | null }) => {
  const s = value as OrderSituation;
  return <Badge tone={ORDER_SITUATIONS[s].tone}>{situationLabel(s, Boolean(pickup))}</Badge>;
};
export const PaymentBadge = ({ value }: { value: string | null }) => { const p = PAYMENTS[value as PaymentSituation]; return p ? <Badge tone={p.tone}>{p.label}</Badge> : null; };

/** Caminho do pedido: a linha se desenha e o caminhão para na etapa atual. */
export function OrderPath({ status, pickup, issue }: { status: OrderStatus; pickup: boolean; issue: boolean }) {
  const steps = STEPS.filter((s) => !(pickup && s === "shipped"));
  const at = steps.indexOf(status as (typeof steps)[number]);
  const labels: Record<string, string> = { pending: "Pedido", confirmed: "Venda", picking: "Separação", ready: "Pronto", shipped: "Enviado", delivered: pickup ? "Retirado" : "Entregue" };
  return (
    <div className="relative mt-7 max-w-2xl">
      <span aria-hidden className="absolute top-3.5 h-0.5 rounded bg-white/15" style={{ left: `${50 / steps.length}%`, right: `${50 / steps.length}%` }}>
        <span className={cn("animate-grow-x block h-full origin-left rounded", issue ? "bg-red-400" : "bg-accent-500")} style={{ width: `${(at / (steps.length - 1)) * 100}%` }} />
      </span>
      <ol aria-label="Andamento" className="relative grid" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {steps.map((s, i) => (
          <li key={s} aria-current={i === at ? "step" : undefined} className={cn("text-center text-[0.6875rem] leading-tight sm:text-xs", i === at ? "font-semibold text-white" : i < at ? "text-navy-100" : "text-navy-300")}>
            <span aria-hidden className={cn("mx-auto mb-2 grid h-7 w-7 place-items-center rounded-full text-navy-950", i < at ? "animate-pop bg-accent-500" : i === at ? cn("animate-pop ring-4", issue ? "bg-red-400 ring-red-400/25" : "bg-white ring-white/15") : "bg-navy-700")} style={i <= at ? { animationDelay: `${300 + i * 130}ms` } : undefined}>
              {i === at ? (issue ? <X className="h-4 w-4" strokeWidth={3} /> : s === "delivered" ? <Check className="h-4 w-4" strokeWidth={3} /> : <Truck className="h-4 w-4" />) : i < at && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
            </span>
            {labels[s]}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Pedidos do cliente, na ficha dele. */
export async function OrdersCard({ customerId }: { customerId: string }) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("v_orders").select("id, number, situation, pickup, payment, total, confirmed_at, created_at, status").eq("customer_id", customerId).order("created_at", { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  if (!data.length) return null;
  const sales = data.filter((o) => o.confirmed_at && o.status !== "cancelled");
  return (
    <Card className="p-5">
      <div className="flex items-baseline justify-between gap-3"><h2 className="font-semibold text-navy-950">Pedidos</h2>
        {sales.length > 0 && <p className="text-sm text-neutral-600">{sales.length} {sales.length === 1 ? "compra" : "compras"}, <span className="font-semibold tabular-nums text-navy-950">{formatBRL(sales.reduce((n, o) => n + o.total!, 0))}</span></p>}</div>
      <ul className="mt-2 divide-y divide-neutral-100">
        {data.slice(0, 10).map((o) => (
          <li key={o.id} className="animate-enter">
            <Link href={`/admin/pedidos/${o.id}`} className="group flex items-center justify-between gap-3 py-3 text-sm">
              <span className="min-w-0"><span className="block font-medium text-navy-950 group-hover:underline">{o.number} · <span className="tabular-nums">{formatBRL(o.total)}</span></span><span className="text-neutral-600">{o.confirmed_at ? `Venda em ${formatDate(o.confirmed_at)}` : `Criado em ${formatDate(o.created_at)}`}</span></span>
              <span className="flex shrink-0 items-center gap-1.5"><OrderBadge value={o.situation} pickup={o.pickup} /><ArrowRight aria-hidden className="h-4 w-4 text-neutral-400 transition group-hover:translate-x-0.5" /></span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
