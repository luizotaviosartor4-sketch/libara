"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionState } from "@/components/admin";
import { requireStaff } from "@/lib/auth/session";
import { dbError, formObject, invalid } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { brandSchema, buildSpecs, categorySchema, productSchema } from "@/lib/validation/catalog";

function revalidateCatalog() {
  revalidatePath("/admin/produtos", "layout");
  revalidatePath("/", "layout");
}

/* --------------------------------- produtos --------------------------------- */

export async function saveProductAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("products.write");
  const id = z.string().uuid().safeParse(formData.get("id"));
  const parsed = productSchema.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);

  const specs = buildSpecs(formData.getAll("spec_key"), formData.getAll("spec_value"));
  const row = { ...parsed.data, slug: parsed.data.slug ?? "", specs };

  const supabase = await createClient();
  if (id.success) {
    const { error } = await supabase.from("products").update(row).eq("id", id.data);
    if (error) return dbError(error);
    revalidateCatalog();
    return { ok: true, message: "Produto salvo." };
  }

  // Produto nasce com estoque zero; o saldo entra por movimentação de estoque (Etapa 4).
  const { data, error } = await supabase.from("products").insert(row).select("id").single();
  if (error) return dbError(error);
  revalidateCatalog();
  redirect(`/admin/produtos/${(data as { id: string }).id}?criado=1`);
}

const IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export async function uploadImagesAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("products.write");
  const productId = z.string().uuid().safeParse(formData.get("product_id"));
  if (!productId.success) return { error: "Produto inválido." };
  const files = formData.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return { error: "Escolha ao menos uma foto." };
  if (files.length > 8) return { error: "Envie no máximo 8 fotos por vez." };
  for (const f of files) {
    if (!IMAGE_TYPES[f.type]) return { error: `“${f.name}”: use JPG, PNG ou WebP.` };
    if (f.size > MAX_IMAGE_BYTES) return { error: `“${f.name}” passa de 5 MB.` };
  }

  const supabase = await createClient();
  const { data: last } = await supabase.from("product_images").select("sort_order")
    .eq("product_id", productId.data).order("sort_order", { ascending: false }).limit(1).maybeSingle();
  let order = ((last as { sort_order: number } | null)?.sort_order ?? -1) + 1;
  const alt = String(formData.get("alt") ?? "").trim().slice(0, 200) || null;

  for (const f of files) {
    const path = `${productId.data}/${randomUUID()}.${IMAGE_TYPES[f.type]}`;
    const up = await supabase.storage.from("products").upload(path, f, { contentType: f.type, cacheControl: "31536000", upsert: false });
    if (up.error) return { error: `Falha ao enviar “${f.name}”: ${up.error.message}` };
    const { error } = await supabase.from("product_images").insert({ product_id: productId.data, storage_path: path, alt, sort_order: order++ });
    if (error) {
      await supabase.storage.from("products").remove([path]);
      return dbError(error);
    }
  }
  revalidateCatalog();
  return { ok: true, message: files.length === 1 ? "Foto enviada." : `${files.length} fotos enviadas.` };
}

export async function deleteImageAction(formData: FormData) {
  await requireStaff("products.write");
  const id = z.string().uuid().parse(formData.get("image_id"));
  const supabase = await createClient();
  const { data } = await supabase.from("product_images").delete().eq("id", id).select("storage_path").maybeSingle();
  const path = (data as { storage_path: string } | null)?.storage_path;
  if (path) await supabase.storage.from("products").remove([path]);
  revalidateCatalog();
}

/** Torna a foto a capa (primeira) mantendo a ordem relativa das demais. */
export async function setCoverImageAction(formData: FormData) {
  await requireStaff("products.write");
  const id = z.string().uuid().parse(formData.get("image_id"));
  const productId = z.string().uuid().parse(formData.get("product_id"));
  const supabase = await createClient();
  const { data } = await supabase.from("product_images").select("id").eq("product_id", productId).order("sort_order");
  const ids = ((data ?? []) as { id: string }[]).map((r) => r.id);
  const ordered = [id, ...ids.filter((x) => x !== id)];
  await Promise.all(ordered.map((imgId, i) => supabase.from("product_images").update({ sort_order: i }).eq("id", imgId)));
  revalidateCatalog();
}

export async function toggleProductActiveAction(formData: FormData) {
  await requireStaff("products.write");
  const id = z.string().uuid().parse(formData.get("id"));
  const active = formData.get("active") === "true";
  const supabase = await createClient();
  await supabase.from("products").update({ active }).eq("id", id);
  revalidateCatalog();
}

/* -------------------------------- categorias -------------------------------- */

export async function saveCategoryAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("products.write");
  const id = z.string().uuid().safeParse(formData.get("id"));
  const parsed = categorySchema.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  if (id.success && parsed.data.parent_id === id.data) return { error: "A categoria não pode ser pai dela mesma.", errors: { parent_id: "Escolha outra" } };

  const row = { ...parsed.data, slug: parsed.data.slug ?? "" };
  const supabase = await createClient();
  const { error } = id.success
    ? await supabase.from("categories").update(row).eq("id", id.data)
    : await supabase.from("categories").insert(row);
  if (error) return dbError(error);
  revalidateCatalog();
  return { ok: true, message: id.success ? "Categoria salva." : "Categoria criada." };
}

export async function deleteCategoryAction(formData: FormData) {
  await requireStaff("products.write");
  const id = z.string().uuid().parse(formData.get("id"));
  const supabase = await createClient();
  // Produtos e subcategorias ficam sem categoria (on delete set null) — a tela avisa antes.
  await supabase.from("categories").delete().eq("id", id);
  revalidateCatalog();
}

/* ---------------------------------- marcas ---------------------------------- */

export async function saveBrandAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("products.write");
  const id = z.string().uuid().safeParse(formData.get("id"));
  const parsed = brandSchema.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  const row = { ...parsed.data, slug: parsed.data.slug ?? "" };
  const supabase = await createClient();
  const { error } = id.success
    ? await supabase.from("brands").update(row).eq("id", id.data)
    : await supabase.from("brands").insert(row);
  if (error) return dbError(error);
  revalidateCatalog();
  return { ok: true, message: id.success ? "Marca salva." : "Marca criada." };
}
