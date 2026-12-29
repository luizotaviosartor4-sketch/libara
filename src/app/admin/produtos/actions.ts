"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { dbErrorMessage, textValues, type ActionState } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import { brazilDay } from "@/lib/crm/leads";
import { MAX_PHOTOS, thumbPath } from "@/lib/products";
import { createClient } from "@/lib/supabase/server";
import { offerSchema, productSchema, productSupplierSchema } from "@/lib/validation/products";
import { fieldErrors } from "@/lib/validation/schemas";

const uuid = z.string().uuid();
const DENIED = "Registro não encontrado ou sem permissão para alterá-lo.";

/** Cria (sem "id") ou altera um produto. Estoque não passa por aqui: só muda por movimentação. */
export async function saveProductAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("products.write");
  const values = textValues(formData);
  const parsed = productSchema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  const id = values.id ? uuid.safeParse(values.id) : null;
  const supplier = values.supplier_id ? uuid.safeParse(values.supplier_id) : null;
  if ((id && !id.success) || (supplier && !supplier.success)) return { error: DENIED, values };

  const { brand, ...product } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_product", {
    // O gerador de tipos não marca parâmetros que aceitam nulo. "cost" ausente (undefined) não vai no JSON.
    p_id: (id?.data ?? null) as string, p_data: product, ...(supplier?.data && { p_supplier: supplier.data }),
  });
  if (error?.code === "23505") return { fields: { sku: "Já existe um produto com este código" }, values };
  if (error) return { error: dbErrorMessage(error, { "23503": "A categoria ou o fornecedor não existe mais. Recarregue a página." }), values };
  if (brand !== undefined) {
    const { error: failed } = await supabase.rpc("set_product_brand", { p_product: data, p_name: brand ?? "" });
    // No cadastro novo o produto já existe: segue para a ficha em vez de deixar cadastrar de novo.
    if (failed && id) return { error: dbErrorMessage(failed), values };
    if (failed) console.error("[marca]", failed.message);
  }
  revalidatePath("/admin", "layout");
  redirect(`/admin/produtos/${data}`);
}

/** Produto inativo sai da lista e da vitrine, mas o histórico continua guardado. */
export async function setProductActiveAction(id: string, active: boolean): Promise<ActionState> {
  await requireStaff("products.write");
  if (!uuid.safeParse(id).success || typeof active !== "boolean") return { error: DENIED };
  const supabase = await createClient();
  const { data, error } = await supabase.from("products").update({ active }).eq("id", id).select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (!data.length) return { error: DENIED };
  revalidatePath("/admin", "layout");
  return { ok: true };
}

/* ----------------------------- Fornecedores ---------------------------- */
export async function saveProductSupplierAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("suppliers.write");
  const values = textValues(formData);
  const parsed = productSupplierSchema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  if (!uuid.safeParse(values.product_id).success) return { error: DENIED, values };
  const { supplier_id, ...data } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_product_supplier", { p_product: values.product_id!, p_supplier: supplier_id, p_data: data });
  if (error) return { error: dbErrorMessage(error, { "23503": DENIED }), values };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Fornecedor do produto salvo." };
}

export async function removeProductSupplierAction(product: string, supplier: string): Promise<ActionState> {
  await requireStaff("suppliers.write");
  if (!uuid.safeParse(product).success || !uuid.safeParse(supplier).success) return { error: DENIED };
  const supabase = await createClient();
  const { data, error } = await supabase.from("supplier_products").delete().eq("product_id", product).eq("supplier_id", supplier).select("product_id");
  if (error) return { error: dbErrorMessage(error) };
  if (!data.length) return { error: DENIED };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Fornecedor retirado deste produto." };
}

/* -------------------------------- Fotos -------------------------------- */
/** O aparelho reduz a foto antes de enviar; aqui só entra JPEG de verdade, conferido pelo conteúdo. */
async function jpeg(value: FormDataEntryValue | null, max: number): Promise<Uint8Array | null> {
  if (!(value instanceof File) || value.size < 4 || value.size > max) return null;
  const bytes = new Uint8Array(await value.arrayBuffer());
  return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? bytes : null;
}

