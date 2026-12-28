"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbErrorMessage, textValues, type ActionState } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { aiSettingsSchema, categorySchema, companySchema, segmentSchema } from "@/lib/validation/admin";
import { remindersFromForm } from "@/lib/reminders";
import { money } from "@/lib/validation/leads";
import { proposalSettingsSchema } from "@/lib/validation/proposals";
import { weightsSchema } from "@/lib/validation/match";
import { fieldErrors } from "@/lib/validation/schemas";

const id = z.string().uuid();
const DENIED = "Registro não encontrado ou sem permissão para alterá-lo.";

/* ------------------------------- Empresa ------------------------------- */
export async function saveCompanyAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("settings.write");
  const values = textValues(formData);
  const parsed = companySchema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("settings").update({ value: parsed.data }).eq("key", "company").select("key");
  if (error) return { error: dbErrorMessage(error), values };
  if (!data.length) return { error: DENIED, values };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Dados da empresa salvos." };
}

/* ------------------------------ Propostas ------------------------------ */
export async function saveProposalSettingsAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("settings.write");
  const values = textValues(formData);
  const parsed = proposalSettingsSchema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  const supabase = await createClient();
  const { data, error } = await supabase.from("settings").update({ value: parsed.data }).eq("key", "proposals").select("key");
  if (error) return { error: dbErrorMessage(error), values };
  if (!data.length) return { error: DENIED, values };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Regras das propostas salvas.", values };
}

/** Pesos da nota dos lotes (0 a 100, somando 100). */
export async function saveScoreWeightsAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("settings.write");
  const values = textValues(formData);
  const parsed = weightsSchema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  const supabase = await createClient();
  const { data, error } = await supabase.from("settings").update({ value: parsed.data }).eq("key", "lot_score").select("key");
  if (error) return { error: dbErrorMessage(error), values };
  if (!data.length) return { error: DENIED, values };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Pesos salvos. As notas já usam os novos valores.", values };
}

/* -------------------------------- Loja --------------------------------- */
export async function saveStoreAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("settings.write");
  const values = textValues(formData);
  const min = money.safeParse(values.min_order_amount ?? "");
  if (!min.success) return { fields: { min_order_amount: min.error.issues[0]!.message }, values };
  const supabase = await createClient();
  const open = values.store_open === "on";
  const saved = await Promise.all(([["show_prices_public", values.show_prices_public === "on"], ["min_order_amount", min.data ?? 0], ["store_open", open]] as const)
    .map(([key, value]) => supabase.from("settings").update({ value }).eq("key", key).select("key")));
  const error = saved.find((r) => r.error)?.error;
  if (error) return { error: dbErrorMessage(error), values };
  if (saved.some((r) => !r.data?.length)) return { error: DENIED, values };
  revalidatePath("/", "layout");
  return { ok: true, message: open ? "Salvo. A loja está aberta." : "Salvo. A loja está fechada: só a equipe vê.", values };
}

const tierSchema = z.object({
  id,
  discount: z.string().transform((v) => Number(v.replace("%", "").replace(",", ".").trim() || 0)).refine((v) => v >= 0 && v <= 90, "De 0 a 90"),
  min: money,
  days: z.string().transform((v) => Number(v.trim() || 0)).refine((v) => Number.isInteger(v) && v >= 0 && v <= 365, "De 0 a 365"),
});
export type TierInput = { id: string; name: string; discount: string; min: string; days: string };
export async function saveTiersAction(input: TierInput[]): Promise<ActionState> {
  await requireStaff("pricing.write");
  const parsed = z.array(tierSchema).min(1).max(20).safeParse(input);
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const saved = await Promise.all(parsed.data.map((t) => supabase.from("customer_tiers")
    .update({ discount_percent: t.discount, min_order_amount: t.min, payment_terms_days: t.days }).eq("id", t.id).select("id")));
  const error = saved.find((r) => r.error)?.error;
  if (error) return { error: dbErrorMessage(error) };
  if (saved.some((r) => !r.data?.length)) return { error: DENIED };
  revalidatePath("/", "layout");
  return { ok: true, message: "Níveis salvos. Os preços da loja já mudaram." };
}

