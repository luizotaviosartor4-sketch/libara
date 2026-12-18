"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionState } from "@/components/admin";
import { can, requireStaff } from "@/lib/auth/session";
import { dbError, formObject, invalid } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import {
  discountRuleSchema, priceListItemSchema, priceListSchema, quantityBreakSchema, tierSchema,
} from "@/lib/validation/catalog";

const uuid = z.string().uuid();

function revalidatePricing() {
  revalidatePath("/admin/precos", "layout");
  revalidatePath("/", "layout");
}

async function productIdBySku(sku: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("products").select("id").eq("sku", sku.trim().toUpperCase()).maybeSingle();
  return (data as { id: string } | null)?.id ?? null;
}

/* ----------------------------------- níveis ----------------------------------- */

export async function saveTierAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("pricing.write");
  const parsed = tierSchema.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  const { id, ...row } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("customer_tiers").update(row).eq("id", id);
  if (error) return dbError(error);
  revalidatePricing();
  return { ok: true, message: "Nível salvo." };
}

/* ------------------------------- tabelas de preço ------------------------------- */

export async function savePriceListAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("pricing.write");
  const id = uuid.safeParse(formData.get("id"));
  const parsed = priceListSchema.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  const supabase = await createClient();
  if (id.success) {
    const { error } = await supabase.from("price_lists").update(parsed.data).eq("id", id.data);
    if (error) return dbError(error);
    revalidatePricing();
    return { ok: true, message: "Tabela salva." };
  }
  const { data, error } = await supabase.from("price_lists").insert(parsed.data).select("id").single();
  if (error) return dbError(error);
  revalidatePricing();
  redirect(`/admin/precos/tabelas/${(data as { id: string }).id}`);
}

export async function deletePriceListAction(formData: FormData) {
  await requireStaff("pricing.write");
  const id = uuid.parse(formData.get("id"));
  const supabase = await createClient();
  // Clientes vinculados voltam para o preço base (on delete set null).
  await supabase.from("price_lists").delete().eq("id", id);
  revalidatePricing();
  redirect("/admin/precos/tabelas");
}

export async function addPriceListItemAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("pricing.write");
  const parsed = priceListItemSchema.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  const productId = await productIdBySku(parsed.data.sku);
  if (!productId) return { error: "SKU não encontrado.", errors: { sku: "SKU não encontrado" } };
  const supabase = await createClient();
  const { error } = await supabase.from("price_list_items").upsert(
    { price_list_id: parsed.data.price_list_id, product_id: productId, price: parsed.data.price },
    { onConflict: "price_list_id,product_id" },
  );
  if (error) return dbError(error);
  revalidatePricing();
  return { ok: true, message: `Preço de ${parsed.data.sku.toUpperCase()} salvo.` };
}

export async function removePriceListItemAction(formData: FormData) {
  await requireStaff("pricing.write");
  const listId = uuid.parse(formData.get("price_list_id"));
  const productId = uuid.parse(formData.get("product_id"));
  const supabase = await createClient();
  await supabase.from("price_list_items").delete().eq("price_list_id", listId).eq("product_id", productId);
  revalidatePricing();
}

/* ----------------------------- descontos e promoções ----------------------------- */

export async function saveDiscountRuleAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("pricing.write");
  const id = uuid.safeParse(formData.get("id"));
  const parsed = discountRuleSchema.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  const r = parsed.data;

  let productId: string | null = null;
  if (r.scope === "product") {
    productId = await productIdBySku(r.product_sku!);
    if (!productId) return { error: "SKU não encontrado.", errors: { product_sku: "SKU não encontrado" } };
  }
  // Datas do formulário estão no horário de Brasília.
  const toTs = (v: string | null) => (v ? `${v.slice(0, 16)}:00-03:00` : null);
  const row = {
    name: r.name, description: r.description, is_promotion: r.is_promotion, scope: r.scope,
    category_id: r.scope === "category" ? r.category_id : null,
    brand_id: r.scope === "brand" ? r.brand_id : null,
    product_id: productId,
    target: r.target,
    tier_id: r.target === "tier" ? r.tier_id : null,
    customer_id: r.target === "customer" ? r.customer_id : null,
    discount_percent: r.discount_percent, min_quantity: r.min_quantity,
    starts_at: toTs(r.starts_at), ends_at: toTs(r.ends_at), active: r.active,
  };

  const supabase = await createClient();
  const { error } = id.success
    ? await supabase.from("discount_rules").update(row).eq("id", id.data)
    : await supabase.from("discount_rules").insert(row);
  if (error) return dbError(error);
  revalidatePricing();
  if (!id.success) redirect("/admin/precos/descontos?criada=1");
  return { ok: true, message: "Regra salva." };
}

