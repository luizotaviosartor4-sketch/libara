"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbErrorMessage, textValues, type ActionState } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { retentionSchema } from "@/lib/validation/acquisition";
import { fieldErrors } from "@/lib/validation/schemas";

export async function answerRequestAction(id: string, status: "done" | "refused", answer: string): Promise<ActionState> {
  await requireStaff("settings.write");
  if (!z.string().uuid().safeParse(id).success) return { error: "Pedido não encontrado." };
  const { error } = await (await createClient()).rpc("answer_privacy_request", { p_id: id, p_status: status, p_answer: answer.slice(0, 1000) });
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Pedido encerrado. Avise a pessoa pelo contato informado." };
}

export async function eraseContactAction(entity: "lead" | "supplier_lead", id: string, reason: string): Promise<ActionState> {
  await requireStaff("settings.write");
  if (!z.string().uuid().safeParse(id).success) return { error: "Cadastro não encontrado." };
  const { error } = await (await createClient()).rpc("erase_contact", { p_entity: entity, p_id: id, p_reason: reason });
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Dados da pessoa apagados. Os números do funil continuam." };
}

export async function saveRetentionAction(formData: FormData): Promise<ActionState> {
  await requireStaff("settings.write");
  const parsed = retentionSchema.safeParse(textValues(formData));
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  const { data, error } = await (await createClient()).from("settings").update({ value: parsed.data }).eq("key", "privacy").select("key");
  if (error) return { error: dbErrorMessage(error) };
  if (!data.length) return { error: "Sem permissão para alterar." };
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Prazo salvo." };
}
