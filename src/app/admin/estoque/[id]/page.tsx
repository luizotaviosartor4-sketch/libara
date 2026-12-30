import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Bookmark } from "lucide-react";
import { Alert, Badge, Card, HeroArt, RollingNumber } from "@/components/ui";
import { can, requireStaff } from "@/lib/auth/session";
import { formatQty, unitLabel } from "@/lib/products";
import { daysSince } from "@/lib/stock";
import { createClient } from "@/lib/supabase/server";
import { formatBRL, formatDate } from "@/lib/utils/format";
import { ProductPhoto } from "../../produtos/parts";
import { supplierOptions } from "../../produtos/options";
import { Level, MovementRow, Situation } from "../parts";
import { ReleaseButton, StockButtons, UndoButton } from "./controls";

export const metadata: Metadata = { title: "Estoque do produto" };

const SHOWN = 30;

export default async function StockProductPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff("inventory.read");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const writes = can(session, "inventory.write");
  const canReserve = writes || can(session, "orders.write");
  const seesCustomers = can(session, "customers.read");
  const seesSuppliers = can(session, "suppliers.read");
  const supabase = await createClient();
  const [stock, movements, reservations, team, suppliers, main, customers] = await Promise.all([
    supabase.from("v_stock").select("*").eq("id", id).maybeSingle(),
    supabase.from("stock_movements").select("id, type, reason, quantity, unit_cost, balance_after, note, reversal_of, reference_type, supplier_id, created_at, created_by", { count: "exact" }).eq("product_id", id).order("id", { ascending: false }).limit(SHOWN),
    supabase.from("stock_reservations").select("id, quantity, note, until, customer_id, order_id, created_at, created_by").eq("product_id", id).eq("status", "active").order("created_at"),
    supabase.from("profiles").select("id, full_name, email").eq("kind", "staff"),
    seesSuppliers ? supplierOptions(supabase) : [],
    seesSuppliers ? supabase.from("supplier_products").select("supplier_id").eq("product_id", id).eq("is_preferred", true).maybeSingle() : null,
    seesCustomers ? supabase.from("customers").select("id, legal_name, trade_name").eq("status", "approved").order("legal_name").limit(1000) : null,
  ]);
  const failed = [stock, movements, reservations, team, main, customers].find((r) => r?.error)?.error;
  if (failed) throw new Error(failed.message);
  const s = stock.data;
  if (!s) notFound();

  // Mercadoria de lote está com o fornecedor: a quantidade muda no lote.
  const canMove = writes && !s.lot_id;
  const unit = s.unit!;
  const person = new Map(team.data!.map((p) => [p.id, p.full_name || String(p.email)]));
  const supplierName = new Map(suppliers.map((x) => [x.id, x.name]));
  const buyers = (customers?.data ?? []).map((c) => ({ id: c.id, name: c.trade_name || c.legal_name })).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const buyer = new Map(buyers.map((c) => [c.id, c.name]));
  const rows = movements.data!;
  const undone = new Set(rows.map((m) => m.reversal_of));
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const idle = s.idle_since ? daysSince(s.idle_since) : null;
  const facts: [string, string][] = [
    ["No estoque", formatQty(s.stock_quantity, unit)],
    ["Reservado", formatQty(s.reserved_quantity, unit)],
    ["Custo médio", s.cost === null ? "Não informado" : formatBRL(s.cost)],
    ["Valor deste estoque", s.lot_id ? "É do fornecedor" : s.stock_value === null ? "Falta o custo" : formatBRL(s.stock_value)],
    ["Avisar quando chegar a", s.min_stock ? formatQty(s.min_stock, unit) : "Não definido"],
    ["Sem sair há", idle === null ? "Sem estoque" : idle === 0 ? "Menos de 1 dia" : `${idle} ${idle === 1 ? "dia" : "dias"}`],
  ];

  return (
    <div className="space-y-5">
      <Link href="/admin/estoque" className="back-link">Voltar para o estoque</Link>
      <section className="hero">
        <HeroArt />
        <div className="stagger-list relative">
          <div className="flex items-start gap-4">
            <ProductPhoto path={s.cover} alt="" className="w-16 shrink-0 rounded-2xl" />
            <div className="min-w-0 flex-1">
              <p className="text-sm text-navy-100">{s.sku}</p>
              <h1 className="break-words text-2xl font-bold leading-tight sm:text-3xl">{s.name}</h1>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-end gap-x-4 gap-y-2">
            <p className="text-sm text-navy-100">Disponível<span className="block text-4xl font-semibold leading-tight tabular-nums text-white">{Number.isInteger(s.available_quantity) && s.available_quantity! >= 0 ? <RollingNumber value={s.available_quantity!} /> : Number(s.available_quantity).toLocaleString("pt-BR")} <span className="text-lg font-medium">{unitLabel(unit, s.available_quantity!)}</span></span></p>
            <span className="mb-1.5"><Situation value={s.situation!} idle={idle ?? 0} /></span>
          </div>
          <StockButtons canMove={canMove} canReserve={canReserve} suppliers={suppliers} mainSupplier={main?.data?.supplier_id ?? ""} customers={seesCustomers ? buyers : null}
            product={{ id, name: s.name!, unit, stock: s.stock_quantity!, available: s.available_quantity!, cost: s.cost }} />
        </div>
      </section>

      {s.lot_id && <Alert tone="info" title="Vem de um lote de fornecedor">A mercadoria está com o fornecedor. A quantidade baixa sozinha quando o pedido sai e só se corrige no lote.{can(session, "lots.read") && <> <Link href={`/admin/lotes/${s.lot_id}`} className="font-medium text-accent-700 hover:underline">Abrir o lote</Link></>}</Alert>}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-5">
          {reservations.data!.length > 0 && (
            <Card className="p-5">
              <h2 className="font-semibold text-navy-950">Reservas</h2>
              <ul className="mt-2 divide-y divide-neutral-100 text-sm">
                {reservations.data!.map((r) => {
                  const expired = r.until !== null && r.until < today;
                  return (
                    <li key={r.id} className="animate-enter flex items-start gap-3 py-3.5">
                      <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-neutral-100 text-neutral-700"><Bookmark className="h-[1.125rem] w-[1.125rem]" /></span>
                      <div className="min-w-0 flex-1">
                        <p className="break-words font-medium text-navy-950">{formatQty(r.quantity, unit)} para {buyer.get(r.customer_id ?? "") ?? r.note ?? "cliente"}</p>
                        {r.customer_id && buyer.has(r.customer_id) && r.note && <p className="break-words text-neutral-800">{r.note}</p>}
                        <p className="text-neutral-600">{formatDate(r.created_at)} · {person.get(r.created_by ?? "") ?? "Sistema"}</p>
                        {r.until && <p className="mt-1"><Badge tone={expired ? "red" : "neutral"}>{expired ? "Venceu em" : "Guardar até"} {r.until.split("-").reverse().join("/")}</Badge></p>}
                      </div>
                      {r.order_id ? can(session, "orders.read") && <Link href={`/admin/pedidos/${r.order_id}`} className="shrink-0 font-medium text-accent-700 hover:underline">Ver pedido</Link> : canReserve && <ReleaseButton id={r.id} />}
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
          <Card className="p-5">
            <h2 className="font-semibold text-navy-950">Histórico</h2>
            {rows.length ? (
              <ol className="mt-1 divide-y divide-neutral-100">
                {rows.map((m, i) => (
                  <MovementRow key={m.id} unit={unit} m={{ ...m, who: person.get(m.created_by ?? "") ?? "Sistema", supplier: supplierName.get(m.supplier_id ?? ""), undone: undone.has(m.id) }}>
                    {canMove && i === 0 && m.reference_type === "manual" && m.reversal_of === null && <UndoButton id={m.id} />}
                  </MovementRow>
                ))}
              </ol>
            ) : <p className="mt-2 text-sm text-neutral-600">{canMove ? "Nada lançado ainda. Comece com uma entrada." : "Nada lançado ainda."}</p>}
            {(movements.count ?? 0) > SHOWN && <Link href={`/admin/estoque/movimentacoes?produto=${id}`} className="mt-3 inline-block text-sm font-medium text-accent-700 hover:underline">Ver os {movements.count!.toLocaleString("pt-BR")} lançamentos</Link>}
          </Card>
        </div>
        <Card className="p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold text-navy-950">Situação</h2>
            <Link href={`/admin/produtos/${id}`} className="text-sm font-medium text-accent-700 hover:underline">Ver produto</Link>
          </div>
          <Level available={s.available_quantity!} min={s.min_stock!} className="mt-4" />
          <dl className="mt-4 grid grid-cols-2 gap-4 text-sm lg:grid-cols-1 lg:gap-3">
            {facts.map(([label, value]) => <div key={label}><dt className="text-neutral-600">{label}</dt><dd className="mt-0.5 font-medium tabular-nums text-neutral-900">{value}</dd></div>)}
          </dl>
        </Card>
      </div>
    </div>
  );
}