export async function addPhotoAction(formData: FormData): Promise<ActionState> {
  await requireStaff("products.write");
  const product = uuid.safeParse(formData.get("product_id"));
  const [full, small] = await Promise.all([jpeg(formData.get("full"), 1_500_000), jpeg(formData.get("small"), 200_000)]);
  if (!product.success) return { error: DENIED };
  if (!full || !small) return { error: "Não foi possível ler esta foto. Tente outra." };

  const supabase = await createClient();
  const { data: current, error } = await supabase.from("products").select("id, product_images(sort_order)").eq("id", product.data).maybeSingle();
  if (error) return { error: dbErrorMessage(error) };
  if (!current) return { error: DENIED };
  if (current.product_images.length >= MAX_PHOTOS) return { error: `Cada produto aceita até ${MAX_PHOTOS} fotos.` };

  const path = `${product.data}/${randomUUID()}.jpg`;
  const bucket = supabase.storage.from("products");
  const options = { contentType: "image/jpeg", cacheControl: "31536000" };
  const sent = await Promise.all([bucket.upload(path, full, options), bucket.upload(thumbPath(path), small, options)]);
  const order = Math.max(-1, ...current.product_images.map((i) => i.sort_order)) + 1;
  const row = sent.some((r) => r.error) ? null : await supabase.from("product_images").insert({ product_id: product.data, storage_path: path, sort_order: order });
  if (!row || row.error) {
    console.error("[foto]", sent.find((r) => r.error)?.error?.message ?? row?.error?.message);
    await bucket.remove([path, thumbPath(path)]); // não deixa arquivo solto
    return { error: "Não foi possível guardar a foto. Tente novamente." };
  }
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function photoAction(id: string, op: "cover" | "remove"): Promise<ActionState> {
  await requireStaff("products.write");
  if (!uuid.safeParse(id).success) return { error: DENIED };
  const supabase = await createClient();
  if (op === "remove") {
    const { data, error } = await supabase.from("product_images").delete().eq("id", id).select("storage_path");
    if (error) return { error: dbErrorMessage(error) };
    if (!data.length) return { error: DENIED };
    const path = data[0]!.storage_path;
    const { error: left } = await supabase.storage.from("products").remove([path, thumbPath(path)]);
    if (left) console.error("[foto] arquivo não removido", path, left.message);
  } else {
    const { data: photo } = await supabase.from("product_images").select("product_id").eq("id", id).maybeSingle();
    if (!photo) return { error: DENIED };
    const { data: first } = await supabase.from("product_images").select("sort_order").eq("product_id", photo.product_id).order("sort_order").limit(1).single();
    const { data, error } = await supabase.from("product_images").update({ sort_order: (first?.sort_order ?? 0) - 1 }).eq("id", id).select("id");
    if (error) return { error: dbErrorMessage(error) };
    if (!data.length) return { error: DENIED };
  }
  revalidatePath("/admin", "layout");
  return { ok: true, message: op === "cover" ? "Esta é a nova capa." : "Foto removida." };
}

/** Oferta e "leve mais, pague menos". O preço final é sempre calculado no banco: compute_price(). */
export async function saveOffersAction(id: string, input: unknown): Promise<ActionState> {
  await requireStaff("pricing.write");
  if (!uuid.safeParse(id).success) return { error: DENIED };
  const supabase = await createClient();
  const { data: cap } = await supabase.from("settings").select("value").eq("key", "max_total_discount_percent").maybeSingle();
  const parsed = offerSchema(Number(cap?.value ?? 60), brazilDay()).safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]!.message };
  const { offer, breaks } = parsed.data;
  const fail = (error: Parameters<typeof dbErrorMessage>[0]): ActionState => ({ error: dbErrorMessage(error) });

  const [rules, old] = await Promise.all([
    supabase.from("discount_rules").select("id").match({ product_id: id, scope: "product", target: "all", is_promotion: true }),
    supabase.from("quantity_breaks").select("id").eq("product_id", id),
  ]);
  if (rules.error) return fail(rules.error);
  if (old.error) return fail(old.error);

  // Grava o novo antes de apagar o antigo: se cair no meio, nenhum desconto se perde.
  if (offer) {
    const row = { name: "Oferta do produto", scope: "product" as const, target: "all" as const, product_id: id, is_promotion: true, active: true, discount_percent: offer.percent, starts_at: null, ends_at: offer.until ? `${offer.until}T23:59:59-03:00` : null };
    const [current, ...extra] = rules.data;
    const { data, error } = current ? await supabase.from("discount_rules").update(row).eq("id", current.id).select("id") : await supabase.from("discount_rules").insert(row).select("id");
    if (error) return fail(error);
    if (!data.length) return { error: DENIED };
    if (extra.length) { const { error: e } = await supabase.from("discount_rules").delete().in("id", extra.map((r) => r.id)); if (e) return fail(e); }
  } else if (rules.data.length) {
    const { error } = await supabase.from("discount_rules").delete().in("id", rules.data.map((r) => r.id));
    if (error) return fail(error);
  }
  if (breaks.length) {
    const { error } = await supabase.from("quantity_breaks").insert(breaks.map((b) => ({ product_id: id, min_quantity: b.quantity, discount_percent: b.percent })));
    if (error) return fail(error);
  }
  if (old.data.length) {
    const { error } = await supabase.from("quantity_breaks").delete().in("id", old.data.map((b) => b.id));
    if (error) return fail(error);
  }
  revalidatePath("/admin", "layout");
  revalidatePath("/loja", "layout");
  return { ok: true, message: offer || breaks.length ? "Oferta salva. Os lojistas já veem o preço novo." : "Descontos retirados. Vale o preço de tabela." };
}
