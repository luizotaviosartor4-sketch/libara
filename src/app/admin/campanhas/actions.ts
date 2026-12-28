"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { campaignCode } from "@/lib/acquisition";
import { dbErrorMessage, textValues, type ActionState } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { attributionSchema, campaignSchema } from "@/lib/validation/acquisition";
import { fieldErrors } from "@/lib/validation/schemas";

/** Cria (sem "id") ou altera. O público e o link não mudam depois de criados: links já divulgados continuam valendo. */
export async function saveCampaignAction(formData: FormData): Promise<ActionState> {
  await requireStaff("crm.manage_goals");
  const values = textValues(formData), parsed = campaignSchema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  const { audience, ...rest } = parsed.data, db = await createClient();
  if (values.id) {
    if (!z.string().uuid().safeParse(values.id).success) return { error: "Campanha não encontrada." };
    const { data, error } = await db.from("campaigns").update(rest).eq("id", values.id).select("id");
    if (error) return { error: dbErrorMessage(error, { "23505": "Já existe uma campanha com este nome." }) };
    if (!data.length) return { error: "Campanha não encontrada." };
  } else {
    const code = campaignCode(rest.name);
    if (!code) return { fields: { name: "Use letras ou números no nome" } };
    const { error } = await db.from("campaigns").insert({ ...rest, audience, code });
    if (error) return { error: dbErrorMessage(error, { "23505": "Já existe uma campanha com este nome." }) };
  }
  revalidatePath("/admin", "layout");
  return { ok: true, message: values.id ? "Campanha atualizada." : "Campanha criada. Copie o link para divulgar." };
}

export async function setCampaignActiveAction(id: string, active: boolean): Promise<ActionState> {
  await requireStaff("crm.manage_goals");
  if (!z.string().uuid().safeParse(id).success) return { error: "Campanha não encontrada." };
  const { data, error } = await (await createClient()).from("campaigns").update({ active }).eq("id", id).select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (!data.length) return { error: "Campanha não encontrada." };
  revalidatePath("/admin", "layout");
  return { ok: true, message: active ? "Campanha reativada." : "Campanha encerrada. O resultado continua guardado." };
}

/** Critério de atribuição e formulários públicos abertos ou fechados. */
export async function saveCaptureSettingsAction(formData: FormData): Promise<ActionState> {
  await requireStaff("settings.write");
  const parsed = attributionSchema.safeParse(textValues(formData));
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  const { model, window_days, supplier, buyer } = parsed.data, db = await createClient();
  for (const [key, value] of [["attribution", { model, window_days }], ["capture", { supplier, buyer }]] as const) {
    const { data, error } = await db.from("settings").update({ value }).eq("key", key).select("key");
    if (error) return { error: dbErrorMessage(error) };
    if (!data.length) return { error: "Sem permissão para alterar." };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Regras salvas. O resultado já usa o novo critério." };
}
