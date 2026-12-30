import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert, Badge, buttonClass, Card, HeroArt } from "@/components/ui";
import { ActiveToggle } from "@/components/ui/active-toggle";
import { can, requireStaff } from "@/lib/auth/session";
import { brazilDay } from "@/lib/crm/leads";
import { formatPercent, formatQty, grossMargin, unitLabel, UNITS } from "@/lib/products";
import { createClient } from "@/lib/supabase/server";
import { cn, formatBRL, formatDate } from "@/lib/utils/format";
import { seesCost } from "../access";
import { setProductActiveAction } from "../actions";
import { supplierOptions } from "../options";
import { marginText, marginTone } from "../parts";
import { OffersCard } from "./offers";
import { Photos } from "./photos";
import { Suppliers } from "./suppliers";

export const metadata: Metadata = { title: "Produto" };

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff("products.read");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const writes = can(session, "products.write");
  const costs = seesCost(session);
  const seesSuppliers = can(session, "suppliers.read");
  const editsSuppliers = can(session, "suppliers.write");
  const supabase = await createClient();
  const [product, photos, links, options, rules, breaks, cap, brand] = await Promise.all([
    supabase.from("v_products").select("*").eq("id", id).maybeSingle(),
    supabase.from("product_images").select("id, storage_path").eq("product_id", id).order("sort_order").order("created_at"),
    seesSuppliers ? supabase.from("supplier_products").select("supplier_id, cost_price, supplier_sku, min_quantity, lead_time_days, is_preferred, suppliers(legal_name, trade_name)").eq("product_id", id) : null,
    editsSuppliers ? supplierOptions(supabase) : [],
    supabase.from("discount_rules").select("discount_percent, ends_at").match({ product_id: id, scope: "product", target: "all", is_promotion: true, active: true }).order("discount_percent", { ascending: false }).limit(1),
    supabase.from("quantity_breaks").select("min_quantity, discount_percent").eq("product_id", id).eq("active", true).order("min_quantity"),
    supabase.from("settings").select("value").eq("key", "max_total_discount_percent").maybeSingle(),
    supabase.from("products").select("brands(name)").eq("id", id).maybeSingle(),
  ]);
  const failed = [product, photos, links, rules, breaks, brand].find((r) => r?.error)?.error;
  if (failed) throw new Error(failed.message);
  const p = product.data;
  if (!p) notFound();

  const name = p.name!;
  const unit = p.unit!;
  const price = p.base_price!;
  const retail = p.suggested_retail_price;
  const suppliers = (links?.data ?? []).map((s) => ({
    id: s.supplier_id, name: s.suppliers?.trade_name || s.suppliers?.legal_name || "Fornecedor", cost: s.cost_price, sku: s.supplier_sku, min: s.min_quantity, days: s.lead_time_days, main: s.is_preferred,
  })).sort((a, b) => Number(b.main) - Number(a.main) || (a.cost ?? Infinity) - (b.cost ?? Infinity));
  const shopMargin = grossMargin(retail, price);
  const money: [string, string, string?][] = [
    ["Preço de venda", formatBRL(price), `por ${unitLabel(unit)}`],
    ...(costs ? [
      ["Custo", p.cost === null ? "Não informado" : formatBRL(p.cost), p.lot_id ? "pedido pelo fornecedor" : p.cost_from_purchases ? "média das compras" : undefined],
      ["Você ganha por venda", p.cost === null ? "Informe o custo" : formatBRL(price - p.cost)],
    ] as [string, string, string?][] : []),
    ["Preço sugerido ao lojista", retail === null ? "Não informado" : formatBRL(retail), shopMargin !== null && shopMargin > 0 ? `ele ganha ${formatPercent(shopMargin)}` : undefined],
  ];
  const today = brazilDay();
  const rule = rules.data?.[0];
  const until = rule?.ends_at ? brazilDay(new Date(rule.ends_at)) : null;
  const offers = { offer: rule ? { percent: rule.discount_percent, until, ended: until !== null && until < today } : null, breaks: (breaks.data ?? []).map((b) => ({ quantity: b.min_quantity, percent: b.discount_percent })) };
  const editsOffers = can(session, "pricing.write");
  const facts: [string, React.ReactNode][] = [
    ["Código (SKU)", p.sku],
    ["Categoria", [p.parent_category_name, p.category_name].filter(Boolean).join(" / ")],
    ["Marca", brand.data?.brands?.name],
    ["Vendido por", UNITS.find(([code]) => code === unit)?.[1] ?? unit],
    ["Mínimo por pedido", formatQty(p.min_order_qty, unit)],
    ["Código de barras", p.ean],
    ["NCM", p.ncm?.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1.$2.$3")],
    ["Cadastrado em", formatDate(p.created_at)],
  ];

  return (
    <div className="space-y-5">
      <Link href="/admin/produtos" className="back-link">Voltar para os produtos</Link>
      <section className="hero">
        <HeroArt />
        <div className="stagger-list relative">
          <p className="text-sm text-navy-100">{[p.sku, p.category_name].filter(Boolean).join(" · ")}</p>
          <h1 className="mt-1 break-words text-2xl font-bold leading-tight sm:text-3xl">{name}</h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="text-2xl font-semibold tabular-nums">{formatBRL(price)}</span>
            <Badge tone={p.active ? "green" : "neutral"}>{p.active ? "Ativo" : "Inativo"}</Badge>
            {costs && p.margin !== null && <Badge tone={marginTone(p.margin)}>{marginText(p.margin)}</Badge>}
            {p.active && <Link href={`/loja?q=${encodeURIComponent(p.sku!)}`} className="hit text-sm font-medium text-accent-500 underline-offset-2 hover:underline">Ver na loja</Link>}
          </p>
        </div>
      </section>

      {p.lot_id && <Alert tone="info" title="Vem de um lote de fornecedor">A mercadoria está com o fornecedor. Quantidade, custo e condição mudam no lote.{can(session, "lots.read") && <> <Link href={`/admin/lotes/${p.lot_id}`} className="font-medium text-accent-700 hover:underline">Abrir o lote</Link></>}</Alert>}
      {!p.active && <Alert tone="warning" title="Produto inativo">Ele não aparece na lista principal nem para os lojistas.</Alert>}
      {costs && p.margin !== null && p.margin <= 0 && <Alert tone="warning" title="Este produto não dá lucro">O preço de venda não cobre o custo. Revise um dos dois.</Alert>}

      <div className="grid items-start gap-5 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <Photos productId={id} name={name} canWrite={writes} photos={photos.data!.map((i) => ({ id: i.id, path: i.storage_path }))} />
        <div className="min-w-0 space-y-5">
          <Card className="p-5">
            <h2 className="font-semibold text-navy-950">Preço e margem</h2>
            <dl className="mt-3 grid grid-cols-2 gap-4 text-sm">
              {money.map(([label, value, note]) => (
                <div key={label}><dt className="text-neutral-600">{label}</dt><dd className="mt-0.5 text-base font-semibold tabular-nums text-navy-950">{value}{note && <span className="block text-xs font-normal text-neutral-600">{note}</span>}</dd></div>
              ))}
            </dl>
            {costs && p.margin !== null && p.margin > 0 && (
              <div className="mt-4 text-sm">
                <div className="flex justify-between text-neutral-700"><span>Margem bruta</span><span className="font-medium tabular-nums text-navy-950">{formatPercent(p.margin)}</span></div>
                <div aria-hidden className="mt-1.5 h-2.5 overflow-hidden rounded-r bg-accent-50"><div className="animate-grow-x h-full origin-left rounded-r bg-chart" style={{ width: `${p.margin}%` }} /></div>
              </div>
            )}
          </Card>
          {(editsOffers || rule || offers.breaks.length > 0) && <OffersCard productId={id} unit={unit} price={price} cost={costs ? p.cost : null} cap={Number(cap.data?.value ?? 60)} today={today} value={offers} canWrite={editsOffers} />}
          <Card className="p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold text-navy-950">Estoque</h2>
              {can(session, "inventory.read") && <Link href={`/admin/estoque/${id}`} className={buttonClass("outline", "sm")}>{can(session, "inventory.write") && !p.lot_id ? "Movimentar" : "Ver estoque"}</Link>}
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-4 text-sm">
              {([["Disponível", p.available_quantity], ["Reservado", p.reserved_quantity], ["Avisar em", p.min_stock]] as const).map(([label, n], i) => (
                <div key={label}><dt className="text-neutral-600">{label}</dt><dd className={cn("mt-0.5 tabular-nums text-navy-950", i ? "font-medium" : "text-base font-semibold")}>{formatQty(n, unit)}</dd></div>
              ))}
            </dl>
          </Card>
          {seesSuppliers && <Suppliers productId={id} name={name} unit={unit} items={suppliers} options={options} canWrite={editsSuppliers} />}
          <Card className="p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold text-navy-950">Dados do produto</h2>
              {writes && <Link href={`/admin/produtos/${id}/editar`} className={buttonClass("outline", "sm")}>Editar</Link>}
            </div>
            {p.short_description && <p className="mt-3 break-words text-sm font-medium text-neutral-900">{p.short_description}</p>}
            {p.description && <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-neutral-800">{p.description}</p>}
            <dl className="mt-4 grid gap-x-4 gap-y-3 text-sm sm:grid-cols-2">
              {facts.map(([label, value]) => <div key={label}><dt className="text-neutral-600">{label}</dt><dd className="break-words text-neutral-900">{value || "Não informado"}</dd></div>)}
            </dl>
            {writes && <div className="mt-5 border-t border-neutral-100 pt-4"><ActiveToggle key={String(p.active)} id={id} active={p.active!} noun="produto" note="Ele sai da lista e deixa de aparecer para os lojistas. O histórico continua guardado." action={setProductActiveAction} /></div>}
          </Card>
        </div>
      </div>
    </div>
  );
}
