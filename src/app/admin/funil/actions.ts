"use server";

import { revalidatePath } from "next/cache";
import { dbErrorMessage, textValues, type ActionState } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { passSchema, returnSchema } from "@/lib/validation/leads";
import { fieldErrors } from "@/lib/validation/schemas";

/** SDR → closer. O banco muda a etapa, troca o responsável, guarda o resumo e avisa no sino. */
export async function passToCloserAction(formData: FormData): Promise<ActionState> {
  await requireStaff("crm.write");
  const parsed = passSchema.safeParse(textValues(formData));
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  const { opportunity_id, closer_id, note } = parsed.data;
  const { error } = await (await createClient()).rpc("pass_to_closer", { p_opportunity: opportunity_id, p_closer: closer_id, p_note: note });
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/admin", "layout");
  return { ok: true };
}

/** Closer → SDR, com o motivo. */
export async function returnToSdrAction(formData: FormData): Promise<ActionState> {
  await requireStaff("sales.write");
  const parsed = returnSchema.safeParse(textValues(formData));
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  const { opportunity_id, note } = parsed.data;
  const { error } = await (await createClient()).rpc("return_to_sdr", { p_opportunity: opportunity_id, p_reason: note });
  if (error) return { error: dbErrorMessage(error) };
  revalidatePath("/admin", "layout");
  return { ok: true };
}
