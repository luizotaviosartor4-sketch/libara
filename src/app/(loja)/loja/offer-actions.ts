"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { z } from "zod";
import { dbErrorMessage, type ActionState } from "@/lib/actions/result";
import { requireCustomer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors } from "@/lib/validation/schemas";
import { closeOfferSchema, offerSchema } from "@/lib/validation/offers";

const refresh = () => { revalidatePath("/loja", "layout"); revalidatePath("/conta", "layout"); };

/** Preço da loja, estoque, mínimos e limite de ofertas são conferidos no banco (20270109000100_os_lot_offers.sql). */
export async function makeOfferAction(input: z.input<typeof offerSchema>): Promise<ActionState> {
  await requireCustomer();
  const parsed = offerSchema.safeParse(input);
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  const { product, quantity, price, note } = parsed.data;
  const { error } = await (await createClient()).rpc("make_offer", { p_product: product, p_quantity: quantity, p_price: price, p_note: note ?? undefined });
  if (error) return { error: dbErrorMessage(error) };
  refresh();
  return { ok: true, message: "Oferta enviada. A resposta aparece em Pedidos." };
}

export async function withdrawOfferAction(id: string): Promise<ActionState> {
  await requireCustomer();
  if (!closeOfferSchema.shape.id.safeParse(id).success) return { error: "Oferta não encontrada." };
  const { error } = await (await createClient()).rpc("withdraw_offer", { p_id: id });
  if (error) return { error: dbErrorMessage(error) };
  refresh();
  return { ok: true, message: "Oferta cancelada." };
}

/** O lojista confirma o combinado: aqui nasce o pedido. */
export async function closeOfferAction(input: z.input<typeof closeOfferSchema>): Promise<ActionState> {
  await requireCustomer();
  const parsed = closeOfferSchema.safeParse(input);
  if (!parsed.success) return { error: "Confira os dados e tente de novo." };
  const { id, quantity, price, pickup, address, notes, rules } = parsed.data;
  const { data, error } = await (await createClient()).rpc("close_offer", { p_id: id, p_quantity: quantity, p_price: price, p_pickup: pickup, p_address: address ?? undefined, p_notes: notes, p_rules: rules });
  refresh();
  if (error) return { error: dbErrorMessage(error) };
  redirect(`/conta/pedidos/${data}?novo=1`);
}
