"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { dbErrorMessage, textValues, type ActionState } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { buyerSchema, priceSchema } from "@/lib/validation/match";
import { fieldErrors } from "@/lib/validation/schemas";

const uuid = z.string().uuid();
const refresh = () => revalidatePath("/admin", "layout");

/** O que a loja procura. O endereço traz o lead ou o cliente; o banco confere a permissão. */
export async function saveBuyerAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireStaff("crm.write");
  const values = textValues(formData), id = uuid.safeParse(values.target_id);
  if (!id.success || !["lead", "customer"].includes(values.target ?? "")) return { error: "Loja não encontrada." };
  const list = (k: string) => formData.getAll(k).map(String);
  const parsed = buyerSchema.safeParse({ ...values, category_ids: list("category_ids"), conditions: list("conditions"), states: list("states"), channels: list("channels"), looking: values.looking === "yes" });
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  const column = values.target === "lead" ? "lead_id" : "customer_id";
  const supabase = await createClient();
  const { error } = await supabase.from("buyer_profiles").upsert({ ...parsed.data, [column]: id.data, updated_by: session.userId }, { onConflict: column });
  if (error) return { error: dbErrorMessage(error, { "23503": "Esta loja não existe mais." }) };
  refresh();
  redirect(values.target === "lead" ? `/admin/aquisicao/${id.data}` : `/admin/clientes/${id.data}`);
}

export async function addPriceAction(formData: FormData): Promise<ActionState> {
  await requireStaff("lots.read");
  const parsed = priceSchema.safeParse(textValues(formData));
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("market_prices").insert({ ...parsed.data, price: parsed.data.price! });
  if (error) return { error: dbErrorMessage(error, { "23503": "Este lote não existe mais." }) };
  refresh();
  return { ok: true, message: "Preço guardado." };
}

export async function removePriceAction(id: string): Promise<ActionState> {
  await requireStaff("lots.read");
  if (!uuid.safeParse(id).success) return { error: "Preço não encontrado." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("market_prices").delete().eq("id", id).select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (!data.length) return { error: "Só quem anotou o preço pode apagar." };
  refresh();
  return { ok: true, message: "Preço apagado." };
}
