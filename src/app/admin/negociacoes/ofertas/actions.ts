"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { dbErrorMessage, type ActionState } from "@/lib/actions/result";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { answerSchema, refuseSchema } from "@/lib/validation/offers";
import { fieldErrors } from "@/lib/validation/schemas";

/** Limites de preço, estoque e quem respondeu primeiro são conferidos no banco: answer_offer(). */
export async function answerOfferAction(input: z.input<typeof answerSchema>): Promise<ActionState> {
  await requireStaff("sales.write");
  const parsed = answerSchema.safeParse(input);
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  const { id, from, quantity, price, days, note } = parsed.data;
  const { error } = await (await createClient()).rpc("answer_offer", { p_id: id, p_from: from, p_quantity: quantity, p_price: price, p_days: days, p_note: note ?? undefined });
  revalidatePath("/admin", "layout");
  return error ? { error: dbErrorMessage(error) } : { ok: true, message: "Resposta salva. Agora avise o lojista." };
}

export async function refuseOfferAction(input: z.input<typeof refuseSchema>): Promise<ActionState> {
  await requireStaff("sales.write");
  const parsed = refuseSchema.safeParse(input);
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  const { id, from, note } = parsed.data;
  const { error } = await (await createClient()).rpc("refuse_offer", { p_id: id, p_from: from, p_note: note ?? undefined });
  revalidatePath("/admin", "layout");
  return error ? { error: dbErrorMessage(error) } : { ok: true, message: "Oferta recusada." };
}
