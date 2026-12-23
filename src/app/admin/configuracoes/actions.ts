"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbErrorMessage, textValues, type ActionState } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { aiSettingsSchema, categorySchema, companySchema, segmentSchema } from "@/lib/validation/admin";
import { remindersFromForm } from "@/lib/reminders";
import { proposalSettingsSchema } from "@/lib/validation/proposals";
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
