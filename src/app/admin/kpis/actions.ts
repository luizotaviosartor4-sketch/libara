"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbErrorMessage, textValues, type ActionState } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { kpiTargetsSchema, spendSchema } from "@/lib/validation/kpis";
import { fieldErrors } from "@/lib/validation/schemas";

export async function addSpendAction(formData: FormData): Promise<ActionState> {
  await requireStaff("crm.manage_goals");
  const parsed = spendSchema.safeParse(textValues(formData));
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  const { error } = await (await createClient()).from("marketing_spend").insert({ ...parsed.data, amount: parsed.data.amount! });
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Gasto anotado." };
}

export async function removeSpendAction(id: string): Promise<ActionState> {
  await requireStaff("crm.manage_goals");
  if (!z.string().uuid().safeParse(id).success) return { error: "Gasto não encontrado." };
  const { data, error } = await (await createClient()).from("marketing_spend").delete().eq("id", id).select("id");
  if (error) return { error: dbErrorMessage(error) };
  if (!data.length) return { error: "Este gasto já foi apagado." };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Gasto apagado." };
}

export async function saveKpiTargetsAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff("settings.write");
  const values = textValues(formData), parsed = kpiTargetsSchema.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  const { data, error } = await (await createClient()).from("settings").update({ value: parsed.data }).eq("key", "kpi_targets").select("key");
  if (error) return { error: dbErrorMessage(error), values };
  if (!data.length) return { error: "Sem permissão para alterar.", values };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Metas salvas. Os avisos já usam os novos valores.", values };
}