export async function toggleDiscountRuleAction(formData: FormData) {
  await requireStaff("pricing.write");
  const id = uuid.parse(formData.get("id"));
  const supabase = await createClient();
  await supabase.from("discount_rules").update({ active: formData.get("active") === "true" }).eq("id", id);
  revalidatePricing();
}

export async function deleteDiscountRuleAction(formData: FormData) {
  await requireStaff("pricing.write");
  const id = uuid.parse(formData.get("id"));
  const supabase = await createClient();
  await supabase.from("discount_rules").delete().eq("id", id);
  revalidatePricing();
  redirect("/admin/precos/descontos");
}

/* ---------------------------- faixas por quantidade ---------------------------- */

export async function saveQuantityBreakAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("pricing.write");
  const parsed = quantityBreakSchema.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  const q = parsed.data;
  let productId: string | null = null;
  if (q.applies_to === "product") {
    productId = await productIdBySku(q.product_sku!);
    if (!productId) return { error: "SKU não encontrado.", errors: { product_sku: "SKU não encontrado" } };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("quantity_breaks").insert({
    product_id: productId,
    category_id: q.applies_to === "category" ? q.category_id : null,
    min_quantity: q.min_quantity,
    discount_percent: q.discount_percent,
  });
  if (error) return dbError(error);
  revalidatePricing();
  return { ok: true, message: "Faixa criada." };
}

export async function toggleQuantityBreakAction(formData: FormData) {
  await requireStaff("pricing.write");
  const id = uuid.parse(formData.get("id"));
  const supabase = await createClient();
  await supabase.from("quantity_breaks").update({ active: formData.get("active") === "true" }).eq("id", id);
  revalidatePricing();
}

export async function deleteQuantityBreakAction(formData: FormData) {
  await requireStaff("pricing.write");
  const id = uuid.parse(formData.get("id"));
  const supabase = await createClient();
  await supabase.from("quantity_breaks").delete().eq("id", id);
  revalidatePricing();
}

/* ---------------------------------- simulador ---------------------------------- */

export type SimulationState = ActionState & {
  quote?: {
    product: string; sku: string; customer: string; quantity: number; list_price: number; tier_discount: number;
    rule_discount: number; rule_name: string | null; quantity_discount: number; total_discount: number;
    unit_price: number; line_total: number; base_price: number; from_price_list: boolean;
  };
};

const simSchema = z.object({
  customer_id: z.string().uuid({ message: "Escolha o cliente" }),
  sku: z.string().trim().min(1, "Informe o SKU").max(40),
  quantity: z.coerce.number().int().min(1, "Quantidade mínima 1").max(100_000),
});

export async function simulateAction(_prev: SimulationState, formData: FormData): Promise<SimulationState> {
  const session = await requireStaff();
  if (!can(session, "pricing.write") && !can(session, "customers.read")) return { error: "Sem permissão." };
  const parsed = simSchema.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createClient();
  const [{ data: product }, { data: customer }] = await Promise.all([
    supabase.from("products").select("id, name, sku, base_price").eq("sku", parsed.data.sku.toUpperCase()).maybeSingle(),
    supabase.from("customers").select("id, legal_name, trade_name").eq("id", parsed.data.customer_id).maybeSingle(),
  ]);
  if (!product) return { error: "SKU não encontrado.", errors: { sku: "SKU não encontrado" } };
  if (!customer) return { error: "Cliente não encontrado." };
  const p = product as { id: string; name: string; sku: string; base_price: number };
  const c = customer as { legal_name: string; trade_name: string | null };

  const { data, error } = await supabase.rpc("quote_for_customer", {
    p_customer: parsed.data.customer_id, p_product: p.id, p_qty: parsed.data.quantity,
  });
  if (error) return dbError(error);
  if (!data) return { error: "Produto inativo: não há preço de venda." };
  const q = data as Record<string, number | string | null>;
  return {
    ok: true,
    quote: {
      product: p.name, sku: p.sku, customer: c.trade_name || c.legal_name, quantity: Number(q.quantity),
      list_price: Number(q.list_price), tier_discount: Number(q.tier_discount), rule_discount: Number(q.rule_discount),
      rule_name: (q.rule_name as string | null) ?? null, quantity_discount: Number(q.quantity_discount),
      total_discount: Number(q.total_discount), unit_price: Number(q.unit_price), line_total: Number(q.line_total),
      base_price: Number(p.base_price), from_price_list: Number(q.list_price) !== Number(p.base_price),
    },
  };
}