/* ------------------------------ Lembretes ------------------------------ */
export async function saveRemindersAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("settings.write");
  const values = textValues(formData);
  const parsed = remindersFromForm(values);
  if ("fields" in parsed) return { fields: parsed.fields, values };
  const supabase = await createClient();
  const { data, error } = await supabase.from("settings").update({ value: parsed.value }).eq("key", "reminders").select("key");
  if (error) return { error: dbErrorMessage(error), values };
  if (!data.length) return { error: DENIED, values };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Lembretes salvos.", values };
}
export async function checkRemindersAction(): Promise<ActionState> {
  await requireStaff("settings.write");
  const { data, error } = await (await createClient()).rpc("check_reminders_now");
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/admin", "layout");
  return { ok: true, message: !data ? "Conferido: nenhum aviso novo." : data === 1 ? "Conferido: 1 aviso novo enviado à equipe." : `Conferido: ${data} avisos novos enviados à equipe.` };
}

/* ------------------------ Inteligência artificial ---------------------- */
export async function saveAiAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("settings.write");
  const values = textValues(formData);
  const parsed = aiSettingsSchema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  const supabase = await createClient();
  const { data, error } = await supabase.from("settings").update({ value: parsed.data }).eq("key", "ai").select("key");
  if (error) return { error: dbErrorMessage(error), values };
  if (!data.length) return { error: DENIED, values };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Configurações da IA salvas.", values };
}

/* ------------------------------ Segmentos ------------------------------ */
export async function saveSegmentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("segments.write");
  const values = textValues(formData);
  const parsed = segmentSchema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const { data, error } = values.id
    ? await supabase.from("segments").update(parsed.data).eq("id", values.id).select("id")
    : await supabase.from("segments").insert(parsed.data).select("id");
  if (error) return { error: dbErrorMessage(error, { "23505": "Já existe um segmento com esse nome." }), values };
  if (!data.length) return { error: DENIED, values };
  revalidatePath("/admin", "layout");
  return { ok: true, message: values.id ? "Segmento atualizado." : `Segmento “${parsed.data.name}” criado.` };
}

/* ------------------------------ Categorias ----------------------------- */
export async function saveCategoryAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("products.write");
  const values = textValues(formData);
  const parsed = categorySchema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const { data, error } = values.id
    ? await supabase.from("categories").update(parsed.data).eq("id", values.id).select("id")
    : await supabase.from("categories").insert(parsed.data).select("id");
  if (error) return { error: dbErrorMessage(error, { "23505": "Já existe uma categoria com esse nome neste nível." }), values };
  if (!data.length) return { error: DENIED, values };
  revalidatePath("/admin", "layout");
  return { ok: true, message: values.id ? "Categoria atualizada." : `Categoria “${parsed.data.name}” criada.` };
}

/* ---------------------- Ativar, desativar e excluir --------------------- */
const rowActionSchema = z.object({
  table: z.enum(["segments", "categories"]),
  id,
  op: z.enum(["activate", "deactivate", "delete"]),
});

export async function rowAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = rowActionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Ação inválida." };
  const { table, op, id: rowId } = parsed.data;
  await requireStaff(table === "segments" ? "segments.write" : "products.write");

  const supabase = await createClient();
  const { data, error } = op === "delete"
    ? await supabase.from(table).delete().eq("id", rowId).select("id")
    : await supabase.from(table).update({ active: op === "activate" }).eq("id", rowId).select("id");
  if (error) {
    return { error: dbErrorMessage(error, { "23503": "Está em uso por outros cadastros. Desative em vez de excluir." }) };
  }
  if (!data.length) return { error: DENIED };
  revalidatePath("/admin", "layout");
  return { ok: true };
}
