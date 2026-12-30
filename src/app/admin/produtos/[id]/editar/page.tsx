import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { seesCost } from "../../access";
import { brandNames, categoryOptions, categoryTree } from "../../options";
import { ProductForm } from "../../product-form";

export const metadata: Metadata = { title: "Editar produto" };

const reais = (n: number | null) => (n === null ? "" : Number(n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const qty = (n: number | null) => (n === null ? "" : Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 3 }));

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff("products.write");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: p, error } = await supabase.from("v_products").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!p) notFound();
  const [categories, brands, current] = await Promise.all([
    categoryTree(supabase, p.category_id), brandNames(supabase), supabase.from("products").select("brands(name)").eq("id", id).maybeSingle(),
  ]);
  // Sem isto, uma falha de leitura apagaria a marca ao salvar.
  if (current.error) throw new Error(current.error.message);
  return (
    <div className="lg:max-w-4xl space-y-6">
      <Link href={`/admin/produtos/${id}`} className="back-link">Voltar para o produto</Link>
      <PageHeader title={`Editar ${p.name}`} />
      <ProductForm id={id} back={`/admin/produtos/${id}`} categories={categoryOptions(categories)} brands={brands} cost={!seesCost(session) ? "hidden" : p.cost_from_purchases || p.lot_id ? "locked" : "edit"} costHint={p.lot_id ? "É o preço pedido no lote." : undefined}
        initial={{
          name: p.name ?? "", brand: current.data?.brands?.name ?? "", sku: p.sku ?? "", category_id: p.category_id ?? "", short_description: p.short_description ?? "", description: p.description ?? "",
          cost: reais(p.cost), base_price: reais(p.base_price), suggested_retail_price: reais(p.suggested_retail_price), unit: p.unit ?? "un",
          min_order_qty: qty(p.min_order_qty), min_stock: qty(p.min_stock), ean: p.ean ?? "", ncm: (p.ncm ?? "").replace(/^(\d{4})(\d{2})(\d{2})$/, "$1.$2.$3"),
        }} />
    </div>
  );
}
